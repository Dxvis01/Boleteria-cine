const CONFIG = (function () {
  const host = window.location.hostname;
  const esLocal = host === 'localhost' || host === '127.0.0.1';

  return {
    USUARIOS_URL: window.ENV_USUARIOS_URL || (esLocal ? 'http://localhost:3001' : 'https://usuarios-boleteria.onrender.com'),
    PELICULAS_URL: window.ENV_PELICULAS_URL || (esLocal ? 'http://localhost:3002' : 'https://api-boleteria.onrender.com'),
    SALAS_URL: window.ENV_SALAS_URL || (esLocal ? 'http://localhost:3003' : 'https://salas-boleteria.onrender.com'),
    RESERVAS_URL: window.ENV_RESERVAS_URL || (esLocal ? 'http://localhost:3004' : 'https://boleteria-cine.onrender.com')
  };
})();

