// VPN: hace pasar todo el tráfico del navegador por un proxy (WARP, Tor o tu proveedor).
const { app, session } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const datos = require("./datos");

let actual = null; // { nombre, proxy, usuario?, clave?, tor? } o null = conexión directa
const sesiones = new Set();
let alCambiarPolitica = () => {};

function registrarSesion(ses) {
  sesiones.add(ses);
}

// WebRTC puede revelar la IP real aunque haya proxy: con VPN se fuerza a pasar por él
const politicaWebRTC = () => (actual ? "disable_non_proxied_udp" : "default");

// ---- Tor integrado ----
const TOR_DIR = app.isPackaged
  ? path.join(process.resourcesPath, "tor")
  : path.join(__dirname, "..", "..", "tor");
let procesoTor = null;
let torListo = null;

function arrancarTor(avisar) {
  if (torListo) return torListo;
  const exe = path.join(TOR_DIR, "tor", "tor.exe");
  torListo = new Promise((resolver, rechazar) => {
    if (!fs.existsSync(exe)) return rechazar(new Error("No se encuentra Tor"));
    procesoTor = spawn(exe, [
      "--SocksPort", "127.0.0.1:9050",
      "--DataDirectory", datos.ruta("tor-datos"),
      "--Log", "notice stdout",
      // Tor cambia de salida (de IP) cada 10 minutos. YouTube firma sus vídeos para una IP:
      // si al cambiar de calidad (p. ej. al agrandar la imagen en imagen) la descarga sale por
      // otra IP, el vídeo da error. Con 30 minutos casi no pasa.
      "--MaxCircuitDirtiness", "1800",
      "__OwningControllerProcess", String(process.pid), // se cierra si el navegador muere
    ], { windowsHide: true });

    const limite = setTimeout(() => rechazar(new Error("Tor tarda demasiado en conectar")), 120000);
    procesoTor.stdout.on("data", (buf) => {
      const m = /Bootstrapped (\d+)%/.exec(buf.toString());
      if (m) {
        avisar(+m[1]);
        if (m[1] === "100") { clearTimeout(limite); resolver(); }
      }
    });
    procesoTor.on("error", (err) => { clearTimeout(limite); rechazar(err); });
    procesoTor.on("exit", (codigo) => {
      clearTimeout(limite);
      procesoTor = null;
      torListo = null;
      rechazar(new Error(`Tor se cerró (código ${codigo})`));
    });
  });
  torListo.catch(() => detenerTor());
  return torListo;
}

function detenerTor() {
  if (procesoTor) procesoTor.kill();
  procesoTor = null;
  torListo = null;
}

// ---- Conexión ----
// comprobar=false: no espera a saber la IP (se mira después, en segundo plano)
async function conectar(servidor, avisar = () => {}, { comprobar = true } = {}) {
  actual = servidor || null;
  let errorTor = null;
  if (actual?.tor) {
    try { await arrancarTor(avisar); } catch (err) { errorTor = err; }
  } else {
    detenerTor();
  }
  for (const ses of sesiones) {
    await ses.setProxy(actual ? { proxyRules: actual.proxy, proxyBypassRules: "<local>" } : { mode: "direct" });
    await ses.closeAllConnections(); // que nada siga saliendo por la ruta anterior
  }
  alCambiarPolitica();
  if (!errorTor && !comprobar) { funcionando = !!actual; return { ok: true, pendiente: true }; }
  const r = errorTor ? { ok: false, error: errorTor.message } : await comprobarIp();
  funcionando = !!(actual && r.ok);
  return r;
}
let funcionando = false; // ¿la VPN está activa y responde?

// Algunos servicios bloquean las IP de Tor o de VPNs: se prueban varios
const SERVICIOS_IP = [
  ["https://ipinfo.io/json", (d) => ({ ip: d.ip, pais: d.country, ciudad: d.city })],
  ["https://ipwho.is/", (d) => ({ ip: d.ip, pais: d.country_code, ciudad: d.city })],
  ["https://api.ipify.org?format=json", (d) => ({ ip: d.ip })],
];

async function comprobarIp() {
  const r = await comprobarIpReal();
  if (actual) funcionando = r.ok;
  return r;
}
async function comprobarIpReal() {
  let hayRespuesta = false;
  let ultimoError = "";
  for (const [url, leer] of SERVICIOS_IP) {
    try {
      const r = await Promise.race([
        session.defaultSession.fetch(url, { cache: "no-store" }),
        new Promise((_, no) => setTimeout(() => no(new Error("tiempo agotado")), 15000)),
      ]);
      hayRespuesta = true;
      const d = leer(await r.json());
      if (d.ip) return { ok: true, ...d };
    } catch (err) {
      ultimoError = err.message;
      if (/ERR_PROXY|ERR_SOCKS|ERR_TUNNEL/.test(err.message)) break; // el proxy no responde
    }
  }
  return hayRespuesta ? { ok: true, ip: "desconocida" } : { ok: false, error: ultimoError };
}

// Proxies con usuario y contraseña
app.on("login", (event, _wc, _detalles, authInfo, callback) => {
  if (authInfo.isProxy && actual?.usuario) {
    event.preventDefault();
    callback(actual.usuario, actual.clave || "");
  }
});
app.on("will-quit", detenerTor);

module.exports = {
  registrarSesion, conectar, comprobarIp, politicaWebRTC,
  onCambioPolitica: (fn) => (alCambiarPolitica = fn),
  actual: () => actual,
  funcionando: () => funcionando,
};
