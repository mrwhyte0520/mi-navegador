// Dibuja la lista de sugerencias que envía el proceso principal.
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const svg = (d) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONOS = {
  buscar: svg('<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'),
  url: svg('<circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/>'),
  pestana: svg('<rect width="18" height="14" x="3" y="5" rx="2"/><path d="M3 9h8V5"/>'),
  favorito: svg('<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01z"/>'),
};

const tarjeta = document.getElementById("tarjeta");
sug.alRecibir(({ lista, sel, colores, tema }) => {
  const raiz = document.documentElement.style;
  for (const [k, v] of Object.entries(colores || {})) raiz.setProperty("--" + k, v);
  raiz.colorScheme = tema === "oscuro" ? "dark" : "light";
  tarjeta.innerHTML = lista.map((s, i) => `
    <div class="fila ${s.tipo} ${i === sel ? "sel" : ""}" data-i="${i}">
      ${ICONOS[s.tipo] || ICONOS.buscar}
      <span class="texto">${esc(s.texto)}</span>
      <span class="detalle">${esc(s.detalle)}</span>
    </div>`).join("");
});
// mousedown (no click): llega antes de que la barra pierda el foco
tarjeta.addEventListener("mousedown", (e) => {
  const f = e.target.closest(".fila");
  if (f) { e.preventDefault(); sug.elegir(f.dataset.i); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape") sug.quitar(); });
