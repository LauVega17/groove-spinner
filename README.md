# Vinyl YouTube Player

Extensión de navegador (Manifest V3, Chrome y Firefox) que muestra un disco de vinilo giratorio flotante con video real de YouTube embebido, Ambient Light en tiempo real, Modo Continuo (pop-out), temas visuales (`vinyl` / `lain`), brazo del tocadiscos, temporizador para dormir, buscador y playlists.

> **Aviso de estado (Portfolio build):** Esta rama conserva la versión de **uso personal y educativo** (sin API key ni OAuth, mediante consulta directa desde el service worker). **No es apta para publicarse en tiendas.** La versión **Store build** (Etapa 10, variante A con YouTube Data API v3 + OAuth) se desarrollará en una rama aparte (`store-build`).

> **Aviso de no afiliación:** Extensión no oficial. No afiliada a YouTube ni a Google. YouTube es marca de Google LLC.

## Funcionalidades incluidas
- **Disco de vinilo flotante** con video real de YouTube recortado en círculo, velocidad/pitch ajustable y barra de progreso en anillo.
- **Sobre desplegable** con controles, búsqueda, playlists, cola de reproducción (con soporte `+Cola` y contador en vivo) y opción de **guardar el disco** dentro del sobre.
- **Ambient Light en tiempo real** con proyección del frame real del video (o modo clásico por sectores en OKLab), 4 modos (`vinyl-halo`, `overlay-screen`, `frame-glow`, `cinema-veil`), dithering anti-banding, luces apagadas, mezcla `screen` / `normal` y hasta 60 fps.
- **Brazo del tocadiscos** escalable según tamaño del vinilo, con toggle **Mostrar brazo** en el popup.
- **Temporizador para dormir** (15 / 30 / 60 min / fin del tema) con fade de volumen, atajo `T`, insignia clickeable en el sobre y persistencia entre pestañas.
- **Modo Continuo (pop-out)** y sincronización multi-pestaña con un único escritor de estado (`service_worker.js`).
- **Temas visuales:** `vinyl` y `lain`.
- **Resiliencia:** caché corto en memoria, clasificación de errores con botón **Reintentar** y fallback a InnerTube en búsqueda.

## Instalación en modo desarrollador

### Chrome / Edge / Brave
1. Abrí `chrome://extensions`.
2. Activá **Modo de desarrollador**.
3. Hacé clic en **Cargar descomprimida** y seleccioná la carpeta raíz de este repositorio (`manifest.json`).

### Firefox
1. Abrí `about:debugging#/runtime/this-firefox`.
2. Hacé clic en **Cargar complemento temporal…**.
3. Seleccioná `manifest.firefox.json`.

## Tests y verificación
- Parsers de YouTube (Node 22+, sin librerías externas):
  ```bash
  node tests/parsers.test.mjs
  ```
- Checklist manual antes de cada release: ver [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md).

## Atajos de teclado
- `Espacio` / `K`: reproducir o pausar
- `M`: silenciar
- `N` / `P`: siguiente / anterior
- `←` / `→`: retroceder / avanzar 5 s (con `Shift`: 15 s)
- `↑` / `↓`: subir / bajar volumen
- `O`: mostrar / ocultar barra de opciones
- `T`: ciclar temporizador para dormir
- `Alt + Shift + A`: encender / apagar Ambient Light
- `?`: anunciar lista de atajos
- `Escape`: cerrar panel abierto

## Estructura
```text
src/
  background/   service_worker.js, yt_api.js, yt_parsers.js
  content/      overlay.js, overlay.css, ambient_engine.js, yt_frame_bridge.js
  popout/       player.html, player.js
  popup/        popup.html, popup.css, popup.js
  shared/       browser_polyfill.js, constants.js, storage.js
rules/          dnr_youtube.json
docs/           RELEASE_CHECKLIST.md
tests/          parsers.test.mjs, fixtures/
```
