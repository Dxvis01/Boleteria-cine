const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');

const app = express();

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3004;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/boleteria-reservas';

function conectarMongo(reintentos = 15) {
  mongoose.connect(MONGO_URI)
    .then(() => console.log('Conectado a MongoDB - Reservas'))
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

app.use('/api/reservas', require('./routes/reservas'));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'ms-reservas' });
});

app.listen(PORT, () => {
  console.log(`ms-reservas corriendo en puerto ${PORT}`);
});
