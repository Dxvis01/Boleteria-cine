import os
import re
import json
import joblib
import numpy as np
from datetime import datetime
from pathlib import Path
from pymongo import MongoClient
from sentence_transformers import SentenceTransformer
from sklearn.preprocessing import MultiLabelBinarizer, MinMaxScaler
from sklearn.model_selection import train_test_split
import tensorflow as tf
from tensorflow import keras
from tensorflow.keras import layers
import unicodedata

MONGO_URI = os.getenv('MONGO_URI', 'mongodb://localhost:27017/boleteria-peliculas')
DB_NAME = os.getenv('DB_NAME', 'boleteria-peliculas')
MODELO_VERSION = os.getenv('MODELO_VERSION', 'autoencoder-v1')
LATENT_DIM = int(os.getenv('LATENT_DIM', '128'))
EMBEDDING_MODEL = os.getenv('EMBEDDING_MODEL', 'paraphrase-multilingual-MiniLM-L12-v2')
MODEL_DIR = os.getenv('MODEL_DIR', './modelo_artefacto')

def limpiar_texto_esp(texto):
    if not texto:
        return ''
    texto = str(texto)
    texto = unicodedata.normalize('NFKD', texto)
    texto = ''.join(c for c in texto if not unicodedata.combining(c))
    texto = texto.lower()
    texto = re.sub(r'https?://\S+|www\.\S+', ' ', texto)
    texto = re.sub(r'[^\w\s\u00C0-\u024F]', ' ', texto)
    texto = re.sub(r'\s+', ' ', texto).strip()
    return texto

def cargar_peliculas_desde_mongo():
    client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=15000)
    db = client[DB_NAME]
    peliculas = list(db.peliculas.find({}))
    client.close()
    return peliculas

def preparar_caracteristicas(peliculas):
    textos = []
    generos_lista = []
    clasificaciones = []
    duraciones = []
    formatos_lista = []
    repartos_lista = []
    ids = []

    for p in peliculas:
        ids.append(str(p['_id']))
        sinopsis = limpiar_texto_esp(p.get('sinopsis', ''))
        textos.append(sinopsis if sinopsis else 'sin sinopsis disponible')

        generos = p.get('genero', []) or []
        if isinstance(generos, str):
            generos = [g.strip() for g in generos.split(',') if g.strip()]
        generos_lista.append(generos)

        clasificaciones.append(p.get('clasificacion', '') or '')

        duracion = p.get('duracion', 0) or 0
        duraciones.append(float(duracion))

        formatos = p.get('formatos', []) or []
        if isinstance(formatos, str):
            formatos = [f.strip() for f in formatos.split(',') if f.strip()]
        formatos_lista.append(formatos)

        reparto = p.get('reparto', []) or []
        if isinstance(reparto, str):
            reparto = [r.strip() for r in reparto.split(',') if r.strip()]
        repartos_lista.append(reparto)

    return {
        'ids': ids,
        'textos': textos,
        'generos_lista': generos_lista,
        'clasificaciones': clasificaciones,
        'duraciones': np.array(duraciones, dtype=np.float32).reshape(-1, 1),
        'formatos_lista': formatos_lista,
        'repartos_lista': repartos_lista
    }

def codificar_estructurados(caract):
    mlb_genero = MultiLabelBinarizer()
    generos_cod = mlb_genero.fit_transform(caract['generos_lista']).astype(np.float32)

    mlb_formato = MultiLabelBinarizer()
    formatos_cod = mlb_formato.fit_transform(caract['formatos_lista']).astype(np.float32)

    mlb_reparto = MultiLabelBinarizer()
    repartos_cod = mlb_reparto.fit_transform(caract['repartos_lista']).astype(np.float32)

    # Clasificación como one-hot simple
    clas_unicas = sorted(set(c for c in caract['clasificaciones'] if c))
    mapa_clas = {c: i for i, c in enumerate(clas_unicas)}
    clas_cod = np.zeros((len(caract['clasificaciones']), max(len(clas_unicas), 1)), dtype=np.float32)
    for i, c in enumerate(caract['clasificaciones']):
        if c in mapa_clas:
            clas_cod[i, mapa_clas[c]] = 1.0

    scaler = MinMaxScaler()
    dur_cod = scaler.fit_transform(caract['duraciones']).astype(np.float32)

    estructurado = np.hstack([
        generos_cod,
        formatos_cod,
        repartos_cod,
        clas_cod,
        dur_cod
    ]).astype(np.float32)

    return estructurado, {
        'mlb_genero': mlb_genero,
        'mlb_formato': mlb_formato,
        'mlb_reparto': mlb_reparto,
        'mapa_clas': mapa_clas,
        'scaler_dur': scaler
    }

def generar_embeddings_texto(textos):
    model = SentenceTransformer(EMBEDDING_MODEL)
    embeddings = model.encode(textos, show_progress_bar=True, convert_to_numpy=True)
    return embeddings.astype(np.float32), model

def construir_autoencoder(dim_entrada, latente_dim):
    inputs = keras.Input(shape=(dim_entrada,))
    x = layers.Dense(256, activation='relu')(inputs)
    x = layers.Dense(128, activation='relu')(x)
    latente = layers.Dense(latente_dim, activation='relu', name='latente')(x)
    x = layers.Dense(128, activation='relu')(latente)
    x = layers.Dense(256, activation='relu')(x)
    outputs = layers.Dense(dim_entrada, activation='linear')(x)

    autoencoder = keras.Model(inputs, outputs)
    encoder = keras.Model(inputs, latente)

    autoencoder.compile(optimizer='adam', loss='mse')
    return autoencoder, encoder

def normalizar_vector(v):
    norma = np.linalg.norm(v)
    if norma == 0:
        return v
    return v / norma

def guardar_artefactos(encoder, st_model, codificadores, scaler_dur, mapa_clas, modelo_version, latent_dim):
    """Guarda el encoder, el modelo de embeddings y los codificadores para reproducibilidad."""
    model_path = Path(MODEL_DIR)
    model_path.mkdir(parents=True, exist_ok=True)

    # Guardar encoder de Keras
    encoder_path = model_path / f'encoder_{modelo_version}.keras'
    encoder.save(str(encoder_path))

    # Guardar codificadores de sklearn con joblib
    codificadores_path = model_path / f'codificadores_{modelo_version}.joblib'
    joblib.dump({
        'mlb_genero': codificadores['mlb_genero'],
        'mlb_formato': codificadores['mlb_formato'],
        'mlb_reparto': codificadores['mlb_reparto'],
        'mapa_clas': mapa_clas,
        'scaler_dur': scaler_dur,
        'latent_dim': latent_dim,
        'modelo_version': modelo_version,
        'embedding_model': EMBEDDING_MODEL,
        'fecha_entrenamiento': datetime.utcnow().isoformat()
    }, str(codificadores_path))

    print(f'Artefactos guardados en {model_path}/')
    return str(encoder_path), str(codificadores_path)

def guardar_vectores_en_mongo(ids, vectores, modelo_version):
    client = MongoClient(MONGO_URI, serverSelectionTimeoutMS=15000)
    db = client[DB_NAME]
    fecha = datetime.utcnow()

    operaciones = []
    for pid, vec in zip(ids, vectores):
        operaciones.append({
            'filter': {'_id': __import__('bson').ObjectId(pid)},
            'update': {
                '$set': {
                    'vector': vec.tolist(),
                    'modelo_version': modelo_version,
                    'fecha_modelo': fecha
                }
            },
            'upsert': True
        })

    from pymongo import UpdateOne
    ops = [UpdateOne(op['filter'], op['update'], upsert=op['upsert']) for op in operaciones]
    if ops:
        db.peliculas.bulk_write(ops)

    client.close()
    print(f'Guardados {len(ops)} vectores en MongoDB (modelo: {modelo_version})')

def evaluar_vecinos_cercanos(ids, vectores, peliculas_por_id, top_k=5):
    from sklearn.metrics.pairwise import cosine_similarity
    sim = cosine_similarity(vectores)
    print('\n=== Evaluacion de vecinos mas cercanos ===')
    for i in range(min(5, len(ids))):
        pid = ids[i]
        peli = peliculas_por_id.get(pid, {})
        tit = peli.get('titulo', 'N/A')
        generos = peli.get('genero', [])
        sims = sim[i].copy()
        sims[i] = -1
        top_idx = np.argsort(sims)[::-1][:top_k]
        vecinos = []
        for j in top_idx:
            vpid = ids[j]
            vpeli = peliculas_por_id.get(vpid, {})
            vecinos.append({
                'titulo': vpeli.get('titulo', 'N/A'),
                'genero': vpeli.get('genero', []),
                'similitud': round(float(sims[j]), 4)
            })
        print(f'\nPelícula: {tit} | Géneros: {generos}')
        for v in vecinos:
            print(f"  -> {v['titulo']} | {v['genero']} | cos={v['similitud']}")

def main():
    print('=== Pipeline de Embeddings + Autoencoder ===')
    print(f'Modelo versión: {MODELO_VERSION}')
    print(f'Latent dim: {LATENT_DIM}')

    peliculas = cargar_peliculas_desde_mongo()
    if not peliculas:
        print('No hay peliculas en MongoDB. Ejecuta el scraper primero.')
        return

    print(f'Peliculas cargadas: {len(peliculas)}')
    peliculas_por_id = {str(p['_id']): p for p in peliculas}

    caract = preparar_caracteristicas(peliculas)
    estructurado, codificadores = codificar_estructurados(caract)
    print(f'Dimensión estructurada: {estructurado.shape[1]}')

    embeddings_texto, st_model = generar_embeddings_texto(caract['textos'])
    print(f'Dimensión embeddings texto: {embeddings_texto.shape[1]}')

    X = np.hstack([embeddings_texto, estructurado]).astype(np.float32)
    print(f'Dimensión entrada autoencoder: {X.shape[1]}')

    X_train, X_val = train_test_split(X, test_size=0.2, random_state=42)

    autoencoder, encoder = construir_autoencoder(X.shape[1], LATENT_DIM)

    historial = autoencoder.fit(
        X_train, X_train,
        validation_data=(X_val, X_val),
        epochs=30,
        batch_size=16,
        verbose=1,
        callbacks=[
            keras.callbacks.EarlyStopping(patience=5, restore_best_weights=True)
        ]
    )

    loss_val = historial.history['val_loss'][-1]
    print(f'\nError de reconstruccion (validacion): {loss_val:.6f}')

    vectores_latentes = encoder.predict(X, verbose=0)
    vectores_norm = np.array([normalizar_vector(v) for v in vectores_latentes])

    guardar_vectores_en_mongo(caract['ids'], vectores_norm, MODELO_VERSION)

    # Guardar artefactos del modelo para reproducibilidad y inferencia futura
    scaler_dur = codificadores.get('scaler_dur')
    mapa_clas = codificadores.get('mapa_clas', {})
    encoder_path, cod_path = guardar_artefactos(
        encoder, st_model, codificadores, scaler_dur, mapa_clas,
        MODELO_VERSION, LATENT_DIM
    )
    print(f'Encoder: {encoder_path}')
    print(f'Codificadores: {cod_path}')

    evaluar_vecinos_cercanos(caract['ids'], vectores_norm, peliculas_por_id)

    print('\n=== Pipeline completado ===')

if __name__ == '__main__':
    main()
