// =====================================================
//  PERSONALIZA TU NAVEGADOR AQUÍ
//
//  · En desarrollo: edita este archivo y reinicia (npm start).
//  · Instalado: Ajustes → "Editar configuración" crea una copia editable
//    en %APPDATA%\mi-navegador\config.js (sobrevive a las actualizaciones).
//    Solo hace falta poner lo que quieras cambiar.
// =====================================================
module.exports = {
  nombre: "Mi Navegador",

  // Página al abrir pestañas nuevas y al pulsar ⌂
  // "nueva" = página propia con reloj, buscador y favoritos (o pon una dirección)
  paginaInicio: "nueva",

  // Buscador ( %s = lo que escribas )
  buscador: "https://duckduckgo.com/?q=%s",
  // buscador: "https://www.google.com/search?q=%s",
  // buscador: "https://www.bing.com/search?q=%s",

  // Favoritos que aparecen la primera vez (luego se gestionan con la estrella ☆)
  marcadoresIniciales: [
    { titulo: "YouTube", url: "https://www.youtube.com" },
    { titulo: "Wikipedia", url: "https://es.wikipedia.org" },
    { titulo: "GitHub", url: "https://github.com" },
  ],

  // Valores por defecto (se pueden cambiar en Ajustes)
  restaurarPestanas: true,   // reabrir las pestañas de la última vez
  dormirPestanasMinutos: 15, // descargar pestañas sin usar para ahorrar memoria (0 = nunca)

  // VPN: servidores proxy por los que puede pasar todo el tráfico.
  //   "socks5://servidor:puerto"  (sin usuario/clave: Chromium no lo admite en SOCKS5)
  //   "http://servidor:puerto" o "https://servidor:puerto"  (admiten usuario y clave)
  vpn: [
    // Cloudflare WARP (gratis). Necesita:  warp-cli mode proxy
    { nombre: "Cloudflare WARP", proxy: "socks5://127.0.0.1:40000" },
    // Tor: incluido; el navegador lo arranca solo al elegirlo
    { nombre: "Tor", proxy: "socks5://127.0.0.1:9050", tor: true },
    // Tu proveedor de VPN:
    // { nombre: "Mi VPN · España", proxy: "https://es1.proveedor.com:89", usuario: "tu_usuario", clave: "tu_clave" },
  ],

  // Tema: "claro", "oscuro" o "sistema" (el de Windows). También se cambia en Ajustes.
  tema: "claro",

  // Colores propios (opcional): lo que pongas aquí sustituye al del tema.
  //   fondo: barra superior · superficie: pestaña activa, dirección, paneles
  //   texto · acento: color principal
  colores: {
    // acento: "#e8590c",
  },
};
