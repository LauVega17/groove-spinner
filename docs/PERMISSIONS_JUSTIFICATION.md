# Justificación de permisos (Chrome Web Store / Firefox AMO)

Texto listo para pegar en los formularios de revisión de las tiendas.

## Propósito único
Reproductor de vinilo flotante con sobre interactivo, Ambient Light en tiempo real y playlists locales que reproduce videos embebidos de YouTube en cualquier página web.

## `permissions`
- **`storage`:** Guarda localmente las preferencias del usuario, la configuración del Ambient Light, la cola de reproducción, el temporizador para dormir, las playlists locales y (opcionalmente) las credenciales de YouTube Data API v3. No se envían datos a servidores propios.
- **`tabs`:** Permite coordinar una única pestaña dueña del audio a la vez (evitar que suenen dos pestañas simultáneamente), detectar si la pestaña activa es un video de YouTube para ofrecer el botón "Reproducir video de esta pestaña", y gestionar el cierre de la pestaña dueña.
- **`windows`:** Necesario para crear, enfocar y detectar el cierre de la ventana del **Modo Continuo** (pop-out) cuando el usuario la abre explícitamente.
- **`identity`:** Utilizado únicamente si el usuario elige conectar su cuenta de Google vía OAuth (`youtube.readonly`) para listar sus playlists privadas desde la YouTube Data API v3. El token se mantiene sólo en memoria.
- **`declarativeNetRequest`:** Dos reglas acotadas exclusivamente a los iframes embebidos propios de la extensión (marcador `&vyp=1`) para establecer el encabezado `Referer` requerido por el reproductor embebido de YouTube sin afectar otros videos embebidos de la web.

## `host_permissions`
- **`https://www.googleapis.com/*`:** Consultas opcionales a la YouTube Data API v3 (búsqueda paginada, playlists y verificación de `embeddable`/`madeForKids`) cuando el usuario configura su API Key u OAuth.
- **`*://*.youtube.com/*` y `*://*.youtube-nocookie.com/*`:** Inyección del bridge (`yt_frame_bridge.js`) dentro del reproductor embebido para controlar play/pausa/volumen/seek y muestrear frames reducidos en memoria para el Ambient Light; inyección opcional de `yt_music_remote.js` en `music.youtube.com` para el Modo Control Remoto (sólo lee `Media Session` / controles locales cuando el usuario lo conecta); además de consultar el endpoint público `oEmbed`.
- **`*://*.ytimg.com/*`:** Carga de miniaturas de videos.

## `content_scripts` en `<all_urls>`
El overlay visual del vinilo (disco flotante, sobre desplegable y Ambient Light) se muestra en las páginas que el usuario visite para poder controlar la reproducción mientras navega. Se excluye `accounts.google.com` y el usuario puede excluir cualquier sitio desde el popup.

## Firefox (`data_collection_permissions`)
Declarado como `"required": ["none"]` en `manifest.firefox.json`: la extensión no recopila ni transmite datos del usuario a servidores propios.
