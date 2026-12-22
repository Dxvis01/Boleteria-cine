const mongoose = require('mongoose');

const peliculaSchema = new mongoose.Schema({
  titulo: { type: String, required: true, index: 'text' },
  director: { type: String, default: '' },
  genero: [{ type: String, index: true }],
  clasificacion: { type: String, default: '' },
  duracion: { type: Number, default: 0 },
  imagen: { type: String, default: '' },
  sinopsis: { type: String, default: '' },
  precio: { type: Number, default: 0 },
  reparto: [{ type: String }],
  formatos: [{ type: String }],
  fuente: { type: String, default: 'seed', index: true },
  vector: [{ type: Number }],
  modelo_version: { type: String, default: '' },
  fecha_modelo: { type: Date, default: null }
}, { timestamps: true });

module.exports = mongoose.model('Pelicula', peliculaSchema);
