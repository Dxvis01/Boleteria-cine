const express = require('express');
const router = express.Router();
const axios = require('axios');
const jwt = require('jsonwebtoken');
const Reserva = require('../models/Reserva');

const PELICULAS_URL = process.env.PELICULAS_URL || 'http://localhost:3002';
const MS_SALAS_URL = process.env.MS_SALAS_URL || 'http://localhost:3003';
const JWT_SECRET = process.env.JWT_SECRET || 'boleteria_secret_key_2026';

function generarCodigoBoleto(reserva) {
  const datos = {
    id: reserva._id.toString(),
    usuarioId: reserva.usuarioId,
    funcionId: reserva.funcionId,
    pelicula: reserva.peliculaTitulo,
    asientos: reserva.asientos,
    fecha: reserva.fechaReserva,
    total: reserva.total
  };
  return Buffer.from(JSON.stringify(datos)).toString('base64');
}

function verificarToken(req, res, next) {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) {
    return res.status(401).json({ mensaje: 'Token de autenticacion requerido' });
  }
  try {
    req.usuario = jwt.verify(token, JWT_SECRET);
    next();
  } catch (e) {
    return res.status(401).json({ mensaje: 'Token invalido o expirado' });
  }
}

router.post('/', verificarToken, async (req, res) => {
  const { funcionId, peliculaId, asientos, total } = req.body;
  const usuarioId = req.usuario.id;

  if (!usuarioId || !funcionId || !asientos || asientos.length === 0) {
    return res.status(400).json({ mensaje: 'Faltan campos obligatorios: funcionId, asientos' });
  }

  let peliculaTitulo = '';
  let peliculaImagen = '';
  let peliculaPrecio = null;

  if (peliculaId) {
    try {
      const response = await axios.get(`${PELICULAS_URL}/api/peliculas/${peliculaId}`);
      peliculaTitulo = response.data.titulo;
      peliculaImagen = response.data.imagen;
      peliculaPrecio = response.data.precio;
    } catch (err) {
      console.log('No se pudo obtener info de la pelicula, se guarda sin ella');
    }
  }

  const precioUnitario = peliculaPrecio !== null ? peliculaPrecio : Number(total) || 0;
  const totalCalculado = precioUnitario * asientos.length;

  try {
    await axios.post(`${MS_SALAS_URL}/api/salas/funciones/${funcionId}/asientos`, { asientos });
  } catch (err) {
    const msg = err.response?.data?.mensaje || err.message;
    return res.status(400).json({ mensaje: `No se pudieron reservar los asientos: ${msg}` });
  }

  const reserva = new Reserva({
    usuarioId,
    funcionId,
    peliculaTitulo,
    peliculaImagen,
    asientos,
    total: totalCalculado
  });

  try {
    await reserva.save();
    reserva.codigoBoleto = generarCodigoBoleto(reserva);
    await reserva.save();
    res.status(201).json({ mensaje: 'Reserva creada exitosamente', reserva });
  } catch (error) {
    try {
      await axios.put(`${MS_SALAS_URL}/api/salas/funciones/${funcionId}/liberar-asientos`, {
        asientosLiberados: asientos,
        asientosNuevos: []
      });
      console.log('Rollback: asientos liberados tras fallo al guardar la reserva');
    } catch (err) {
      console.error('Rollback fallo, asientos pueden quedar ocupados:', err.message);
    }
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.get('/usuario/:id', verificarToken, async (req, res) => {
  try {
    const reservas = await Reserva.find({ usuarioId: req.params.id });
    res.json(reservas);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.get('/', verificarToken, async (req, res) => {
  try {
    const reservas = await Reserva.find();
    res.json(reservas);
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.put('/:id', verificarToken, async (req, res) => {
  try {
    const reserva = await Reserva.findById(req.params.id);
    if (!reserva) {
      return res.status(404).json({ mensaje: 'Reserva no encontrada' });
    }

    if (reserva.usuarioId !== req.usuario.id) {
      return res.status(403).json({ mensaje: 'No tienes permiso para modificar esta reserva' });
    }

    const { asientos, total } = req.body;

    if (asientos && Array.isArray(asientos) && asientos.length > 0) {
      try {
        const funcionRes = await axios.get(`${MS_SALAS_URL}/api/salas/funciones/${reserva.funcionId}`);
        const funcionData = funcionRes.data;

        const nuevosAsientosOcupados = funcionData.asientosOcupados.filter(
          a => !reserva.asientos.some(old => old.fila === a.fila && old.columna === a.columna)
        );

        for (const nuevo of asientos) {
          const yaExiste = nuevosAsientosOcupados.some(a => a.fila === nuevo.fila && a.columna === nuevo.columna);
          if (!yaExiste) {
            nuevosAsientosOcupados.push(nuevo);
          }
        }

        await axios.put(`${MS_SALAS_URL}/api/salas/funciones/${reserva.funcionId}`, {
          asientosOcupados: nuevosAsientosOcupados
        });
      } catch (err) {
        return res.status(400).json({ mensaje: `Error al actualizar asientos: ${err.message}` });
      }

      reserva.asientos = asientos;
    }

    if (total !== undefined) {
      reserva.total = total;
    }

    reserva.codigoBoleto = generarCodigoBoleto(reserva);
    await reserva.save();
    res.json({ mensaje: 'Reserva actualizada exitosamente', reserva });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.put('/:id/asientos', verificarToken, async (req, res) => {
  try {
    const reserva = await Reserva.findById(req.params.id);
    if (!reserva) {
      return res.status(404).json({ mensaje: 'Reserva no encontrada' });
    }

    if (reserva.usuarioId !== req.usuario.id) {
      return res.status(403).json({ mensaje: 'No tienes permiso para modificar esta reserva' });
    }

    const { asientos, total } = req.body;

    if (!asientos || !Array.isArray(asientos) || asientos.length === 0) {
      return res.status(400).json({ mensaje: 'Debe proporcionar al menos un asiento' });
    }

    try {
      const funcionRes = await axios.get(`${MS_SALAS_URL}/api/salas/funciones/${reserva.funcionId}`);
      const funcionData = funcionRes.data;

      const asientosLiberados = reserva.asientos.filter(
        old => !asientos.some(nuevo => nuevo.fila === old.fila && nuevo.columna === old.columna)
      );

      let nuevosOcupados = funcionData.asientosOcupados.filter(
        a => !reserva.asientos.some(old => old.fila === a.fila && old.columna === a.columna)
      );

      for (const nuevo of asientos) {
        const yaExiste = nuevosOcupados.some(a => a.fila === nuevo.fila && a.columna === nuevo.columna);
        if (!yaExiste) {
          nuevosOcupados.push(nuevo);
        }
      }

      await axios.put(`${MS_SALAS_URL}/api/salas/funciones/${reserva.funcionId}/liberar-asientos`, {
        asientosLiberados,
        asientosNuevos: asientos.filter(a =>
          !funcionData.asientosOcupados.some(o => o.fila === a.fila && o.columna === a.columna)
        )
      });
    } catch (err) {
      const msg = err.response?.data?.mensaje || err.message;
      return res.status(400).json({ mensaje: `Error al actualizar asientos en sala: ${msg}` });
    }

    reserva.asientos = asientos;

    if (total !== undefined) {
      reserva.total = total;
    }

    reserva.codigoBoleto = generarCodigoBoleto(reserva);
    await reserva.save();
    res.json({ mensaje: 'Asientos de reserva actualizados exitosamente', reserva });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.put('/:id/confirmar', verificarToken, async (req, res) => {
  try {
    const reserva = await Reserva.findById(req.params.id);
    if (!reserva) {
      return res.status(404).json({ mensaje: 'Reserva no encontrada' });
    }

    if (reserva.usuarioId !== req.usuario.id) {
      return res.status(403).json({ mensaje: 'No tienes permiso para confirmar esta reserva' });
    }

    if (reserva.codigoConfirmado) {
      return res.status(400).json({ mensaje: 'La reserva ya ha sido confirmada' });
    }

    reserva.codigoConfirmado = true;
    await reserva.save();
    res.json({ mensaje: 'Boleto confirmado exitosamente', reserva });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.get('/:id/verificar', verificarToken, async (req, res) => {
  try {
    const reserva = await Reserva.findById(req.params.id);
    if (!reserva) {
      return res.status(404).json({ mensaje: 'Reserva no encontrada' });
    }

    res.json({
      codigoBoleto: reserva.codigoBoleto,
      codigoConfirmado: reserva.codigoConfirmado,
      pelicula: reserva.peliculaTitulo,
      asientos: reserva.asientos,
      fecha: reserva.fechaReserva
    });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

router.delete('/:id', verificarToken, async (req, res) => {
  try {
    const reserva = await Reserva.findById(req.params.id);
    if (!reserva) {
      return res.status(404).json({ mensaje: 'Reserva no encontrada' });
    }

    if (reserva.usuarioId !== req.usuario.id) {
      return res.status(403).json({ mensaje: 'No tienes permiso para eliminar esta reserva' });
    }

    try {
      await axios.put(`${MS_SALAS_URL}/api/salas/funciones/${reserva.funcionId}/liberar-asientos`, {
        asientosLiberados: reserva.asientos,
        asientosNuevos: []
      });
    } catch (err) {
      console.log('Advertencia: no se pudieron liberar asientos en ms-salas:', err.message);
    }

    await Reserva.findByIdAndDelete(req.params.id);
    res.json({ mensaje: 'Reserva eliminada y asientos liberados' });
  } catch (error) {
    res.status(500).json({ mensaje: 'Error del servidor', error: error.message });
  }
});

module.exports = router;
