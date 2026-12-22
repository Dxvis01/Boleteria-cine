const express = require('express');
const router = express.Router();
const Pelicula = require('../models/Pelicula');
const Interaccion = require('../models/Interaccion');

const JWT_SECRET = process.env.JWT_SECRET || 'boleteria_secret_key_2026';
const SCRAPER_SECRET_TOKEN = process.env.SCRAPER_SECRET_TOKEN || 'scraper_secret_token';
const LATENT_DIM = parseInt(process.env.LATENT_DIM) || 128;

function verificarToken(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ mensaje: 'Token de autenticacion requerido' });
  }
  try {
    const jwt = require('jsonwebtoken');
    req.usuario = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ mensaje: 'Token invalido o expirado' });
  }
}

function verificarScraperToken(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1] || req.headers['x-scraper-token'];
  if (!token || token !== SCRAPER_SECRET_TOKEN) {
    return res.status(401).json({ mensaje: 'Token de scraper invalido' });
  }
  next();
}

// Listar todas las peliculas
router.get('/', async (req, res) => {
  try {
    const { genero, fuente, limit = 50, page = 1 } = req.query;
    const filtro = {};
    if (genero) filtro.genero = genero;
    if (fuente) filtro.fuente = fuente;

    const peliculas = await Pelicula.find(filtro)
      .limit(parseInt(limit))
      .skip((parseInt(page) - 1) * parseInt(limit))
      .sort({ fecha_modelo: -1, createdAt: -1 });

    res.json(peliculas);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Obtener una pelicula por ID
router.get('/:id', async (req, res) => {
  try {
    const pelicula = await Pelicula.findById(req.params.id);
    if (!pelicula) {
      return res.status(404).json({ mensaje: 'Pelicula no encontrada' });
    }
    res.json(pelicula);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Crear pelicula
router.post('/', async (req, res) => {
  try {
    const pelicula = new Pelicula(req.body);
    await pelicula.save();
    res.status(201).json(pelicula);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Upsert sincronizado por scraper (evita duplicados por titulo + fuente)
router.post('/sync', verificarScraperToken, async (req, res) => {
  try {
    const peliculas = Array.isArray(req.body) ? req.body : [req.body];
    const resultados = [];

    for (const data of peliculas) {
      const filtro = { titulo: data.titulo, fuente: data.fuente || 'cinecolombia' };
      const actualizacion = { $set: { ...data, fuente: data.fuente || 'cinecolombia' } };
      const opciones = { upsert: true, new: true, setDefaultsOnInsert: true };

      const pelicula = await Pelicula.findOneAndUpdate(filtro, actualizacion, opciones);
      resultados.push(pelicula);
    }

    res.json({ mensaje: 'Sincronizacion completada', count: resultados.length, peliculas: resultados });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Actualizar pelicula por ID
router.put('/:id', async (req, res) => {
  try {
    const pelicula = await Pelicula.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!pelicula) {
      return res.status(404).json({ mensaje: 'Pelicula no encontrada' });
    }
    res.json(pelicula);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Eliminar pelicula por ID
router.delete('/:id', async (req, res) => {
  try {
    const pelicula = await Pelicula.findByIdAndDelete(req.params.id);
    if (!pelicula) {
      return res.status(404).json({ mensaje: 'Pelicula no encontrada' });
    }
    res.json({ mensaje: 'Pelicula eliminada' });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Peliculas similares a una dada (similitud de coseno sobre vectores)
router.get('/similares/:id', async (req, res) => {
  try {
    const { limit = 6 } = req.query;
    const referencia = await Pelicula.findById(req.params.id);
    if (!referencia || !referencia.vector || referencia.vector.length === 0) {
      return res.status(404).json({ mensaje: 'Pelicula no encontrada o sin vector de recomendacion' });
    }

    const peliculas = await Pelicula.find({
      _id: { $ne: referencia._id },
      vector: { $exists: true, $ne: [], $size: referencia.vector.length }
    }).lean();

    function coseno(a, b) {
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
      }
      const denom = Math.sqrt(na) * Math.sqrt(nb);
      return denom === 0 ? 0 : dot / denom;
    }

    const conScore = peliculas.map(p => ({
      ...p,
      similitud: coseno(referencia.vector, p.vector)
    })).sort((a, b) => b.similitud - a.similitud).slice(0, parseInt(limit));

    res.json(conScore);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Recomendadas para ti (perfil de usuario por promedio ponderado de interacciones)
router.get('/recomendaciones/para-mi', verificarToken, async (req, res) => {
  try {
    const { limit = 6 } = req.query;
    const usuarioId = req.usuario.id;

    const interacciones = await Interaccion.find({ usuarioId }).lean();
    if (!interacciones || interacciones.length === 0) {
      // Cold start: devolver peliculas destacadas en cartelera
      const destacadas = await Pelicula.find({ fuente: 'cinecolombia' })
        .limit(parseInt(limit))
        .sort({ createdAt: -1 })
        .lean();
      return res.json({
        cold_start: true,
        mensaje: 'No tienes historial de interacciones. Mostrando estrenos destacados.',
        peliculas: destacadas
      });
    }

    const pesos = { vista: 1, clic: 2, favorito: 4, calificacion: 5 };

    // Determinar dimension del vector: buscar una pelicula con vector para obtener tamano real
    const peliculaConVector = await Pelicula.findOne({ vector: { $exists: true, $ne: [] } }).lean();
    const vectorDim = peliculaConVector ? peliculaConVector.vector.length : LATENT_DIM;

    const sumaPonderada = new Array(vectorDim).fill(0);
    let totalPeso = 0;

    const peliculaIds = interacciones.map(i => i.peliculaId);
    const peliculasConVector = await Pelicula.find({
      _id: { $in: peliculaIds },
      vector: { $exists: true, $ne: [], $size: vectorDim }
    }).lean();

    const mapaVectores = {};
    peliculasConVector.forEach(p => { mapaVectores[p._id.toString()] = p.vector; });

    for (const inter of interacciones) {
      const vec = mapaVectores[inter.peliculaId.toString()];
      if (!vec) continue;
      const peso = pesos[inter.tipo] || 1;
      const valorPeso = inter.valor || 1;
      const factor = peso * valorPeso;
      totalPeso += factor;
      for (let i = 0; i < vec.length; i++) {
        sumaPonderada[i] += vec[i] * factor;
      }
    }

    if (totalPeso === 0) {
      const destacadas = await Pelicula.find({ fuente: 'cinecolombia' })
        .limit(parseInt(limit))
        .sort({ createdAt: -1 })
        .lean();
      return res.json({ cold_start: true, peliculas: destacadas });
    }

    const perfilUsuario = sumaPonderada.map(v => v / totalPeso);

    const peliculas = await Pelicula.find({
      _id: { $nin: peliculaIds },
      vector: { $exists: true, $ne: [], $size: vectorDim }
    }).lean();

    function coseno(a, b) {
      let dot = 0, na = 0, nb = 0;
      for (let i = 0; i < a.length; i++) {
        dot += a[i] * b[i];
        na += a[i] * a[i];
        nb += b[i] * b[i];
      }
      const denom = Math.sqrt(na) * Math.sqrt(nb);
      return denom === 0 ? 0 : dot / denom;
    }

    const conScore = peliculas.map(p => ({
      ...p,
      similitud: coseno(perfilUsuario, p.vector)
    })).sort((a, b) => b.similitud - a.similitud).slice(0, parseInt(limit));

    res.json({ cold_start: false, peliculas: conScore });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Registrar interaccion de usuario (vista, clic, favorito, calificacion)
router.post('/interacciones', verificarToken, async (req, res) => {
  try {
    const { peliculaId, tipo, valor } = req.body;
    if (!peliculaId || !tipo) {
      return res.status(400).json({ mensaje: 'Faltan campos: peliculaId, tipo' });
    }

    const interaccion = new Interaccion({
      usuarioId: req.usuario.id,
      peliculaId,
      tipo,
      valor: tipo === 'calificacion' ? (valor || 1) : 1
    });
    await interaccion.save();
    res.status(201).json({ mensaje: 'Interaccion registrada', interaccion });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

// Obtener interacciones del usuario autenticado
router.get('/interacciones/mi', verificarToken, async (req, res) => {
  try {
    const interacciones = await Interaccion.find({ usuarioId: req.usuario.id }).sort({ fecha: -1 }).lean();
    res.json(interacciones);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

module.exports = router;
