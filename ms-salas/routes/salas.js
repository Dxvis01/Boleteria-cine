const express = require('express');
const router = express.Router();
const Sala = require('../models/Sala');
const Funcion = require('../models/Funcion');

router.get('/salas', async (req, res) => {
  try {
    const salas = await Sala.find();
    res.json(salas);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.post('/salas', async (req, res) => {
  try {
    const sala = new Sala(req.body);
    await sala.save();
    res.status(201).json(sala);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.get('/funciones', async (req, res) => {
  try {
    const { peliculaId } = req.query;
    const filtro = peliculaId ? { peliculaId } : {};
    const funciones = await Funcion.find(filtro).populate('sala');
    res.json(funciones);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.get('/funciones/:id', async (req, res) => {
  try {
    const funcion = await Funcion.findById(req.params.id).populate('sala');
    if (!funcion) {
      return res.status(404).json({ mensaje: 'Funcion no encontrada' });
    }
    res.json(funcion);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.get('/funciones/:id/matriz', async (req, res) => {
  try {
    const funcion = await Funcion.findById(req.params.id).populate('sala');
    if (!funcion) {
      return res.status(404).json({ mensaje: 'Funcion no encontrada' });
    }

    const { filas, columnas } = funcion.sala;
    const matriz = [];

    for (let f = 0; f < filas; f++) {
      const fila = [];
      for (let c = 0; c < columnas; c++) {
        const ocupado = funcion.asientosOcupados.some(
          a => a.fila === f && a.columna === c
        );
        fila.push({ fila: f, columna: c, ocupado });
      }
      matriz.push(fila);
    }

    res.json({
      funcion: funcion._id,
      sala: funcion.sala.nombre,
      filas,
      columnas,
      matriz
    });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.post('/funciones', async (req, res) => {
  try {
    const funcion = new Funcion(req.body);
    await funcion.save();
    res.status(201).json(funcion);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.post('/funciones/:id/asientos', async (req, res) => {
  try {
    const { asientos } = req.body;
    const funcion = await Funcion.findById(req.params.id);
    if (!funcion) {
      return res.status(404).json({ mensaje: 'Funcion no encontrada' });
    }

    const asientosYaOcupados = [];
    const asientosNuevos = [];

    for (const asiento of asientos) {
      const yaOcupado = funcion.asientosOcupados.some(
        a => a.fila === asiento.fila && a.columna === asiento.columna
      );
      if (yaOcupado) {
        asientosYaOcupados.push(asiento);
      } else {
        funcion.asientosOcupados.push(asiento);
        asientosNuevos.push(asiento);
      }
    }

    await funcion.save();
    
    if (asientosYaOcupados.length > 0) {
      return res.status(400).json({
        mensaje: `Algunos asientos ya estaban ocupados: ${asientosYaOcupados.map(a => `fila ${a.fila}, columna ${a.columna}`).join(', ')}`,
        asientosReservados: asientosNuevos.length
      });
    }

    res.json({ mensaje: 'Asientos reservados correctamente', funcion });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.put('/funciones/:id', async (req, res) => {
  try {
    const funcion = await Funcion.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!funcion) {
      return res.status(404).json({ mensaje: 'Funcion no encontrada' });
    }
    res.json(funcion);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.put('/funciones/:id/liberar-asientos', async (req, res) => {
  try {
    const { asientosLiberados, asientosNuevos } = req.body;
    const funcion = await Funcion.findById(req.params.id);
    if (!funcion) {
      return res.status(404).json({ mensaje: 'Funcion no encontrada' });
    }

    if (asientosLiberados && Array.isArray(asientosLiberados)) {
      funcion.asientosOcupados = funcion.asientosOcupados.filter(
        a => !asientosLiberados.some(l => l.fila === a.fila && l.columna === a.columna)
      );
    }

    if (asientosNuevos && Array.isArray(asientosNuevos)) {
      for (const asiento of asientosNuevos) {
        const yaOcupado = funcion.asientosOcupados.some(
          a => a.fila === asiento.fila && a.columna === asiento.columna
        );
        if (!yaOcupado) {
          funcion.asientosOcupados.push(asiento);
        }
      }
    }

    await funcion.save();
    res.json({ mensaje: 'Asientos actualizados correctamente', funcion });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

module.exports = router;
