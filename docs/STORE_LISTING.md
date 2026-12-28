# Textos de ficha para tiendas — Groove Spinner

## Español
**Nombre:** Groove Spinner  
**Resumen corto:** Disco de vinilo giratorio flotante con sobre interactivo, brazo animado, Ambient Light en tiempo real y temas visuales.

**Descripción:**
Convertí cualquier pestaña en un tocadiscos minimalista con **Groove Spinner**.

- **Vinilo flotante libre con sobre interactivo:** movelo a cualquier lugar de la pantalla (arrastre 2D o flechas; doble clic para volver al borde derecho), reproducí videos embebidos de YouTube recortados en círculo, controlá velocidad/pitch, usá la barra de progreso en anillo o guardá el disco dentro del sobre.
- **Modo Control Remoto para YouTube Music:** conectá una pestaña abierta de `music.youtube.com` para mostrar la carátula girando en el disco y controlar play/pausa, siguiente, anterior, progreso y volumen sin cortar la música al navegar.
- **Brazo animado y temporizador:** aguja proporcional al tamaño del disco (con opción para ocultarla) y temporizador para dormir (15/30/60 min o fin del tema) con desvanecimiento de volumen.
- **Ambient Light en tiempo real:** proyección del fotograma del video con 4 modos (Halo, Ambiente, Borde, Cine), dithering anti-banding, luces apagadas y mezcla `screen`/`normal` para fondos oscuros o claros.
- **Temas visuales:** alterná entre **Vinilo** y **Lain (Wired)**.
- **Funciona sin configurar nada:** reproducí con un clic el video de la pestaña actual de YouTube, pegá una URL/ID o armá playlists locales. Opcionalmente podés agregar tu propia API Key / OAuth de YouTube Data API v3.
- **Privacidad primero:** sin servidores propios, sin analítica ni telemetría.

*Extensión no oficial. No afiliada a YouTube ni a Google. YouTube es marca de Google LLC.*

---

## English
**Name:** Groove Spinner  
**Short summary:** Floating spinning vinyl record with an interactive sleeve, animated tonearm, real-time Ambient Light, and visual themes.

**Description:**
Turn any browser tab into a minimalist turntable with **Groove Spinner**.

- **Free-floating vinyl & interactive sleeve:** drag the player anywhere on screen (2D pointer drag or arrow keys; double-click to dock right), play embedded YouTube videos inside a spinning circular disc with speed/pitch control, ring progress bar, and a stowable disc animation.
- **YouTube Music Remote mode:** connect an open `music.youtube.com` tab to display album art spinning on the disc and control play/pause, next, previous, seek, and volume without interrupting audio while browsing.
- **Animated tonearm & sleep timer:** scalable tonearm (toggleable from the popup) and sleep timer (15/30/60 min or end of track) with smooth volume fade-out.
- **Real-time Ambient Light:** video-projected glow with 4 modes (Halo, Screen, Edge, Cinema), anti-banding dithering, lights-out veil, and `screen`/`normal` blend modes for dark or light pages.
- **Visual themes:** switch between **Vinyl** and **Lain (Wired)**.
- **Zero-config ready:** play the active YouTube tab in one click, paste any video URL/ID, or build local playlists. Optional YouTube Data API v3 / OAuth support is available for search and private playlists.
- **Privacy first:** no developer-owned servers, no analytics, no telemetry.

*Unofficial extension. Not affiliated with YouTube or Google. YouTube is a trademark of Google LLC.*

---

## Plan de publicación
1. **Empaquetar:** `python scripts/package.py` → genera `dist/groove-spinner-chrome-1.0.0.zip` y `dist/groove-spinner-firefox-1.0.0.zip`.
2. **Revisar antes de subir:**
   - Confirmar que `assets/icons/*` no contengan marcas de YouTube/Google.
   - Reemplazar `https://vinyl-player.app/` en `rules/dnr_youtube.json` por un dominio propio antes de publicar.
   - Completar capturas 1280×800 y pegar `docs/PERMISSIONS_JUSTIFICATION.md` y enlace público a `docs/PRIVACY.md`.
   - Ejecutar `docs/RELEASE_CHECKLIST.md`.
3. **Subir primero a Firefox AMO** (revisión rápida y feedback técnico) y luego a **Chrome Web Store**.
