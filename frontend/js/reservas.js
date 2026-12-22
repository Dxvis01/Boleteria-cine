const Reservas = {
    async mostrarConfirmacion(funcion, pelicula, asientos) {
        const total = pelicula.precio * asientos.length;
        const asientosTexto = asientos.map(a => `${a.fila + 1}${String.fromCharCode(65 + a.columna)}`).join(', ');

        const app = document.getElementById('app');
        app.innerHTML = `
            <button class="btn btn-secondary back-btn" onclick="Cartelera.verAsientos('${funcion.id}', '${funcion.peliculaId}')">← Volver</button>
            <div class="resumen">
                <h3>Resumen de Reserva</h3>
                <p><strong>Pelicula:</strong> ${pelicula.titulo}</p>
                <p><strong>Sala:</strong> ${funcion.sala}</p>
                <p><strong>Asientos:</strong> ${asientosTexto}</p>
                <p><strong>Precio por entrada:</strong> $${pelicula.precio.toLocaleString()}</p>
                <p><strong>Cantidad:</strong> ${asientos.length}</p>
                <div class="total-line">Total: $${total.toLocaleString()}</div>
            </div>
            <button id="btn-confirmar-reserva" class="btn btn-primary" style="max-width:400px;margin:0 auto;display:block;">Confirmar Reserva</button>
        `;

        document.getElementById('btn-confirmar-reserva').addEventListener('click', () => {
            this.confirmar(funcion.id, funcion.peliculaId, asientos, total);
        });
    },

    async confirmar(funcionId, peliculaId, asientos, total) {
        try {
            const usuario = JSON.parse(localStorage.getItem('usuario'));
            const respuesta = await API.post(`${CONFIG.RESERVAS_URL}/api/reservas`, {
                usuarioId: usuario.id,
                funcionId,
                peliculaId,
                asientos,
                total
            });

            const codigoBoleto = respuesta.reserva?.codigoBoleto || '';

            const app = document.getElementById('app');
            app.innerHTML = `
                <div class="confirmacion">
                    <div class="check">OK</div>
                    <h2>Reserva Confirmada!</h2>
                    <p>Tu reserva ha sido registrada exitosamente.</p>
                    <div class="boleto-codigo">
                        <p class="boleto-label">Tu codigo de boleto:</p>
                        <code class="boleto-texto">${codigoBoleto}</code>
                    </div>
                    <button class="btn btn-primary" style="max-width:300px;margin:20px auto 0;" onclick="App.cartelera()">Volver a Cartelera</button>
                    <button class="btn btn-secondary" style="max-width:300px;margin:10px auto 0;width:100%;" onclick="App.misReservas()">Ver Mis Reservas</button>
                </div>
            `;
        } catch (err) {
            alert('Error al confirmar reserva: ' + err.message);
        }
    },

    async mostrarMisReservas() {
        const app = document.getElementById('app');
        app.innerHTML = '<h2 class="section-title">Mis Reservas</h2><div id="reservas-list">Cargando...</div>';

        try {
            const usuario = JSON.parse(localStorage.getItem('usuario'));
            const reservas = await API.get(`${CONFIG.RESERVAS_URL}/api/reservas/usuario/${usuario.id}`);

            if (reservas.length === 0) {
                document.getElementById('reservas-list').innerHTML = '<p style="text-align:center;color:#C7D2DA;">No tienes reservas aun</p>';
                return;
            }

            document.getElementById('reservas-list').innerHTML = reservas.map(r => `
                <div class="reserva-card" id="reserva-${r._id}">
                    <img src="${r.peliculaImagen || 'https://via.placeholder.com/80x120?text=Cine'}" alt="${r.peliculaTitulo}">
                    <div class="detalles">
                        <h3>${r.peliculaTitulo || 'Pelicula'}</h3>
                        <p>Asientos: ${r.asientos.map(a => a.fila + 1 + String.fromCharCode(65 + a.columna)).join(', ')}</p>
                        <p>Fecha reserva: ${new Date(r.fechaReserva).toLocaleDateString()}</p>
                        <p>Funcion ID: ${r.funcionId}</p>
                        <div class="boleto-codigo-inline">
                            <span class="boleto-label-sm">Codigo boleto:</span>
                            <code class="boleto-texto-sm">${r.codigoBoleto || 'N/A'}</code>
                            <span class="boleto-estado ${r.codigoConfirmado ? 'confirmado' : 'pendiente'}">${r.codigoConfirmado ? 'Confirmado' : 'Pendiente'}</span>
                        </div>
                    </div>
                    <div class="total">$${r.total.toLocaleString()}</div>
                    <div class="reserva-acciones">
                        ${!r.codigoConfirmado ? `<button class="btn btn-sm btn-confirmar-boleto" onclick="Reservas.confirmarBoleto('${r._id}')">Confirmar Boleto</button>` : ''}
                        <button class="btn btn-sm btn-cambiar" onclick="Reservas.abrirModalCambiar('${r._id}', '${r.funcionId}', '${JSON.stringify(r.asientos).replace(/"/g, '&quot;')}', ${r.total})">Cambiar Asientos</button>
                        <button class="btn btn-sm btn-cancelar" onclick="Reservas.cancelar('${r._id}')">Cancelar Reserva</button>
                    </div>
                </div>
            `).join('');
        } catch (err) {
            document.getElementById('reservas-list').innerHTML = '<p style="color:#FF7A70;">Error al cargar reservas</p>';
        }
    },

    async cancelar(reservaId) {
        if (!confirm('Estas seguro de que deseas cancelar esta reserva? Los asientos seran liberados.')) {
            return;
        }

        try {
            await API.delete(`${CONFIG.RESERVAS_URL}/api/reservas/${reservaId}`);
            const card = document.getElementById(`reserva-${reservaId}`);
            if (card) {
                card.style.opacity = '0';
                card.style.transform = 'translateX(50px)';
                card.style.transition = 'all 0.4s ease';
                setTimeout(() => card.remove(), 400);
            }
            this.mostrarNotificacion('Reserva cancelada y asientos liberados');
        } catch (err) {
            alert('Error al cancelar reserva: ' + err.message);
        }
    },

    async confirmarBoleto(reservaId) {
        try {
            await API.put(`${CONFIG.RESERVAS_URL}/api/reservas/${reservaId}/confirmar`);
            this.mostrarNotificacion('Boleto confirmado exitosamente');
            this.mostrarMisReservas();
        } catch (err) {
            alert('Error al confirmar boleto: ' + err.message);
        }
    },

    async abrirModalCambiar(reservaId, funcionId, asientosActuales, totalActual) {
        const asientos = JSON.parse(asientosActuales);

        const modal = document.createElement('div');
        modal.className = 'modal-overlay';
        modal.id = 'modal-cambiar-asientos';
        modal.innerHTML = `
            <div class="modal-content">
                <div class="modal-header">
                    <h3>Cambiar Asientos</h3>
                    <button class="modal-close" onclick="Reservas.cerrarModal()">&times;</button>
                </div>
                <div class="modal-body">
                    <p>Selecciona los nuevos asientos para esta funcion:</p>
                    <p style="color:#4A5A68;font-size:0.85rem;">Asientos actuales: ${asientos.map(a => a.fila + 1 + String.fromCharCode(65 + a.columna)).join(', ')}</p>
                    <div id="modal-seats-area" class="seats-container">Cargando mapa de asientos...</div>
                </div>
                <div class="modal-footer">
                    <button class="btn btn-secondary" onclick="Reservas.cerrarModal()">Cancelar</button>
                    <button id="btn-guardar-asientos" class="btn btn-primary" style="width:auto;" disabled>Guardar Cambios</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        try {
            const data = await API.get(`${CONFIG.SALAS_URL}/api/salas/funciones/${funcionId}/matriz`);
            const mitadColumnas = Math.floor(data.columnas / 2);
            const plantillaColumnas = `repeat(${mitadColumnas}, auto) 30px repeat(${data.columnas - mitadColumnas}, auto)`;

            let html = `<p>Sala: ${data.sala}</p>`;
            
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
                    const esActual = asientos.some(a => a.fila === asiento.fila && a.columna === asiento.columna);
                    const clase = asiento.ocupado && !esActual ? 'ocupado' : (esActual ? 'selected' : 'disponible');
                    const click = (asiento.ocupado && !esActual) ? '' : `onclick="Reservas.toggleModalAsiento(${asiento.fila}, ${asiento.columna})"`;
                    html += `<div class="seat ${clase}" id="modal-seat-${asiento.fila}-${asiento.columna}" ${click}>${asiento.fila + 1}${String.fromCharCode(65 + asiento.columna)}</div>`;
                });
            });
            html += '</div>';
            html += `
                <div class="seats-legend">
                    <div class="legend-item"><div class="legend-dot disponible"></div> Disponible</div>
                    <div class="legend-item"><div class="legend-dot seleccionado"></div> Seleccionado</div>
                    <div class="legend-item"><div class="legend-dot ocupado"></div> Ocupado</div>
                </div>
                <p id="modal-seats-count">Asientos seleccionados: ${asientos.length}</p>
            `;

            document.getElementById('modal-seats-area').innerHTML = html;

            this._modalAsientosSeleccionados = [...asientos];
            this._modalReservaId = reservaId;
            this._modalFuncionId = funcionId;
            this._modalTotal = totalActual;

            const btnGuardar = document.getElementById('btn-guardar-asientos');
            btnGuardar.disabled = false;
            btnGuardar.addEventListener('click', () => this.guardarCambiosAsientos());
        } catch (err) {
            document.getElementById('modal-seats-area').innerHTML = '<p style="color:#C0392B;">Error al cargar mapa de asientos</p>';
        }
    },

    toggleModalAsiento(fila, columna) {
        const idx = this._modalAsientosSeleccionados.findIndex(a => a.fila === fila && a.columna === columna);
        const el = document.getElementById(`modal-seat-${fila}-${columna}`);
        if (idx >= 0) {
            this._modalAsientosSeleccionados.splice(idx, 1);
            el.classList.remove('selected');
            el.classList.add('disponible');
        } else {
            this._modalAsientosSeleccionados.push({ fila, columna });
            el.classList.remove('disponible');
            el.classList.add('selected');
        }
        document.getElementById('modal-seats-count').textContent = `Asientos seleccionados: ${this._modalAsientosSeleccionados.length}`;
    },

    async guardarCambiosAsientos() {
        if (this._modalAsientosSeleccionados.length === 0) {
            alert('Selecciona al menos un asiento');
            return;
        }

        try {
            const usuario = JSON.parse(localStorage.getItem('usuario'));

            const funcion = await API.get(`${CONFIG.SALAS_URL}/api/salas/funciones/${this._modalFuncionId}`);
            let precioUnitario = 8500;
            try {
                const pelicula = await API.get(`${CONFIG.PELICULAS_URL}/api/peliculas/${funcion.peliculaId}`);
                precioUnitario = pelicula.precio;
            } catch (e) {}

            const nuevoTotal = precioUnitario * this._modalAsientosSeleccionados.length;

            await API.put(`${CONFIG.RESERVAS_URL}/api/reservas/${this._modalReservaId}/asientos`, {
                asientos: this._modalAsientosSeleccionados,
                total: nuevoTotal
            });

            this.cerrarModal();
            this.mostrarNotificacion('Asientos actualizados exitosamente');
            this.mostrarMisReservas();
        } catch (err) {
            alert('Error al guardar cambios: ' + err.message);
        }
    },

    cerrarModal() {
        const modal = document.getElementById('modal-cambiar-asientos');
        if (modal) {
            modal.style.opacity = '0';
            modal.style.transition = 'opacity 0.3s ease';
            setTimeout(() => modal.remove(), 300);
        }
    },

    mostrarNotificacion(mensaje) {
        const notif = document.createElement('div');
        notif.className = 'notificacion-exito';
        notif.textContent = mensaje;
        document.body.appendChild(notif);
        setTimeout(() => {
            notif.style.opacity = '0';
            notif.style.transition = 'opacity 0.5s ease';
            setTimeout(() => notif.remove(), 500);
        }, 3000);
    }
};
