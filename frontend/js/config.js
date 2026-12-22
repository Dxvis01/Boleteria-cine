const CONFIG = (function () {
  const host = window.location.hostname;
  const protocolo = window.location.protocol;

  // Las variables ENV_* se inyectan en runtime desde vercel.json o el HTML
  return {
    USUARIOS_URL: window.ENV_USUARIOS_URL || `${protocolo}//${host === 'localhost' ? 'localhost:3001' : host}`,
    PELICULAS_URL: window.ENV_PELICULAS_URL || `${protocolo}//${host === 'localhost' ? 'localhost:3002' : host}`,
    SALAS_URL: window.ENV_SALAS_URL || `${protocolo}//${host === 'localhost' ? 'localhost:3003' : host}`,
    RESERVAS_URL: window.ENV_RESERVAS_URL || `${protocolo}//${host === 'localhost' ? 'localhost:3004' : host}`
  };
})();
