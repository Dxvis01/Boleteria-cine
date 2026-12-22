const Auth = {
    usuario: null,

    init() {
        const data = localStorage.getItem('usuario');
        if (data) {
            this.usuario = JSON.parse(data);
            this.updateNav();
        }
    },

    updateNav() {
        const logueado = !!this.usuario;
        document.getElementById('nav-login').style.display = logueado ? 'none' : '';
        document.getElementById('nav-registro').style.display = logueado ? 'none' : '';
        document.getElementById('nav-cartelera').style.display = '';
        document.getElementById('nav-misreservas').style.display = logueado ? '' : 'none';
        document.getElementById('nav-logout').style.display = logueado ? '' : 'none';
        document.getElementById('nav-usuario').style.display = logueado ? '' : 'none';
        if (logueado) {
            document.getElementById('nav-usuario').textContent = this.usuario.nombre;
        }
    },

    showLogin() {
        document.getElementById('app').innerHTML = `
            <div class="form-container">
                <h2>Iniciar Sesion</h2>
                <div id="login-error" class="error-msg"></div>
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" id="login-email" placeholder="tu@email.com">
                </div>
                <div class="form-group">
                    <label>Contrasena</label>
                    <input type="password" id="login-password" placeholder="Tu contrasena">
                </div>
                <button class="btn btn-primary" onclick="Auth.login()">Ingresar</button>
                <button class="btn btn-secondary" onclick="Auth.showRegistro()" style="width:100%;">Crear cuenta</button>
            </div>
        `;
    },

    showRegistro() {
        document.getElementById('app').innerHTML = `
            <div class="form-container">
                <h2>Registrarse</h2>
                <div id="registro-error" class="error-msg"></div>
                <div class="form-group">
                    <label>Nombre</label>
                    <input type="text" id="reg-nombre" placeholder="Tu nombre">
                </div>
                <div class="form-group">
                    <label>Email</label>
                    <input type="email" id="reg-email" placeholder="tu@email.com">
                </div>
                <div class="form-group">
                    <label>Contrasena</label>
                    <input type="password" id="reg-password" placeholder="Tu contrasena">
                </div>
                <button class="btn btn-primary" onclick="Auth.registro()">Registrarse</button>
                <button class="btn btn-secondary" onclick="Auth.showLogin()" style="width:100%;">Ya tengo cuenta</button>
            </div>
        `;
    },

    async login() {
        const email = document.getElementById('login-email').value;
        const password = document.getElementById('login-password').value;

        try {
            const data = await API.post(`${CONFIG.USUARIOS_URL}/api/usuarios/login`, { email, password });
            this.usuario = data.usuario;
            localStorage.setItem('token', data.token);
            localStorage.setItem('usuario', JSON.stringify(data.usuario));
            this.updateNav();
            Cartelera.mostrar();
        } catch (err) {
            document.getElementById('login-error').textContent = err.message;
        }
    },

    async registro() {
        const nombre = document.getElementById('reg-nombre').value;
        const email = document.getElementById('reg-email').value;
        const password = document.getElementById('reg-password').value;

        try {
            const data = await API.post(`${CONFIG.USUARIOS_URL}/api/usuarios/registro`, { nombre, email, password });
            this.usuario = data.usuario;
            localStorage.setItem('token', data.token);
            localStorage.setItem('usuario', JSON.stringify(data.usuario));
            this.updateNav();
            Cartelera.mostrar();
        } catch (err) {
            document.getElementById('registro-error').textContent = err.message;
        }
    },

    logout() {
        this.usuario = null;
        localStorage.removeItem('token');
        localStorage.removeItem('usuario');
        this.updateNav();
        Cartelera.mostrar();
    }
};
