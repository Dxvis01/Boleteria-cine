const mongoose = require('mongoose');

const funcionSchema = new mongoose.Schema({
  sala: { type: mongoose.Schema.Types.ObjectId, ref: 'Sala', required: true },
  peliculaId: { type: String, required: true },
  fecha: { type: String, required: true },
  hora: { type: String, required: true },
  asientosOcupados: [{
    fila: Number,
    columna: Number
  }]
});

module.exports = mongoose.model('Funcion', funcionSchema);
