// Se ejecuta (aislado de la web) en cada marco de cada página.
// · Volumen por pestaña: la web sigue viendo "su" volumen, pero suena multiplicado por el tuyo.
// · Botones del mini reproductor de la barra: pausa/reproducir, siguiente y anterior.
const { ipcRenderer, contextBridge } = require("electron");

(() => {
  const clave = "__mn_" + Math.random().toString(36).slice(2);
  let volumen = 1;
  try { volumen = ipcRenderer.sendSync("mn-medios:volumen"); } catch { /* sin pestaña: 100 % */ }
  const enPagina = (func, ...args) => { try { return contextBridge.executeInMainWorld({ func, args }); } catch { return undefined; } };

  // Esto corre en el mundo de la página, antes que sus scripts (por eso la función se pasa como texto)
  enPagina(function instalar(clave, f0) {
    let factor = typeof f0 === "number" ? f0 : 1;
    const proto = HTMLMediaElement.prototype;
    const dVol = Object.getOwnPropertyDescriptor(proto, "volume");
    const deLaWeb = new WeakMap(); // volumen que la web cree que tiene cada vídeo/audio
    const vistos = new Set();      // WeakRef de los que han sonado
    let ultimo = null;             // WeakRef del último que empezó a sonar

    const aplicar = (el) => { try { dVol.set.call(el, Math.min(1, Math.max(0, deLaWeb.get(el) * factor))); } catch { /* nada */ } };
    const conocer = (el) => {
      if (deLaWeb.has(el)) return;
      deLaWeb.set(el, dVol.get.call(el));
      vistos.add(new WeakRef(el));
      if (factor !== 1) aplicar(el);
    };
    Object.defineProperty(proto, "volume", {
      configurable: true,
      enumerable: dVol.enumerable,
      get() { return deLaWeb.has(this) ? deLaWeb.get(this) : dVol.get.call(this); },
      set(v) {
        const n = Number(v);
        if (!(n >= 0 && n <= 1)) return dVol.set.call(this, v); // el mismo error que daría el original
        if (!deLaWeb.has(this)) vistos.add(new WeakRef(this));
        deLaWeb.set(this, n);
        aplicar(this);
      },
    });
    const play = proto.play;
    proto.play = function () { conocer(this); ultimo = new WeakRef(this); return play.apply(this, arguments); };
    addEventListener("play", (e) => {
      if (e.target instanceof HTMLMediaElement) { conocer(e.target); ultimo = new WeakRef(e.target); }
    }, true);

    // Botones del reproductor de la web (YouTube, Spotify… los registran aquí)
    const manejadores = {};
    const ms = navigator.mediaSession;
    if (ms && typeof ms.setActionHandler === "function") {
      const original = ms.setActionHandler;
      ms.setActionHandler = function (accion, fn) { manejadores[accion] = fn; return original.call(this, accion, fn); };
    }

    const todos = () => {
      const l = [];
      for (const r of vistos) { const el = r.deref(); if (el) l.push(el); else vistos.delete(r); }
      for (const el of document.querySelectorAll("video, audio")) if (!l.includes(el)) l.push(el);
      return l;
    };
    const accion = (a) => {
      const lista = todos();
      if (a === "pause") {
        const sonando = lista.filter((el) => !el.paused);
        if (sonando.length) sonando.forEach((el) => el.pause());
        else manejadores.pause?.({ action: "pause" });
      } else if (a === "play") {
        const el = ultimo?.deref();
        if (el?.paused) el.play().catch(() => {});
        else if (!el) manejadores.play?.({ action: "play" });
      } else if (a === "nexttrack" || a === "previoustrack") {
        if (manejadores[a]) return manejadores[a]({ action: a });
        const b = document.querySelector(a === "nexttrack" ? ".ytp-next-button" : ".ytp-prev-button");
        if (b && b.getClientRects().length) return b.click();
        const el = ultimo?.deref();
        if (a === "previoustrack" && el) el.currentTime = 0;
      }
    };
    const volumen = (f) => {
      factor = f;
      for (const el of todos()) { conocer(el); aplicar(el); }
    };
    Object.defineProperty(window, clave, { value: Object.freeze({ volumen, accion }) });
  }, clave, volumen);

  ipcRenderer.on("mn-medios:volumen", (_e, f) => enPagina((c, f) => { window[c]?.volumen(f); }, clave, f));
  ipcRenderer.on("mn-medios:accion", (_e, a) => enPagina((c, a) => { window[c]?.accion(a); }, clave, a));
})();
