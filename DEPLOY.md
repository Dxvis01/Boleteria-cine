# Guia de Despliegue - Boleteria Cine

## Arquitectura de Produccion

```
Frontend:  Vercel (static, HTML/JS/CSS)
Backend:   Render/Railway (4 microservicios Node.js)
BD:        MongoDB Atlas (cluster gratuito M0/M2)
Scraper:   Render Background Worker (cron cada 6-12h)
ML Train:  Render Background Worker (ejecucion bajo demanda)
```

La API publica **solo hace inferencia ligera** (lectura de vectores desde MongoDB + similitud de coseno). El entrenamiento y calculo de embeddings se hace en jobs externos.

---

## Variables de Entorno (.env)

Copiar `.env.example` a `.env` y ajustar:

| Variable | Descripcion | Ejemplo |
|----------|-------------|---------|
| `MONGO_URI` | URI de MongoDB Atlas | `mongodb+srv://user:pass@cluster.mongodb.net/boleteria-peliculas?retryWrites=true&w=majority` |
| `DB_NAME` | Nombre de la base de datos | `boleteria-peliculas` |
| `MONGO_ROOT_USERNAME` | Usuario root Mongo local (Docker) | `admin` |
| `MONGO_ROOT_PASSWORD` | Password root Mongo local (Docker) | `cambiar_en_produccion` |
| `JWT_SECRET` | Secreto para JWT | `secreto_seguro_aleatorio` |
| `PORT` | Puerto del servicio | `3002` |
| `PELICULAS_URL` | URL del microservicio peliculas | `https://api-boleteria.onrender.com` |
| `USUARIOS_URL` | URL del microservicio usuarios | `https://usuarios-boleteria.onrender.com` |
| `SALAS_URL` | URL del microservicio salas | `https://salas-boleteria.onrender.com` |
| `RESERVAS_URL` | URL del microservicio reservas | `https://reservas-boleteria.onrender.com` |
| `FRONTEND_URL` | URL del frontend (CORS) | `https://boleteria-cine.vercel.app` |
| `SCRAPER_SECRET_TOKEN` | Token para sincronizacion protegida | `token_seguro_aleatorio` |
| `MODELO_VERSION` | Version del modelo ML | `autoencoder-v1` |
| `LATENT_DIM` | Dimension del vector latente | `128` |
| `EMBEDDING_MODEL` | Modelo de embeddings | `paraphrase-multilingual-MiniLM-L12-v2` |

---

## Comandos de Operacion

### Desarrollo Local con Docker

```bash
# 1. Copiar variables de entorno
cp .env.example .env
# Editar .env con valores locales

# 2. Levantar todos los servicios
docker compose up -d

# 3. Ejecutar seed inicial (peliculas + salas)
npm run seed:all

# 4. Ejecutar scraper de Cine Colombia Bogota
npm run scraper
# O con Docker:
docker compose run --rm scraper

# 5. Entrenar autoencoder y generar embeddings
npm run train
# O con Docker:
docker compose run --rm ml-train

# 6. Verificar salud de los servicios
curl http://localhost:3002/health
curl http://localhost:3001/health
curl http://localhost:3003/health
curl http://localhost:3004/health
```

### Endpoints de la API (ms-peliculas en puerto 3002)

| Endpoint | Metodo | Descripcion | Auth |
|----------|--------|-------------|------|
| `/api/peliculas` | GET | Listar peliculas | Publico |
| `/api/peliculas/:id` | GET | Detalle de pelicula | Publico |
| `/api/peliculas/similares/:id?limit=6` | GET | Peliculas similares (coseno) | Publico |
| `/api/peliculas/recomendaciones/para-mi?limit=6` | GET | Recomendadas para usuario | JWT |
| `/api/peliculas/interacciones` | POST | Registrar vista/clic/favorito/calificacion | JWT |
| `/api/peliculas/interacciones/mi` | GET | Historial de interacciones | JWT |
| `/api/peliculas/sync` | POST | Upsert de peliculas (scraper) | x-scraper-token |
| `/health` | GET | Estado del servicio | Publico |

Ejemplo de peliculas similares:
```bash
curl http://localhost:3002/api/peliculas/similares/<pelicula_id>?limit=6
```

Ejemplo de recomendadas (requiere JWT):
```bash
curl -H "Authorization: Bearer <token>" \
  http://localhost:3002/api/peliculas/recomendaciones/para-mi?limit=6
```

Ejemplo de sincronizacion scraper:
```bash
curl -X POST http://localhost:3002/api/peliculas/sync \
  -H "x-scraper-token: <SCRAPER_SECRET_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '[{"titulo":"...","genero":["Accion"],...}]'
```

---

## Despliegue en Produccion

### 1. MongoDB Atlas
- Crear cluster gratuito en MongoDB Atlas (M0/M2)
- Obtener URI de conexion: `mongodb+srv://...`
- Configurar IP whitelist (permitir 0.0.0.0/0 o IPs de Render)

### 2. Backend en Render
- Crear 4 servicios web en Render: ms-usuarios, ms-peliculas, ms-salas, ms-reservas
- Conectar repositorio GitHub
- Configurar variables de entorno en Render Dashboard
- Cada servicio usa su propio Dockerfile

### 3. Scraper y ML en Render (Background Workers)
- Crear 2 Background Workers: `scraper` y `ml-train`
- Configurar cron job para scraper (cada 6-12 horas)
- ML train se ejecuta bajo demanda o tras el scraper

### 4. Frontend en Vercel
- Conectar repositorio a Vercel
- Configurar variable de entorno: `FRONTEND_URL`
- Las variables `ENV_PELICULAS_URL`, `ENV_USUARIOS_URL`, etc. se configuran en Vercel

### 5. CORS
- En produccion, configurar `FRONTEND_URL` en cada microservicio
- El CORS esta restringido al dominio del frontend

---

## Estructura de Carpetas

```
.
├── docker-compose.yml          # Orquestacion local (Docker)
├── .env.example                # Plantilla de variables de entorno
├── .env                        # Variables locales (no versionar)
├── package.json                # Scripts monorepo
├── ms-peliculas/               # Microservicio de peliculas + API recomendaciones
│   ├── index.js
│   ├── routes/peliculas.js
│   ├── models/Pelicula.js
│   ├── models/Interaccion.js
│   ├── scraper/                # Scraper de Cine Colombia Bogota
│   │   ├── scraper.js
│   │   ├── package.json
│   │   └── Dockerfile
│   ├── Dockerfile
│   └── package.json
├── ms-usuarios/                # Microservicio de usuarios (auth)
├── ms-salas/                   # Microservicio de salas y funciones
├── ms-reservas/                # Microservicio de reservas
├── ml-pipeline/                # Pipeline ML (embeddings + autoencoder)
│   ├── train.py
│   ├── requirements.txt
│   └── Dockerfile
├── frontend/                   # Frontend estatico (Vercel)
│   ├── index.html
│   ├── vercel.json
│   ├── css/style.css
│   └── js/
│       ├── config.js
│       ├── api.js
│       ├── auth.js
│       ├── cartelera.js
│       └── reservas.js
└── DEPLOY.md                   # Este archivo
```

---

## Notas Importantes

1. **LATENT_DIM debe ser 128** en produccion para coincidir con los vectores generados por el autoencoder.
2. **El scraper usa Playwright** para renderizado JS de Cine Colombia Bogota.
3. **El entrenamiento es desacoplado** de la API para no saturar RAM en tier gratuito.
4. **Cold start**: usuarios sin historial reciben estrenos destacados en cartelera.
5. **Interacciones**: vista, clic, favorito y calificacion se capturan para el perfil de usuario.
