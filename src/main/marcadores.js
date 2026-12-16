// Favoritos (marcadores), guardados en marcadores.json.
const datos = require("./datos");

let lista = null;
let notificar = () => {};

function iniciar(iniciales) {
  lista = datos.leerJSON("marcadores.json", null) || iniciales.map((m) => ({ ...m }));
}
function guardar() {
  datos.guardarJSON("marcadores.json", () => lista, 300);
  notificar();
}

const todos = () => lista;
const es = (url) => lista.some((m) => m.url === url);

function alternar(url, titulo) {
  if (es(url)) lista = lista.filter((m) => m.url !== url);
  else lista.push({ titulo: titulo || url, url });
  guardar();
}
function quitar(url) {
  lista = lista.filter((m) => m.url !== url);
  guardar();
}
// Importa los de la versión anterior (guardados en la interfaz)
function importar(antiguos) {
  if (!Array.isArray(antiguos)) return;
  for (const m of antiguos) if (m?.url && !es(m.url)) lista.push({ titulo: String(m.titulo || m.url), url: String(m.url) });
  guardar();
}

module.exports = { iniciar, todos, es, alternar, quitar, importar, onCambio: (fn) => (notificar = fn) };
