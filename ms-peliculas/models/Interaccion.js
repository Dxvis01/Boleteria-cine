const mongoose = require('mongoose');

const interaccionSchema = new mongoose.Schema({
  usuarioId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  peliculaId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
  tipo: { type: String, enum: ['vista', 'clic', 'favorito', 'calificacion'], required: true, index: true },
  valor: { type: Number, min: 1, max: 5, default: 1 },
  fecha: { type: Date, default: Date.now }
}, { timestamps: true });

interaccionSchema.index({ usuarioId: 1, peliculaId: 1, tipo: 1 });

module.exports = mongoose.model('Interaccion', interaccionSchema);
