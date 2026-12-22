const mongoose = require('mongoose');

const salaSchema = new mongoose.Schema({
  nombre: { type: String, required: true },
  capacidad: { type: Number, required: true },
  filas: { type: Number, required: true },
  columnas: { type: Number, required: true }
});

module.exports = mongoose.model('Sala', salaSchema);
