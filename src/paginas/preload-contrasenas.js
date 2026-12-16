// Se ejecuta (aislado de la web) en cada página normal: detecta inicios de sesión
// para proponer guardar la contraseña y rellena cuando haces clic en el campo.
const { ipcRenderer } = require("electron");

(() => {
  if (!/^https?:$/.test(location.protocol)) return;

  const TEXTO = ["text", "email", "tel"];
  const esClave = (el) => el instanceof HTMLInputElement && el.type === "password" && !el.disabled;
  const esUsuario = (el) => el instanceof HTMLInputElement && !el.disabled && TEXTO.includes(el.type) &&
    (el.type === "email" || /user|email|e-mail|login|correo|usuario|account|identifier|cuenta/i.test(`${el.name} ${el.id} ${el.autocomplete}`));
  const visible = (el) => el.isConnected && el.getClientRects().length > 0;
  const ambito = (el) => el.form || el.closest?.("form") || document;
  const clavesCon = (sc, conValor) => [...sc.querySelectorAll('input[type="password"]')].filter((x) => visible(x) && (!conValor || x.value));

  // El usuario es el último campo de texto con valor antes de la contraseña
  function usuarioDe(pw) {
    const campos = [...ambito(pw).querySelectorAll("input")];
    for (let i = campos.indexOf(pw) - 1; i >= 0; i--) {
      const x = campos[i];
      if (TEXTO.includes(x.type) && x.value.trim() && visible(x)) return x.value.trim();
    }
    return "";
  }

  // ---- Proponer guardar ----
  let ultimoEnvio = 0;
  function capturar(desde) {
    const claves = clavesCon(ambito(desde), true);
    if (!claves.length || Date.now() - ultimoEnvio < 500) return;
    ultimoEnvio = Date.now();
    const pw = claves[claves.length - 1]; // al cambiar la contraseña, la nueva va al final
    ipcRenderer.send("mn-pw:enviado", { usuario: usuarioDe(claves[0]), contrasena: pw.value });
    // Si el campo desaparece (webs que no cambian de página), el inicio de sesión funcionó
    setTimeout(() => { if (!visible(pw)) ipcRenderer.send("mn-pw:exito"); }, 1500);
  }
  addEventListener("submit", (e) => capturar(e.target), true);
  addEventListener("keydown", (e) => {
    if (e.key === "Enter" && e.target instanceof HTMLInputElement && clavesCon(ambito(e.target), true).length) capturar(e.target);
  }, true);
  addEventListener("click", (e) => {
    const b = e.target.closest?.('button, input[type="submit"], input[type="button"], [role="button"]');
    if (b && clavesCon(ambito(b), true).length) capturar(b);
  }, true);
  // Inicios de sesión en dos pasos (primero el correo, luego la contraseña)
  addEventListener("change", (e) => {
    if (esUsuario(e.target) && e.target.value.trim()) ipcRenderer.send("mn-pw:usuario", e.target.value.trim());
  }, true);

  // ---- Rellenar (solo al hacer clic en el campo) ----
  const ponerValor = (el, v) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  };
  function rellenar(el, c) {
    const sc = ambito(el);
    const pw = esClave(el) ? el : clavesCon(sc, false)[0];
    let us = esUsuario(el) || (!esClave(el) && el instanceof HTMLInputElement) ? el : null;
    if (!us && pw) {
      const campos = [...sc.querySelectorAll("input")];
      us = campos.slice(0, campos.indexOf(pw)).reverse().find((x) => TEXTO.includes(x.type) && visible(x)) || null;
    }
    if (us && c.usuario) ponerValor(us, c.usuario);
    if (pw) ponerValor(pw, c.contrasena);
    el.focus();
  }
  const ofrecidos = new WeakSet();
  let pidiendo = false;
  async function ofrecer(el) {
    if (pidiendo || !(esClave(el) || esUsuario(el))) return;
    pidiendo = true;
    try {
      const r = el.getBoundingClientRect();
      const c = await ipcRenderer.invoke("mn-pw:pedir", { x: r.left, y: r.bottom });
      if (c) rellenar(el, c);
    } finally { pidiendo = false; }
  }
  addEventListener("mousedown", (e) => {
    const el = e.target;
    if (e.button !== 0 || ofrecidos.has(el)) return;
    if (esClave(el) || esUsuario(el)) { ofrecidos.add(el); setTimeout(() => ofrecer(el), 0); }
  }, true);
  // Con el teclado: flecha abajo en el campo
  addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" && !e.altKey && (esClave(e.target) || esUsuario(e.target)) && !e.target.value) ofrecer(e.target);
  }, true);
})();
