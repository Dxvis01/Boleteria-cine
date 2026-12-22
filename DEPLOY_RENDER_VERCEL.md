# Despliegue en Produccion - Boleteria Cine

## Resumen de arquitectura

| Componente | Plataforma | Tipo | URL |
|------------|-----------|------|-----|
| Frontend | Vercel | Static HTML/JS | `https://boleteria-cine.vercel.app` |
| ms-usuarios | Render | Web Service | `https://usuarios-boleteria.onrender.com` |
| ms-peliculas | Render | Web Service | `https://api-boleteria.onrender.com` |
| ms-salas | Render | Web Service | `https://salas-boleteria.onrender.com` |
| ms-reservas | Render | Web Service | `https://reservas-boleteria.onrender.com` |
| scraper | Render | Background Worker (cron) | Job programado |
| ml-train | Render | Background Worker (manual) | Job bajo demanda |
| MongoDB | MongoDB Atlas | Cluster M0/M2 | `cluster0.g6nw1xb.mongodb.net` |

---

## Paso 0: Requisitos previos

1. Cuenta en [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) con cluster `cluster0.g6nw1xb`
2. Cuenta en [Render](https://dashboard.render.com)
3. Cuenta en [Vercel](https://vercel.com)
4. Tu repositorio en GitHub

---

## Paso 1: MongoDB Atlas

1. Inicia sesión en MongoDB Atlas
2. Ve a tu cluster `cluster0.g6nw1xb`
3. **Database Access** → añade usuario `juandavidamaya00_db_user` con contraseña segura
4. **Network Access** → añade IP `0.0.0.0/0` (permitir acceso desde Render y Vercel)
5. Obtén el string de conexión:
   ```
   mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-peliculas?retryWrites=true&w=majority
   ```
6. Reemplaza `<db_password>` con tu contraseña real

---

## Paso 2: Backend en Render (4 Web Services)

Para cada microservicio, ve a **https://dashboard.render.com/web/new** y configura:

### ms-peliculas (API principal + recomendaciones)

| Campo | Valor |
|-------|-------|
| Runtime | Docker |
| Repositorio | Tu repo de GitHub |
| Dockerfile path | `./ms-peliculas/Dockerfile` |
| Name | `api-boleteria` |

**Environment Variables:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-peliculas?retryWrites=true&w=majority
DB_NAME=boleteria-peliculas
PORT=3002
FRONTEND_URL=https://boleteria-cine.vercel.app
JWT_SECRET=<secreto_seguro_aleatorio>
SCRAPER_SECRET_TOKEN=<token_seguro_aleatorio>
DB_NAME=boleteria-peliculas
MODELO_VERSION=autoencoder-v1
LATENT_DIM=128
EMBEDDING_MODEL=paraphrase-multilingual-MiniLM-L12-v2
```

### ms-usuarios

| Campo | Valor |
|-------|-------|
| Runtime | Docker |
| Dockerfile path | `./ms-usuarios/Dockerfile` |
| Name | `usuarios-boleteria` |

**Environment Variables:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-usuarios?retryWrites=true&w=majority
DB_NAME=boleteria-usuarios
PORT=3001
JWT_SECRET=<secreto_seguro_aleatorio>
```

### ms-salas

| Campo | Valor |
|-------|-------|
| Runtime | Docker |
| Dockerfile path | `./ms-salas/Dockerfile` |
| Name | `salas-boleteria` |

**Environment Variables:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-salas?retryWrites=true&w=majority
DB_NAME=boleteria-salas
PORT=3003
```

### ms-reservas

| Campo | Valor |
|-------|-------|
| Runtime | Docker |
| Dockerfile path | `./ms-reservas/Dockerfile` |
| Name | `reservas-boleteria` |

**Environment Variables:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-reservas?retryWrites=true&w=majority
DB_NAME=boleteria-reservas
PORT=3004
JWT_SECRET=<secreto_seguro_aleatorio>
PELICULAS_URL=https://api-boleteria.onrender.com
MS_SALAS_URL=https://salas-boleteria.onrender.com
```

---

## Paso 3: Background Workers en Render (scraper + ml-train)

### scraper (cron job cada 6 horas)

Ve a **https://dashboard.render.com** → **New** → **Background Worker**:

| Campo | Valor |
|-------|-------|
| Runtime | Docker |
| Dockerfile path | `./ms-peliculas/scraper/Dockerfile` |
| Name | `scraper-boleteria` |

**Environment Variables:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-peliculas?retryWrites=true&w=majority
PELICULAS_URL=https://api-boleteria.onrender.com
SCRAPER_SECRET_TOKEN=<token_seguro_aleatorio>
```

**Cron Schedule:** `0 */6 * * *` (cada 6 horas)

### ml-train (ejecucion bajo demanda)

| Campo | Valor |
|-------|-------|
| Runtime | Docker |
| Dockerfile path | `./ml-pipeline/Dockerfile` |
| Name | `ml-train-boleteria` |

**Environment Variables:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-peliculas?retryWrites=true&w=majority
DB_NAME=boleteria-peliculas
MODELO_VERSION=autoencoder-v1
LATENT_DIM=128
EMBEDDING_MODEL=paraphrase-multilingual-MiniLM-L12-v2
```

**Nota:** Este worker no tiene cron; se ejecuta manualmente tras el scraper cuando necesites regenerar embeddings.

---

## Paso 4: Frontend en Vercel

1. Ve a **https://vercel.com/welcome?teamSlug=admin-5c28**
2. Conecta tu repositorio de GitHub
3. Selecciona la carpeta `frontend/` como directorio raíz
4. Framework preset: **Vite** (o "Other" si no aparece)
5. Build Command: (dejar vacío, es sitio estático)
6. Output Directory: `frontend/` o `.`

**Environment Variables en Vercel (Project Settings → Environment Variables):**

| Variable | Valor |
|----------|-------|
| `ENV_PELICULAS_URL` | `https://api-boleteria.onrender.com` |
| `ENV_USUARIOS_URL` | `https://usuarios-boleteria.onrender.com` |
| `ENV_SALAS_URL` | `https://salas-boleteria.onrender.com` |
| `ENV_RESERVAS_URL` | `https://reservas-boleteria.onrender.com` |

7. Después del deploy, anota la URL de Vercel (ej: `https://boleteria-cine.vercel.app`)
8. Actualiza `FRONTEND_URL` en todos los servicios de Render con esa URL

---

## Paso 5: CORS y Seguridad

En cada microservicio de Render, asegura que `FRONTEND_URL` apunte a tu dominio de Vercel real. El CORS ya está configurado en `ms-peliculas/index.js` para restringir a ese dominio en producción.

---

## Paso 6: Ejecutar seed y scraper (primera vez)

Despues de que todos los servicios esten arriba:

### 1. Seed inicial de peliculas y salas
```bash
# Opcional: si quieres poblar con datos de ejemplo
curl -X POST https://api-boleteria.onrender.com/api/peliculas/sync \
  -H "x-scraper-token: <SCRAPER_SECRET_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '[{...datos de peliculas...}]'
```

O usar el seed.js localmente:
```bash
npm run seed:all
```

### 2. Ejecutar scraper de Cine Colombia Bogota
En Render Dashboard, ve al Background Worker `scraper-boleteria` y haz clic en **Manual Deploy** o espera al cron programado.

### 3. Entrenar autoencoder (generar embeddings)
En Render Dashboard, ve al Background Worker `ml-train-boleteria` y haz **Manual Deploy**. Esto generará los vectores latentes en MongoDB.

---

## Paso 7: Verificacion

```bash
# Health checks
curl https://api-boleteria.onrender.com/health
curl https://usuarios-boleteria.onrender.com/health
curl https://salas-boleteria.onrender.com/health
curl https://reservas-boleteria.onrender.com/health

# Listar peliculas
curl https://api-boleteria.onrender.com/api/peliculas

# Peliculas similares (despues de entrenar)
curl https://api-boleteria.onrender.com/api/peliculas/similares/<pelicula_id>?limit=6

# Recomendadas (requiere JWT)
curl -H "Authorization: Bearer <token_jwt>" \
  https://api-boleteria.onrender.com/api/peliculas/recomendaciones/para-mi?limit=6
```

---

## Variables de entorno resumen (copiar y pegar en Render)

**Para TODOS los servicios web:**
```
MONGO_URI=mongodb+srv://juandavidamaya00_db_user:<db_password>@cluster0.g6nw1xb.mongodb.net/boleteria-<nombre_db>?retryWrites=true&w=majority
DB_NAME=boleteria-<nombre_db>
JWT_SECRET=<cambiar_por_secreto_seguro>
FRONTEND_URL=https://boleteria-cine.vercel.app
SCRAPER_SECRET_TOKEN=<cambiar_por_token_seguro>
```

**Para ms-peliculas adicionalmente:**
```
PORT=3002
MODELO_VERSION=autoencoder-v1
LATENT_DIM=128
EMBEDDING_MODEL=paraphrase-multilingual-MiniLM-L12-v2
```

**Para ms-reservas adicionalmente:**
```
PELICULAS_URL=https://api-boleteria.onrender.com
MS_SALAS_URL=https://salas-boleteria.onrender.com
```

---

## Comandos locales (para pruebas antes de subir)

```bash
# Levantar todo en Docker local
docker compose up -d

# Seed inicial
npm run seed:all

# Scraper Cine Colombia Bogota
npm run scraper

# Entrenar autoencoder
npm run train

# Verificar salud
curl http://localhost:3002/health
curl http://localhost:5500/
```
