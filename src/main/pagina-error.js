// Página que se muestra cuando una web no carga.
const escapar = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function mensaje(codigo, desc, vpnFunciona) {
  const c = Number(codigo);
  // Con la VPN funcionando, un fallo del proxy significa que el SITIO no responde
  if (vpnFunciona && ([-130, -120, -121, -122].includes(c) || /PROXY|SOCKS|TUNNEL/.test(desc)))
    return ["No se puede llegar al sitio", "La VPN funciona, pero este sitio no existe o no responde a través de ella. Comprueba la dirección.", "🔍"];
  if (codigo === "crash") return ["La página se ha bloqueado", "Algo falló al mostrar esta página. Prueba a recargarla.", "💥"];
  if (c === -106) return ["Sin conexión a Internet", "Comprueba tu Wi‑Fi o el cable de red.", "📡"];
  if (c === -105 || c === -137) return ["No se encuentra el sitio", "Comprueba que la dirección está bien escrita.", "🔍"];
  if ([-130, -131, -127, -128, -129, -336, -337, -338].includes(c) || /PROXY|SOCKS|TUNNEL/.test(desc))
    return ["La VPN no conecta", "El servidor VPN elegido no responde. Comprueba que está en marcha o desactiva la VPN en la barra lateral.", "🛡️"];
  if (c === -20) return ["Bloqueado por el escudo", "El bloqueador de anuncios ha detenido esta página. Si la necesitas, desactiva el escudo un momento.", "🛡️"];
  if (c <= -200 && c > -300) return ["Conexión no segura", "El certificado de este sitio no es válido. Alguien podría estar interceptando la conexión.", "⚠️"];
  if ([-102, -118, -109, -100, -101, -7].includes(c)) return ["No se puede conectar", "El sitio no responde o ha rechazado la conexión. Prueba de nuevo en un momento.", "🔌"];
  return ["No se puede abrir esta página", "Ha ocurrido un error al cargarla.", "😕"];
}

function paginaError({ codigo, desc, url }, colores, vpnFunciona = false) {
  const [titulo, texto, emoji] = mensaje(codigo, desc || "", vpnFunciona);
  const seguro = /^https?:\/\//i.test(url || "") ? url : "";
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${escapar(titulo)}</title>
<style>
  html,body{margin:0;height:100%}
  body{display:grid;place-items:center;background:${colores.pagina || colores.fondo};color:${colores.texto};
    font-family:"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif}
  .caja{max-width:520px;padding:40px;text-align:center}
  .emoji{font-size:64px}
  h1{font-weight:600;font-size:26px;margin:18px 0 10px}
  p{opacity:.7;line-height:1.6;margin:0}
  code{display:inline-block;margin-top:18px;padding:4px 10px;border-radius:8px;background:#8882;font-size:12px;opacity:.6;word-break:break-all}
  a{display:inline-block;margin-top:26px;padding:11px 26px;border-radius:22px;background:${colores.acento};color:#fff;
    text-decoration:none;font-weight:600}
  a:hover{filter:brightness(1.1)}
</style></head><body><div class="caja">
  <div class="emoji">${emoji}</div>
  <h1>${escapar(titulo)}</h1>
  <p>${escapar(texto)}</p>
  <code>${escapar(seguro || "")} · ${escapar(desc || codigo)}</code><br>
  ${seguro ? `<a href="${escapar(seguro)}">Reintentar</a>` : ""}
</div></body></html>`;
}

module.exports = { paginaError };
