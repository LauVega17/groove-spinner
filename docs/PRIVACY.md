# Política de Privacidad — Groove Spinner

*Última actualización: diciembre de 2026*

## Español

**Groove Spinner** no tiene servidores propios, no recopila datos personales, no usa analítica ni telemetría y no vende ni comparte información con terceros.

### 1. Datos que se guardan localmente en tu navegador
La extensión guarda únicamente en `storage.local` (dentro de tu navegador):
- Preferencias de interfaz (`settings`: tema, tamaño, posición, brazo visible, sitios excluidos, etc.).
- Configuración del Ambient Light (`ambientConfig`).
- Estado de reproducción y cola (`playerState`, `queueState`).
- Temporizador para dormir (`sleepTimer`).
- Playlists locales creadas por vos (`localPlaylists`).
- Credenciales opcionales de YouTube Data API v3 (`apiConfig`), únicamente si decidís ingresarlas.

No enviamos ninguno de estos datos a servidores propios.

### 2. Procesamiento de video para el Ambient Light
Para generar el efecto de luz ambiental, la extensión toma muestras muy reducidas del fotograma actual del video embebido (hasta **224×126 px**). Esas muestras:
- Se procesan **exclusivamente en memoria** dentro de tu navegador.
- **No se guardan** en disco ni en `storage`.
- **No se envían** a ningún servidor ni tercero.

### 3. Comunicación con terceros (Google / YouTube)
Al usar la extensión, tu navegador se comunica directamente con:
- **`youtube.com` / `youtube-nocookie.com`:** para cargar el reproductor embebido y obtener título/autor mediante el endpoint público `oEmbed`.
- **`music.youtube.com` (opcional — Modo Control Remoto):** únicamente cuando conectás explícitamente una pestaña abierta de YouTube Music, la extensión lee en tu navegador los metadatos públicos de reproducción (título, artista, carátula, tiempo y pausa) vía `Media Session` / barra del reproductor y envía los comandos de control que vos presiones. No lee cookies ni credenciales.
- **`ytimg.com` / `googleusercontent.com` / `ggpht.com`:** para mostrar miniaturas de video.
- **`googleapis.com` / `accounts.google.com` (opcional):** **sólo** si vos configurás una API Key de YouTube Data API v3 y/o conectás tu cuenta vía OAuth (`youtube.readonly` para leer tus playlists privadas). El token OAuth se mantiene sólo en memoria mientras dura la sesión del navegador.

El uso de servicios de Google/YouTube está sujeto a la [Política de Privacidad de Google](https://policies.google.com/privacy) y a los [Términos de Servicio de YouTube](https://www.youtube.com/t/terms).

### 4. Eliminación de datos
Podés borrar todos los datos locales en cualquier momento desinstalando la extensión o limpiando el almacenamiento de extensiones desde la configuración de tu navegador.

### 5. Aviso de no afiliación
Groove Spinner es una extensión no oficial. No está afiliada a YouTube ni a Google. YouTube es marca de Google LLC.

---

## English

**Groove Spinner** operates no backend servers, collects no personal data, uses no analytics or telemetry, and does not sell or share user data.

### 1. Data stored locally in your browser
The extension stores only the following inside `storage.local` (on your device):
- Interface preferences (`settings`: theme, size, position, tonearm visibility, excluded hosts, etc.).
- Ambient Light settings (`ambientConfig`).
- Playback state and queue (`playerState`, `queueState`).
- Sleep timer (`sleepTimer`).
- Local playlists you create (`localPlaylists`).
- Optional YouTube Data API v3 credentials (`apiConfig`), only if you choose to enter them.

None of this data is transmitted to developer-owned servers.

### 2. Video frame sampling for Ambient Light
To render the ambient lighting effect, the extension samples downscaled frames of the embedded video (up to **224×126 px**). These frames:
- Are processed **strictly in memory** inside your browser.
- Are **never saved** to disk or storage.
- Are **never sent** to any server or third party.

### 3. Third-party services (Google / YouTube)
When using Groove Spinner, your browser connects directly to:
- **`youtube.com` / `youtube-nocookie.com`:** to render the embedded player and fetch basic video metadata via the public `oEmbed` endpoint.
- **`music.youtube.com` (optional — Remote Control mode):** only when you explicitly connect an open YouTube Music tab, the extension reads playback metadata locally in your browser (title, artist, artwork, progress, paused state) via `Media Session` / player bar and forwards playback commands you trigger. No cookies or credentials are accessed.
- **`ytimg.com` / `googleusercontent.com` / `ggpht.com`:** to display video thumbnails.
- **`googleapis.com` / `accounts.google.com` (optional):** **only** if you enter a YouTube Data API v3 key and/or connect your account via OAuth (`youtube.readonly` to list your private playlists). The OAuth access token is kept in memory only.

Your use of Google/YouTube services is governed by the [Google Privacy Policy](https://policies.google.com/privacy) and the [YouTube Terms of Service](https://www.youtube.com/t/terms).

### 4. Data deletion
You can delete all local data at any time by uninstalling the extension or clearing extension storage in your browser settings.

### 5. Disclaimer
Groove Spinner is an unofficial extension and is not affiliated with YouTube or Google. YouTube is a trademark of Google LLC.
