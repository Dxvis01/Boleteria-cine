const Cartelera = {
    peliculas: [],
    recomendadas: [],

    async mostrar() {
        const app = document.getElementById('app');
        app.innerHTML = `
            <h2 class="section-title">Cartelera</h2>
            <div class="peliculas-grid" id="peliculas-grid">
                <div style="text-align:center;color:#C7D2DA;padding:20px;">Cargando cartelera...</div>
            </div>
            <h2 class="section-title" style="margin-top:40px;">Recomendadas para ti</h2>
            <div class="peliculas-grid" id="recomendadas-grid">
                <div style="text-align:center;color:#C7D2DA;padding:20px;">Cargando recomendaciones...</div>
            </div>
        `;

        try {
            this.peliculas = await API.get(`${CONFIG.PELICULAS_URL}/api/peliculas`);
            this.render();
            this.cargarRecomendadas();
        } catch (err) {
            document.getElementById('peliculas-grid').innerHTML = '<p style="text-align:center;color:#FF7A70;">Error al cargar peliculas. Intenta de nuevo mas tarde.</p>';
            document.getElementById('recomendadas-grid').innerHTML = '<p style="text-align:center;color:#FF7A70;">Error al cargar recomendaciones</p>';
        }
    },

    async cargarRecomendadas() {
        const grid = document.getElementById('recomendadas-grid');
        const token = localStorage.getItem('token');

        if (!token) {
            grid.innerHTML = this.renderDestacados();
            return;
        }

        grid.innerHTML = '<div style="text-align:center;color:#C7D2DA;padding:20px;">Cargando recomendaciones personalizadas...</div>';

        try {
            const data = await API.get(`${CONFIG.PELICULAS_URL}/api/peliculas/recomendaciones/para-mi`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            this.recomendadas = data.peliculas || [];
            if (this.recomendadas.length > 0) {
                grid.innerHTML = this.renderPeliculas(this.recomendadas, data.cold_start ? 'No tienes historial aún. Mostrando destacados:' : 'Recomendadas para ti:');
            } else {
                grid.innerHTML = this.renderDestacados();
            }
        } catch (err) {
            grid.innerHTML = '<p style="text-align:center;color:#FF7A70;">Error al cargar recomendaciones</p>';
        }
    },

    renderDestacados() {
        const destacados = this.peliculas.slice(0, 6);
        return destacados.length > 0
            ? this.renderPeliculas(destacados, 'Destacados en cartelera:')
            : '<p style="text-align:center;color:#C7D2DA;">No hay peliculas disponibles</p>';
    },

    render() {
        const grid = document.getElementById('peliculas-grid');
        grid.innerHTML = this.renderPeliculas(this.peliculas, '');
    },

    renderPeliculas(lista, subtitulo) {
        if (!lista || lista.length === 0) {
            return '<p style="text-align:center;color:#C7D2DA;">No hay peliculas disponibles</p>';
        }
        let html = subtitulo ? `<div style="margin-bottom:10px;font-weight:600;color:#D4A017;">${subtitulo}</div>` : '';
        html += lista.map(p => `
            <div class="pelicula-card" onclick="Cartelera.seleccionar('${p._id}')">
                <img src="${p.imagen || 'https://via.placeholder.com/220x300?text=Sin+Imagen'}" alt="${p.titulo}">
                <div class="info">
                    <h3>${p.titulo}</h3>
                    <div class="genero">${(p.genero || []).join(', ')} · ${p.duracion || 0} min</div>
                    <div class="sinopsis">${p.sinopsis || ''}</div>
                    <div class="precio">$${(p.precio || 0).toLocaleString()}</div>
                </div>
            </div>
        `).join('');
        return html;
    },

    async seleccionar(peliculaId) {
        const pelicula = this.peliculas.find(p => p._id === peliculaId) || this.recomendadas.find(p => p._id === peliculaId);
        if (!pelicula) return;

        // Capturar señal de vista
        if (Auth.usuario) {
            try {
                await API.post(`${CONFIG.PELICULAS_URL}/api/peliculas/interacciones`, {
                    peliculaId,
                    tipo: 'vista'
                }, {
                    headers: { Authorization: `Bearer ${localStorage.getItem('token') }` }
                });
            } catch (e) { /* silencioso */ }
        }

        const app = document.getElementById('app');
        app.innerHTML = `
            <button class="btn btn-secondary back-btn" onclick="Cartelera.mostrar()">← Volver a cartelera</button>
            <div class="detalle-pelicula">
                <img src="${pelicula.imagen || 'https://via.placeholder.com/220x300?text=Sin+Imagen'}" alt="${pelicula.titulo}" style="width:100%;max-width:300px;border-radius:10px;margin-bottom:20px;">
                <div>
                    <h1 style="color:#D4A017;">${pelicula.titulo}</h1>
                    <div class="genero" style="margin:10px 0;">${(pelicula.genero || []).join(', ')} · ${pelicula.clasificacion || ''} · ${pelicula.duracion || 0} min</div>
                    <p style="line-height:1.6;color:#16232E;">${pelicula.sinopsis || ''}</p>
                    <div style="margin:15px 0;">
                        <strong>Director:</strong> ${pelicula.director || 'N/A'}<br>
                        <strong>Reparto:</strong> ${(pelicula.reparto || []).join(', ') || 'N/A'}<br>
                        <strong>Formatos:</strong> ${(pelicula.formatos || []).join(', ') || 'N/A'}<br>
                        <strong>Precio:</strong> $${(pelicula.precio || 0).toLocaleString()}
                    </div>
                    <div class="seccion-similares" id="similares-grid">Cargando similares...</div>
                </div>
            </div>
        `;

        this.cargarSimilares(peliculaId);
    },

    async cargarSimilares(peliculaId) {
        const grid = document.getElementById('similares-grid');
        if (!grid) return;

        grid.innerHTML = '<div style="text-align:center;color:#C7D2DA;padding:20px;">Cargando peliculas similares...</div>';

        try {
            const similares = await API.get(`${CONFIG.PELICULAS_URL}/api/peliculas/similares/${peliculaId}`);
            if (similares && similares.length > 0) {
                grid.innerHTML = this.renderPeliculas(similares, 'Similares a esta pelicula:');
            } else {
                grid.innerHTML = '<p style="text-align:center;color:#C7D2DA;">No hay peliculas similares disponibles</p>';
            }
        } catch (err) {
            grid.innerHTML = '<p style="text-align:center;color:#FF7A70;">Error al cargar peliculas similares</p>';
        }
    },

    async verAsientos(funcionId, peliculaId) {
        this.asientosSeleccionados = [];
        const app = document.getElementById('app');
        app.innerHTML = '<button class="btn btn-secondary back-btn" onclick="Cartelera.seleccionar(\'' + peliculaId + '\')">← Volver</button><h2 class="section-title">Selecciona tus asientos</h2><div id="seats-area" class="seats-container">Cargando...</div>';

        try {
            const data = await API.get(`${CONFIG.SALAS_URL}/api/salas/funciones/${funcionId}/matriz`);
            const pelicula = this.peliculas.find(p => p._id === peliculaId);
            this.funcionActual = { id: funcionId, sala: data.sala, funcionId: funcionId, peliculaId: peliculaId };
            this.peliculaActual = pelicula;

            // Capturar señal de clic al intentar ver asientos
            if (Auth.usuario) {
                try {
                    await API.post(`${CONFIG.PELICULAS_URL}/api/peliculas/interacciones`, {
                        peliculaId,
                        tipo: 'clic'
                    }, {
                        headers: { Authorization: `Bearer ${localStorage.getItem('token') }` }
                    });
                } catch (e) { /* silencioso */ }
            }

            const mitadColumnas = Math.floor(data.columnas / 2);
            const plantillaColumnas = `repeat(${mitadColumnas}, auto) 30px repeat(${data.columnas - mitadColumnas}, auto)`;

            let html = `<p>Sala: ${data.sala} | ${data.filas} filas x ${data.columnas} columnas</p>`;

            html += '<div class="screen-container">';
            html += '<div class="screen-label">Pantalla</div>';
            html += '<div class="screen"></div>';
            html += '</div>';

            html += `<div class="seats-grid" style="grid-template-columns: ${plantillaColumnas};">`;
            data.matriz.forEach(fila => {
                fila.forEach((asiento, idx) => {
                    if (idx === mitadColumnas) {
                        html += '<div class="aisle"><div class="aisle-line"></div></div>';
                    }
                    const clase = asiento.ocupado ? 'ocupado' : 'disponible';
                    const click = asiento.ocupado ? '' : `onclick="Cartelera.toggleAsiento(${asiento.fila}, ${asiento.columna})"`;
                    html += `<div class="seat ${clase}" id="seat-${asiento.fila}-${asiento.columna}" ${click}>${asiento.fila + 1}${String.fromCharCode(65 + asiento.columna)}</div>`;
                });
            });
            html += '</div>';
            html += `
                <div class="seats-legend">
                    <div class="legend-item"><div class="legend-dot disponible"></div> Disponible</div>
                    <div class="legend-item"><div class="legend-dot seleccionado"></div> Seleccionado</div>
                    <div class="legend-item"><div class="legend-dot ocupado"></div> Ocupado</div>
                </div>
                <p id="seats-count">Asientos seleccionados: 0</p>
                <button class="btn btn-primary" style="max-width:300px;margin:10px auto;display:block;" onclick="Cartelera.confirmarSeleccion()">Confirmar asientos</button>
            `;
            document.getElementById('seats-area').innerHTML = html;
        } catch (err) {
            document.getElementById('seats-area').innerHTML = '<p style="color:#FF7A70;">Error al cargar asientos</p>';
        }
    },

    asientosSeleccionados: [],
    funcionActual: null,
    peliculaActual: null,

    toggleAsiento(fila, columna) {
        const idx = this.asientosSeleccionados.findIndex(a => a.fila === fila && a.columna === columna);
        const el = document.getElementById(`seat-${fila}-${columna}`);
        if (idx >= 0) {
            this.asientosSeleccionados.splice(idx, 1);
            el.classList.remove('selected');
            el.classList.add('disponible');
        } else {
            this.asientosSeleccionados.push({ fila, columna });
            el.classList.remove('disponible');
            el.classList.add('selected');
        }
        document.getElementById('seats-count').textContent = `Asientos seleccionados: ${this.asientosSeleccionados.length}`;
    },

    confirmarSeleccion() {
        if (this.asientosSeleccionados.length === 0) {
            alert('Selecciona al menos un asiento');
            return;
        }
        Reservas.mostrarConfirmacion(this.funcionActual, this.peliculaActual, this.asientosSeleccionados);
    }
};
