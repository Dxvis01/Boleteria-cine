const mongoose = require('mongoose');

const reservaSchema = new mongoose.Schema({
  usuarioId: { type: String, required: true },
  funcionId: { type: String, required: true },
  peliculaTitulo: { type: String, default: '' },
  peliculaImagen: { type: String, default: '' },
  asientos: [{
    fila: Number,
    columna: Number
  }],
  fechaReserva: { type: Date, default: Date.now },
  total: { type: Number, required: true },
  codigoBoleto: { type: String, default: '' },
  codigoConfirmado: { type: Boolean, default: false }
});

module.exports = mongoose.model('Reserva', reservaSchema);
