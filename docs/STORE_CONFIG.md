# Configuración de Store Build (Etapa 10 — Variante A)

Esta rama (`store-build`) elimina por completo el scraping de HTML, las cookies de sesión (`credentials: 'include'`) y el uso de `INNERTUBE_API_KEY` / `/youtubei/`. Todo pasa por **YouTube Data API v3** (opcional) o por **URL/ID directa** de video/playlist.

## Qué cambió respecto a `main` (Portfolio build)
1. **`src/background/yt_api.js`:** reemplazado por cliente oficial de **YouTube Data API v3** (`search`, `videos` con verificación de `embeddable` y `madeForKids`, `playlists` y `playlistItems`).
2. **`rules/dnr_youtube.json`:** eliminada la regla 1 (`youtubei/`); las reglas de `Referer` ahora sólo aplican a iframes con marcador `&vyp=1` (no afectan embeds de YouTube en otras páginas).
3. **`manifest.json` / `manifest.firefox.json`:**
   - Agregado permiso `identity` y host `https://www.googleapis.com/*`.
   - Quitado `src/popout/*` de `web_accessible_resources`.
   - Firefox: agregado `data_collection_permissions: { "required": ["none"] }`.
4. **`src/content/overlay.css`:** `.vyp-vinyl-iframe` ahora garantiza un viewport mínimo de `356×200 px` (cumple el mínimo de `200×200 px` de YouTube).
5. **Popup:** sección colapsable **YouTube Data API v3** para guardar `apiKey` y `oauthClientId` localmente, botones Conectar/Desconectar OAuth, aviso de no afiliación y enlace a la política de privacidad de Google.

## Cómo configurar Google Cloud (opcional para el usuario)
1. Creá un proyecto en [Google Cloud Console](https://console.cloud.google.com/).
2. Habilitá **YouTube Data API v3**.
3. Para búsqueda y playlists públicas: creá una **API Key** (restringila a YouTube Data API v3).
4. Para playlists privadas del usuario: creá un **OAuth 2.0 Client ID** (tipo *Web application* o *Chrome Extension*).
   - Scope requerido: `https://www.googleapis.com/auth/youtube.readonly`.
   - Redirect URI: el valor devuelto por `chrome.identity.getRedirectURL('oauth2')` (en Chrome: `https://<extension-id>.chromiumapp.org/oauth2`).
5. Pegá ambos valores en el popup de la extensión → **YouTube Data API v3** → **Guardar**.

## Pendientes antes de publicar en tiendas (Etapas 10b–14)
- Reemplazar `https://vinyl-player.app/` en `rules/dnr_youtube.json` por un dominio real que controles (si se publica).
- Revisar el nombre/descripción sin usar la marca "YouTube" (Etapa 11).
- Redactar política de privacidad pública propia (Etapa 12).
- Revisar Modo Continuo cuando la ventana está minimizada frente a la política de reproducción en segundo plano de YouTube.
- Verificar si `yt_parsers.js` se elimina en una limpieza posterior (ya no lo importa `yt_api.js`).
