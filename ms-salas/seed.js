const http = require('http');
const mongoose = require('mongoose');
const Sala = require('./models/Sala');
const Funcion = require('./models/Funcion');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/boleteria-salas';
const PELICULAS_URL = process.env.PELICULAS_URL || 'http://ms-peliculas:3002';

function fechaISO(desplazamientoDias) {
  const d = new Date();
  d.setDate(d.getDate() + desplazamientoDias);
  return d.toISOString().slice(0, 10);
}

function httpGet(url) {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(e); }
      });
    }).on('error', reject);
  });
}

async function seed() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log('Conectado a MongoDB para seed de salas y funciones');

    await Sala.deleteMany({});
    await Funcion.deleteMany({});
    console.log('Datos anteriores eliminados');

    const sala1 = await Sala.create({ nombre: 'Sala 1 - IMAX', capacidad: 80, filas: 8, columnas: 10 });
    const sala2 = await Sala.create({ nombre: 'Sala 2 - Standard', capacidad: 50, filas: 5, columnas: 10 });
    const sala3 = await Sala.create({ nombre: 'Sala 3 - VIP', capacidad: 30, filas: 5, columnas: 6 });
    console.log('3 salas creadas');

    let peliculas = [];
    try {
      peliculas = await httpGet(`${PELICULAS_URL}/api/peliculas`);
      console.log(`${peliculas.length} peliculas obtenidas de ms-peliculas (${PELICULAS_URL})`);
    } catch (e) {
      try {
        peliculas = await httpGet('http://localhost:3002/api/peliculas');
        console.log(`${peliculas.length} peliculas obtenidas de ms-peliculas (localhost)`);
      } catch (e2) {
        console.log('No se pudieron obtener peliculas, usando IDs genericos');
        peliculas = [{ _id: 'dummy1' }, { _id: 'dummy2' }, { _id: 'dummy3' }];
      }
    }

    const horas = ['10:00', '13:30', '17:00', '20:30'];
    const fechas = [fechaISO(0), fechaISO(1), fechaISO(2)];
    const salasPool = [sala1, sala2, sala3];
    const funciones = [];

    for (const pelicula of peliculas) {
      for (let i = 0; i < horas.length; i++) {
        const sala = salasPool[Math.floor(Math.random() * salasPool.length)];
        funciones.push({
          sala: sala._id,
          peliculaId: pelicula._id,
          fecha: fechas[i % fechas.length],
          hora: horas[i],
          asientosOcupados: []
        });
      }
    }

    await Funcion.insertMany(funciones);
    console.log(`${funciones.length} funciones creadas`);

    await mongoose.disconnect();
    console.log('Seed de salas/funciones completado');
    process.exit(0);
  } catch (error) {
    console.error('Error en seed:', error);
    process.exit(1);
  }
}

seed();
