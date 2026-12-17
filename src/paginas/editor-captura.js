// Editor de capturas: elegir zona y marcar con flechas, recuadros, lápiz y texto.
// Todas las coordenadas van en píxeles de la imagen (no de la pantalla).
(async () => {
  const d = await window.editor.datos();
  if (!d) return window.editor.terminar(null);
  const img = new Image();
  img.src = d.imagen;
  await img.decode();

  const E = d.escala || 1; // píxeles de imagen por píxel de pantalla
  const lienzo = document.getElementById("lienzo");
  lienzo.width = img.naturalWidth;
  lienzo.height = img.naturalHeight;
  const g = lienzo.getContext("2d");

  const COLORES = ["#ff3b30", "#ffcc00", "#34c759", "#0a84ff", "#ffffff", "#111111"];
  let herramienta = "recortar";
  let color = COLORES[0];
  let formas = [];
  let recorte = null; // { x, y, w, h }
  const historial = [];
  let actual = null; // lo que se está dibujando ahora mismo

  const guardarPaso = () => historial.push({ formas: formas.slice(), recorte });
  const norm = (r) => ({ x: Math.min(r.x, r.x + r.w), y: Math.min(r.y, r.y + r.h), w: Math.abs(r.w), h: Math.abs(r.h) });

  // ---- Dibujar ----
  function forma(c, f) {
    c.save();
    c.strokeStyle = c.fillStyle = f.color;
    c.lineCap = c.lineJoin = "round";
    c.shadowColor = "rgba(0,0,0,0.35)";
    c.shadowBlur = 4 * E;
    if (f.tipo === "flecha") {
      const ang = Math.atan2(f.y2 - f.y1, f.x2 - f.x1);
      const punta = 18 * E;
      c.lineWidth = 4 * E;
      c.beginPath();
      c.moveTo(f.x1, f.y1);
      c.lineTo(f.x2 - Math.cos(ang) * punta * 0.6, f.y2 - Math.sin(ang) * punta * 0.6);
      c.stroke();
      c.beginPath();
      c.moveTo(f.x2, f.y2);
      c.lineTo(f.x2 - punta * Math.cos(ang - 0.45), f.y2 - punta * Math.sin(ang - 0.45));
      c.lineTo(f.x2 - punta * Math.cos(ang + 0.45), f.y2 - punta * Math.sin(ang + 0.45));
      c.closePath();
      c.fill();
    } else if (f.tipo === "recuadro") {
      const r = norm(f);
      c.lineWidth = 3.5 * E;
      c.beginPath();
      c.roundRect(r.x, r.y, r.w, r.h, 6 * E);
      c.stroke();
    } else if (f.tipo === "lapiz") {
      c.lineWidth = 4 * E;
      c.beginPath();
      f.puntos.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
      c.stroke();
    } else if (f.tipo === "texto") {
      c.font = `600 ${22 * E}px "Segoe UI", sans-serif`;
      c.textBaseline = "top";
      c.shadowBlur = 0;
      c.lineWidth = 5 * E;
      c.strokeStyle = f.color === "#111111" ? "#ffffff" : "rgba(0,0,0,0.75)";
      f.texto.split("\n").forEach((l, i) => {
        c.strokeText(l, f.x, f.y + i * 28 * E);
        c.fillText(l, f.x, f.y + i * 28 * E);
      });
    }
    c.restore();
  }

  function pintar() {
    g.clearRect(0, 0, lienzo.width, lienzo.height);
    g.drawImage(img, 0, 0);
    for (const f of formas) forma(g, f);
    if (actual && actual.tipo !== "zona") forma(g, actual);
    const r = actual?.tipo === "zona" ? norm(actual) : recorte;
    if (r && r.w > 0 && r.h > 0) {
      // Fuera de la zona elegida, más oscuro
      g.save();
      g.fillStyle = "rgba(0,0,0,0.5)";
      g.beginPath();
      g.rect(0, 0, lienzo.width, lienzo.height);
      g.rect(r.x, r.y, r.w, r.h);
      g.fill("evenodd");
      g.strokeStyle = "#fff";
      g.lineWidth = 1.5 * E;
      g.setLineDash([6 * E, 4 * E]);
      g.strokeRect(r.x, r.y, r.w, r.h);
      g.restore();
      // Tamaño de la zona
      g.save();
      g.font = `600 ${12 * E}px "Segoe UI", sans-serif`;
      const t = `${Math.round(r.w / E)} × ${Math.round(r.h / E)}`;
      const ty = r.y > 24 * E ? r.y - 22 * E : r.y + r.h + 6 * E;
      g.fillStyle = "rgba(0,0,0,0.7)";
      g.fillRect(r.x, ty, g.measureText(t).width + 12 * E, 18 * E);
      g.fillStyle = "#fff";
      g.textBaseline = "middle";
      g.fillText(t, r.x + 6 * E, ty + 9 * E);
      g.restore();
    }
    document.getElementById("deshacer").disabled = !historial.length;
  }

  // ---- Barra ----
  const botones = [...document.querySelectorAll("[data-h]")];
  function elegirHerramienta(h) {
    terminarTexto();
    herramienta = h;
    botones.forEach((b) => b.classList.toggle("elegida", b.dataset.h === h));
    lienzo.style.cursor = h === "texto" ? "text" : "crosshair";
  }
  botones.forEach((b) => (b.onclick = () => elegirHerramienta(b.dataset.h)));
  const cajaColores = document.getElementById("colores");
  for (const c of COLORES) {
    const b = document.createElement("button");
    b.className = "color" + (c === color ? " elegida" : "");
    b.style.background = c;
    b.title = "Color";
    b.onclick = () => {
      color = c;
      cajaColores.querySelectorAll(".color").forEach((x) => x.classList.toggle("elegida", x === b));
      if (herramienta === "recortar") elegirHerramienta("flecha");
    };
    cajaColores.appendChild(b);
  }
  cajaColores.style.display = "inline-flex";
  cajaColores.style.gap = "6px";

  function deshacer() {
    terminarTexto();
    const h = historial.pop();
    if (!h) return;
    formas = h.formas;
    recorte = h.recorte;
    pintar();
  }
  document.getElementById("deshacer").onclick = deshacer;

  // ---- Ratón ----
  const punto = (e) => {
    const r = lienzo.getBoundingClientRect();
    return [(e.clientX - r.left) * (lienzo.width / r.width), (e.clientY - r.top) * (lienzo.height / r.height)];
  };
  lienzo.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    if (herramienta === "texto") { empezarTexto(e); return; }
    terminarTexto();
    const [x, y] = punto(e);
    lienzo.setPointerCapture(e.pointerId);
    if (herramienta === "recortar") actual = { tipo: "zona", x, y, w: 0, h: 0 };
    else if (herramienta === "lapiz") actual = { tipo: "lapiz", color, puntos: [[x, y]] };
    else if (herramienta === "flecha") actual = { tipo: "flecha", color, x1: x, y1: y, x2: x, y2: y };
    else if (herramienta === "recuadro") actual = { tipo: "recuadro", color, x, y, w: 0, h: 0 };
    document.getElementById("pista").style.opacity = "0";
  });
  lienzo.addEventListener("pointermove", (e) => {
    if (!actual) return;
    const [x, y] = punto(e);
    if (actual.tipo === "lapiz") actual.puntos.push([x, y]);
    else if (actual.tipo === "flecha") { actual.x2 = x; actual.y2 = y; }
    else { actual.w = x - actual.x; actual.h = y - actual.y; }
    pintar();
  });
  lienzo.addEventListener("pointerup", () => {
    if (!actual) return;
    const a = actual;
    actual = null;
    const pequeno = 4 * E;
    if (a.tipo === "zona") {
      const r = norm(a);
      guardarPaso();
      recorte = r.w > pequeno && r.h > pequeno ? r : null;
      if (recorte) elegirHerramienta("flecha"); // ya está la zona: a marcar
    } else if (a.tipo === "flecha" ? Math.hypot(a.x2 - a.x1, a.y2 - a.y1) > pequeno
      : a.tipo === "recuadro" ? Math.abs(a.w) > pequeno && Math.abs(a.h) > pequeno
      : a.puntos.length > 1) {
      guardarPaso();
      formas.push(a);
    }
    pintar();
  });

  // ---- Texto ----
  let caja = null;
  function empezarTexto(e) {
    terminarTexto();
    const [x, y] = punto(e);
    caja = document.createElement("div");
    caja.id = "texto";
    caja.contentEditable = "plaintext-only";
    caja.style.left = e.clientX + "px";
    caja.style.top = e.clientY + "px";
    caja.style.color = color;
    caja.style.fontSize = "22px";
    caja.dataset.x = x;
    caja.dataset.y = y;
    document.body.appendChild(caja);
    setTimeout(() => caja?.focus(), 0);
    caja.addEventListener("keydown", (k) => {
      k.stopPropagation();
      if (k.key === "Escape") { caja.textContent = ""; terminarTexto(); }
      if (k.key === "Enter" && !k.shiftKey) { k.preventDefault(); terminarTexto(); }
    });
  }
  function terminarTexto() {
    if (!caja) return;
    const t = caja.textContent.trim();
    const x = Number(caja.dataset.x), y = Number(caja.dataset.y);
    const c = caja.style.color;
    caja.remove();
    caja = null;
    if (t) {
      guardarPaso();
      formas.push({ tipo: "texto", color: COLORES.find((k) => sameColor(k, c)) || color, texto: t.slice(0, 500), x, y });
      pintar();
    }
  }
  const sameColor = (hex, rgb) => {
    const n = parseInt(hex.slice(1), 16);
    return rgb.replace(/\s/g, "") === `rgb(${n >> 16},${(n >> 8) & 255},${n & 255})`;
  };

  // ---- Terminar ----
  function exportar() {
    terminarTexto();
    const r = recorte || { x: 0, y: 0, w: lienzo.width, h: lienzo.height };
    const todo = document.createElement("canvas");
    todo.width = lienzo.width;
    todo.height = lienzo.height;
    const t = todo.getContext("2d");
    t.drawImage(img, 0, 0);
    for (const f of formas) forma(t, f);
    const fin = document.createElement("canvas");
    fin.width = Math.max(1, Math.round(r.w));
    fin.height = Math.max(1, Math.round(r.h));
    fin.getContext("2d").drawImage(todo, -Math.round(r.x), -Math.round(r.y));
    return fin.toDataURL("image/png");
  }
  const terminar = (que) => window.editor.terminar(que ? { que, png: exportar() } : null);
  document.getElementById("cancelar").onclick = () => terminar(null);
  document.getElementById("copiar").onclick = () => terminar("copiar");
  document.getElementById("guardar").onclick = () => terminar("guardar");

  document.addEventListener("keydown", (e) => {
    if (caja) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (e.key === "Escape") terminar(null);
    else if (e.key === "Enter") terminar("guardar");
    else if (ctrl && e.key.toLowerCase() === "z") deshacer();
    else if (ctrl && e.key.toLowerCase() === "c") terminar("copiar");
    else if (ctrl && e.key.toLowerCase() === "s") { e.preventDefault(); terminar("guardar"); }
    else if (!ctrl) {
      const h = { r: "recortar", f: "flecha", c: "recuadro", l: "lapiz", t: "texto" }[e.key.toLowerCase()];
      if (h) elegirHerramienta(h);
    }
  });

  elegirHerramienta("recortar");
  pintar();
})();
