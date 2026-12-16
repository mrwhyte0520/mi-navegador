// Página del modo lectura: solo el artículo, con letra cómoda y sin anuncios.
// No ejecuta ningún script (lo impide su política de seguridad).
const escapar = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function paginaLectura(articulo, url, tema, colores) {
  const oscuro = tema === "oscuro";
  const fondo = oscuro ? "#1c1b19" : "#faf8f3";
  const texto = oscuro ? "#e6e3dc" : "#2b2a27";
  const suave = oscuro ? "#a39e93" : "#77736a";
  let host = "";
  try { host = new URL(url).hostname.replace(/^www\./, ""); } catch { /* nada */ }
  const minutos = Math.max(1, Math.round((articulo.caracteres || 0) / 1100));
  const datos = [articulo.sitio || host, articulo.autor, `${minutos} min de lectura`].filter(Boolean).map(escapar).join(" · ");

  return `<!DOCTYPE html><html lang="${escapar(articulo.idioma || "es")}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src * data:; media-src *; style-src 'unsafe-inline'; font-src 'none'; form-action 'none'">
<meta name="referrer" content="no-referrer">
<title>${escapar(articulo.titulo || "Modo lectura")}</title>
<style>
  :root { color-scheme: ${oscuro ? "dark" : "light"}; }
  html { background: ${fondo}; }
  body {
    max-width: 680px; margin: 0 auto; padding: 56px 28px 120px;
    color: ${texto}; font: 20px/1.75 Charter, "Iowan Old Style", Georgia, "Times New Roman", serif;
    -webkit-font-smoothing: antialiased;
  }
  .origen { font: 600 13px/1.4 "Segoe UI", system-ui, sans-serif; letter-spacing: .4px; text-transform: uppercase; color: ${colores.acento}; text-decoration: none; }
  h1.titulo { font: 700 38px/1.2 "Segoe UI Variable Display", "Segoe UI", system-ui, sans-serif; margin: 10px 0 14px; letter-spacing: -.5px; }
  .datos { font: 14px/1.4 "Segoe UI", system-ui, sans-serif; color: ${suave}; padding-bottom: 26px; margin-bottom: 30px; border-bottom: 1px solid ${suave}44; }
  h2, h3, h4 { font-family: "Segoe UI", system-ui, sans-serif; line-height: 1.3; margin: 1.8em 0 .6em; }
  p { margin: 0 0 1.15em; }
  a { color: ${colores.acento}; }
  img, video, figure, picture, svg { max-width: 100%; height: auto; border-radius: 6px; }
  figure { margin: 1.6em 0; }
  figcaption { font: 14px/1.5 "Segoe UI", system-ui, sans-serif; color: ${suave}; margin-top: 8px; }
  blockquote { margin: 1.4em 0; padding: 2px 0 2px 22px; border-left: 3px solid ${colores.acento}; color: ${suave}; font-style: italic; }
  pre, code { font: 15px/1.55 Consolas, "Cascadia Mono", monospace; background: ${suave}1f; border-radius: 6px; }
  code { padding: 2px 5px; }
  pre { padding: 14px 16px; overflow-x: auto; }
  pre code { padding: 0; background: none; }
  table { border-collapse: collapse; width: 100%; font-size: 16px; }
  td, th { border: 1px solid ${suave}44; padding: 6px 10px; }
  hr { border: none; border-top: 1px solid ${suave}44; margin: 2em 0; }
  ::selection { background: ${colores.acento}55; }
</style></head><body>
  <a class="origen" href="${escapar(url)}">${escapar(host)}</a>
  <h1 class="titulo">${escapar(articulo.titulo || "")}</h1>
  <div class="datos">${datos}</div>
  <article>${articulo.contenido}</article>
</body></html>`;
}

module.exports = { paginaLectura };
