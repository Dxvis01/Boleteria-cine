const axios = require('axios');
const mongoose = require('mongoose');
const Pelicula = require('../models/Pelicula');

const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/boleteria-peliculas';
const PELICULAS_URL = process.env.PELICULAS_URL || 'http://localhost:3002';
const SCRAPER_SECRET_TOKEN = process.env.SCRAPER_SECRET_TOKEN || 'scraper_secret_token';

const CINECOLOMBIA_URL = 'https://www.cinecolombia.com';
const BOGOTA_CARTELERA_URL = 'https://www.cinecolombia.com/cartelera/bogota';

// Rate limiting: cola de peticiones con intervalo minimo
class RateLimiter {
  constructor(minIntervalMs = 1000) {
    this.minIntervalMs = minIntervalMs;
    this.lastRequest = 0;
    this.queue = [];
    this.running = false;
  }

  async enqueue(fn) {
    return new Promise((resolve, reject) => {
      this.queue.push({ fn, resolve, reject });
      if (!this.running) this.process();
    });
  }

  async process() {
    if (this.running || this.queue.length === 0) return;
    this.running = true;

    while (this.queue.length > 0) {
      const { fn, resolve, reject } = this.queue.shift();
      const ahora = Date.now();
      const espera = Math.max(0, this.minIntervalMs - (ahora - this.lastRequest));
      if (espera > 0) await new Promise(r => setTimeout(r, espera));
      this.lastRequest = Date.now();
      try {
        const resultado = await fn();
        resolve(resultado);
      } catch (err) {
        reject(err);
      }
    }

    this.running = false;
  }
}

const rateLimiter = new RateLimiter(1200); // ~1 request por segundo

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function fetchConReintento(url, opciones = {}, reintentos = 3) {
  const { timeout = 15000 } = opciones;
  let ultimoError;

  for (let i = 0; i < reintentos; i++) {
    try {
      const respuesta = await rateLimiter.enqueue(() =>
        axios.get(url, { timeout, headers: { 'User-Agent': 'Mozilla/5.0 (compatible; BoleteriaCine/1.0)' } })
      );
      return respuesta.data;
    } catch (err) {
      ultimoError = err;
      console.warn(`Intento ${i + 1}/${reintentos} fallo para ${url}: ${err.message}`);
      if (i < reintentos - 1) await sleep(2000 * (i + 1));
    }
  }

  throw ultimoError;
}

function normalizarTexto(texto) {
  if (!texto) return '';
  return texto
    .replace(/\s+/g, ' ')
    .replace(/[\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .trim();
}

function parseGeneros(textoGenero) {
  if (!textoGenero) return [];
  return textoGenero
    .split(/[,/&]| y /i)
    .map(g => normalizarTexto(g))
    .filter(g => g.length > 0);
}

function parseReparto(textoReparto) {
  if (!textoReparto) return [];
  return textoReparto
    .split(/[,/]/)
    .map(r => normalizarTexto(r))
    .filter(r => r.length > 0);
}

function parseFormatos(textoFormatos) {
  if (!textoFormatos) return [];
  const formatosComunes = ['2D', '3D', 'IMAX', '4DX', 'Dolby Cinema', 'VIP', 'Standard'];
  const textoUpper = textoFormatos.toUpperCase();
  return formatosComunes.filter(f => textoUpper.includes(f.toUpperCase()));
}

function extraerDuracion(texto) {
  if (!texto) return 0;
  const match = texto.match(/(\d+)\s*min/i);
  return match ? parseInt(match[1], 10) : 0;
}

function extraerClasificacion(texto) {
  if (!texto) return '';
  const match = texto.match(/(ATP|PG|PG-13|12\+|15\+|18\+|X|TG|PG-15)/i);
  return match ? match[1].toUpperCase() : '';
}

// Extraccion directa HTTP (fallback si Playwright no está disponible)
async function extraerCarteleraHTTP() {
  console.log('Intentando extraccion directa HTTP de Cine Colombia Bogota...');
  const html = await fetchConReintento(BOGOTA_CARTELERA_URL);

  if (!html || html.length < 1000) {
    throw new Error('HTML demasiado corto, posiblemente contenido cargado por JavaScript');
  }

  const peliculas = [];
  console.log('Extraccion HTTP completada (sin datos de peliculas - requiere JS renderizado)');
  return peliculas;
}

// Extraccion con Playwright (renderizado JS completo)
async function extraerConPlaywright() {
  try {
    const { chromium } = require('playwright');
    console.log('Usando Playwright para renderizado de Cine Colombia Bogota...');

    const browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
    const page = await browser.newPage();
    await page.goto(BOGOTA_CARTELERA_URL, { waitUntil: 'networkidle', timeout: 30000 });

    // Esperar a que aparezcan las tarjetas de pelicula
    try {
      await page.waitForSelector('[data-pelicula], .movie-card, .pelicula, article, .cartelera-pelicula', { timeout: 10000 });
    } catch (e) {
      console.warn('No se encontraron selectores de tarjetas de pelicula, intentando extraccion general...');
    }

    const peliculas = await page.evaluate(() => {
      const normalizar = (texto) => {
        if (!texto) return '';
        return String(texto).replace(/\s+/g, ' ').trim();
      };

      const parseGeneros = (texto) => {
        if (!texto) return [];
        return String(texto).split(/[,/&]| y /i).map(g => normalizar(g)).filter(g => g.length > 0);
      };

      const parseReparto = (texto) => {
        if (!texto) return [];
        return String(texto).split(/[,/]/).map(r => normalizar(r)).filter(r => r.length > 0);
      };

      const parseFormatos = (texto) => {
        if (!texto) return [];
        const formatosComunes = ['2D', '3D', 'IMAX', '4DX', 'Dolby Cinema', 'VIP', 'Standard'];
        const textoUpper = String(texto).toUpperCase();
        return formatosComunes.filter(f => textoUpper.includes(f.toUpperCase()));
      };

      const extraerDuracion = (texto) => {
        if (!texto) return 0;
        const match = String(texto).match(/(\d+)\s*min/i);
        return match ? parseInt(match[1], 10) : 0;
      };

      const extraerClasificacion = (texto) => {
        if (!texto) return '';
        const match = String(texto).match(/(ATP|PG|PG-13|12\+|15\+|18\+|X|TG|PG-15)/i);
        return match ? match[1].toUpperCase() : '';
      };

      const resultados = [];
      const cards = document.querySelectorAll('[data-pelicula], .movie-card, .pelicula, article, .cartelera-pelicula, .pelicula-card');

      cards.forEach(card => {
        const tituloEl = card.querySelector('h1, h2, h3, .titulo, .title, [data-titulo]') || card;
        const titulo = normalizar(tituloEl.textContent || '');
        const sinopsisEl = card.querySelector('.sinopsis, .descripcion, .synopsis, p, [data-sinopsis]');
        const sinopsis = normalizar(sinopsisEl ? sinopsisEl.textContent : '');
        const generoEl = card.querySelector('.genero, .genre, .categoria, [data-genero]');
        const genero = parseGeneros(generoEl ? generoEl.textContent : '');
        const imagenEl = card.querySelector('img');
        const imagen = imagenEl ? (imagenEl.src || imagenEl.dataset.src || imagenEl.dataset.original || '') : '';
        const duracionEl = card.querySelector('.duracion, .duration, .minutos, [data-duracion]');
        const duracion = extraerDuracion(duracionEl ? duracionEl.textContent : '');
        const clasificacionEl = card.querySelector('.clasificacion, .rating, .edad, [data-clasificacion]');
        const clasificacion = extraerClasificacion(clasificacionEl ? clasificacionEl.textContent : '');
        const directorEl = card.querySelector('.director, [data-director]');
        const director = normalizar(directorEl ? directorEl.textContent : '');
        const repartoEl = card.querySelector('.reparto, .cast, [data-cast]');
        const reparto = parseReparto(repartoEl ? repartoEl.textContent : '');
        const formatoEl = card.querySelector('.formato, .format, [data-formato]');
        const formatos = parseFormatos(formatoEl ? formatoEl.textContent : '');

        if (titulo) {
          resultados.push({
            titulo,
            director,
            genero,
            clasificacion,
            duracion,
            imagen,
            sinopsis,
            reparto,
            formatos,
            fuente: 'cinecolombia',
            precio: 14000
          });
        }
      });

      return resultados;
    });

    await browser.close();
    return peliculas;
  } catch (err) {
    console.warn('Playwright no disponible o fallo:', err.message);
    return [];
  }
}

async function sincronizarPorAPI(peliculas) {
  console.log(`Sincronizando ${peliculas.length} peliculas via API...`);
  const resultados = [];

  for (const data of peliculas) {
    try {
      const respuesta = await axios.post(`${PELICULAS_URL}/api/peliculas/sync`, data, {
        headers: {
          'Content-Type': 'application/json',
          'x-scraper-token': SCRAPER_SECRET_TOKEN
        },
        timeout: 15000
      });
      resultados.push(respuesta.data);
    } catch (err) {
      console.error(`Error sincronizando "${data.titulo}":`, err.message);
    }
  }

  return resultados;
}

async function sincronizarDirectoMongo(peliculas) {
  console.log(`Sincronizando ${peliculas.length} peliculas directamente a MongoDB...`);
  await mongoose.connect(MONGO_URI, {
    serverSelectionTimeoutMS: 15000,
    socketTimeoutMS: 45000
  });

  const resultados = [];
  for (const data of peliculas) {
    try {
      const filtro = { titulo: data.titulo, fuente: data.fuente || 'cinecolombia' };
      const actualizacion = {
        $set: {
          ...data,
          fuente: data.fuente || 'cinecolombia',
          genero: data.genero || [],
          reparto: data.reparto || [],
          formatos: data.formatos || [],
          clasificacion: data.clasificacion || '',
          duracion: data.duracion || 0,
          sinopsis: data.sinopsis || '',
          imagen: data.imagen || '',
          precio: data.precio || 0,
          director: data.director || ''
        }
      };
      const opciones = { upsert: true, new: true, setDefaultsOnInsert: true };
      const pelicula = await Pelicula.findOneAndUpdate(filtro, actualizacion, opciones);
      resultados.push(pelicula);
    } catch (err) {
      console.error(`Error upsert "${data.titulo}":`, err.message);
    }
  }

  await mongoose.disconnect();
  return resultados;
}

async function main() {
  try {
    console.log('=== Iniciando scraper de Cine Colombia Bogota ===');

    let peliculas = await extraerConPlaywright();

    if (!peliculas || peliculas.length === 0) {
      console.log('Playwright no retorno datos, intentando HTTP directo...');
      peliculas = await extraerCarteleraHTTP();
    }

    if (!peliculas || peliculas.length === 0) {
      console.warn('No se obtuvieron peliculas del sitio. No se realizara upsert.');
      process.exit(0);
    }

    console.log(`Se obtuvieron ${peliculas.length} peliculas.`);

    // Intentar sincronizar via API primero; si falla, usar Mongo directo
    let resultados;
    try {
      resultados = await sincronizarPorAPI(peliculas);
    } catch (err) {
      console.warn('API no disponible, usando conexion directa a MongoDB:', err.message);
      resultados = await sincronizarDirectoMongo(peliculas);
    }

    console.log(`Sincronizadas ${resultados.length} peliculas.`);

    process.exit(0);
  } catch (error) {
    console.error('Error en scraper:', error);
    process.exit(1);
  }
}

main();
