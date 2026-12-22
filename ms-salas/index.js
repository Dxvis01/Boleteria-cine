const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3003;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/boleteria-salas';

function conectarMongo(reintentos = 15) {
  mongoose.connect(MONGO_URI)
    .then(() => console.log('Conectado a MongoDB - Salas'))
    .catch(err => {
      console.error('Error de conexion a MongoDB:', err.message);
      if (reintentos > 0) {
        console.log(`Reintentando conexion en 3s (${reintentos} intentos restantes)`);
        setTimeout(() => conectarMongo(reintentos - 1), 3000);
      } else {
        console.error('No se pudo conectar a MongoDB tras varios intentos');
      }
    });
}

conectarMongo();

app.use('/api/salas', require('./routes/salas'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'ms-salas' });
});

app.listen(PORT, () => {
  console.log(`ms-salas corriendo en puerto ${PORT}`);
});
