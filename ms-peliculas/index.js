const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const jwt = require('jsonwebtoken');

const app = express();

const PORT = process.env.PORT || 3002;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/boleteria-peliculas';
const DB_NAME = process.env.DB_NAME || 'boleteria-peliculas';
const FRONTEND_URL = process.env.FRONTEND_URL || '*';
const JWT_SECRET = process.env.JWT_SECRET || 'boleteria_secret_key_2026';
const SCRAPER_SECRET_TOKEN = process.env.SCRAPER_SECRET_TOKEN || 'scraper_secret_token';

// CORS restringido en producción
const corsOptions = {
  origin: FRONTEND_URL === '*' ? '*' : FRONTEND_URL.split(','),
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-scraper-token'],
  credentials: true
};

app.use(cors(corsOptions));
app.use(express.json());

// Rate limiting simple (max 100 req por ventana de 1 min por IP)
const rateLimitMap = new Map();
app.use((req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  const now = Date.now();
  const windowMs = 60 * 1000;
  const max = 100;

  if (!rateLimitMap.has(ip)) {
    rateLimitMap.set(ip, [{ timestamp: now }]);
    return next();
  }

  const registros = rateLimitMap.get(ip).filter(t => now - t.timestamp < windowMs);
  if (registros.length >= max) {
    return res.status(429).json({ mensaje: 'Demasiadas peticiones. Intenta de nuevo mas tarde.' });
  }

  registros.push({ timestamp: now });
  rateLimitMap.set(ip, registros);
  next();
});

// Conexión a MongoDB (soporta local Docker o Atlas en la nube)
let dbConectada = false;

mongoose.connect(MONGO_URI, {
  serverSelectionTimeoutMS: 10000,
  socketTimeoutMS: 45000
})
  .then(() => {
    dbConectada = true;
    console.log('Conectado a MongoDB - Peliculas');
  })
  .catch(err => {
    console.error('Error inicial de conexion a MongoDB:', err.message);
    setTimeout(() => {
      mongoose.connect(MONGO_URI)
        .then(() => { dbConectada = true; console.log('Reconectado a MongoDB - Peliculas'); })
        .catch(err2 => console.error('No se pudo conectar a MongoDB:', err2.message));
    }, 5000);
  });

app.use('/api/peliculas', require('./routes/peliculas'));

app.get('/health', async (req, res) => {
  const dbState = mongoose.connection.readyState;
  const estados = { 0: 'desconectado', 1: 'conectado', 2: 'conectando', 3: 'desconectando' };
  res.json({
    status: dbConectada ? 'ok' : 'degradado',
    service: 'ms-peliculas',
    database: estados[dbState] || 'desconocido',
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, () => {
  console.log(`ms-peliculas corriendo en puerto ${PORT}`);
});
