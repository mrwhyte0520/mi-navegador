<p align="center"><img src="build/icon.png" width="160" alt="Logo de Mi Navegador"></p>

# Mi Navegador

Navegador personal para Windows hecho con [Electron](https://www.electronjs.org/) (Chromium).

## Qué trae

- **Interfaz minimalista**: una sola barra (pestañas + dirección), tema claro/oscuro y barra estilo *pintura* o con tu propia imagen de fondo.
- **Bloqueador de anuncios y rastreadores** (EasyList + EasyPrivacy), desactivable por sitio.
- **VPN integrada**: Tor (incluido) o Cloudflare WARP / cualquier proxy SOCKS/HTTP.
- **Pestañas privadas**, pestañas **fijadas**, **pantalla dividida**, pestañas que se **duermen** para ahorrar memoria.
- **Modo lectura** (Readability), **traductor** (Google Traductor), **imagen en imagen**, **captura de pantalla**.
- Sugerencias en la barra de direcciones, descargas, permisos por sitio, restaurar sesión.
- **Actualizaciones automáticas** desde las Releases de este repositorio.

## Instalar

Descarga el instalador de la última [Release](../../releases/latest) y ábrelo.

## Desarrollo

```bash
npm install
npm start          # abrir en modo desarrollo
npm run dist       # crear el instalador en dist/
npm run publicar   # crear y publicar una Release (necesita GH_TOKEN)
```

Para incluir Tor, descarga el **Tor Expert Bundle** para Windows desde
<https://www.torproject.org/download/tor/> y descomprímelo en la carpeta `tor/`
(debe quedar `tor/tor/tor.exe`).

La configuración (buscador, página de inicio, servidores VPN, colores) está en `config.js`;
también se puede editar desde *Ajustes → Editar configuración*.
