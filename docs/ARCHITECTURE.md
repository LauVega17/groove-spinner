# Arquitectura — Groove Spinner (MV3)

Extensión de navegador **Manifest V3** (Chrome y Firefox) en JavaScript plano, **sin bundler ni dependencias de build**.

## Diagrama de componentes

```mermaid
flowchart LR
  subgraph HostPage["Página web del usuario"]
    Overlay["overlay.js\n(Shadow DOM: vinilo, sobre, brazo, paneles)"]
    Ambient["ambient_engine.js\n+ ambient/{params,color,css,perf}.js"]
    Iframe["iframe YouTube embed\n(&vyp=1)"]
    Bridge["yt_frame_bridge.js\n(postMessage + rVFC frame sampling)"]
    Overlay --> Ambient
    Overlay --> Iframe
    Iframe --- Bridge
  end

  subgraph Extension["Contextos propios de la extensión"]
    SW["service_worker.js\n(único escritor de playerState,\nownership, commands, OAuth)"]
    API["yt_api.js\n(YouTube Data API v3 + oEmbed)"]
    Popup["popup.{html,css,js}"]
    Options["options.{html,css,js}\n(GSL1 looks + JSON backup)"]
    Popout["player.{html,js}\n(Modo Continuo + frame relay)"]
    Storage[("storage.local / storage.session")]
  end

  Overlay <-->|runtime messages| SW
  Overlay <-->|storage.onChanged| Storage
  SW --> API
  SW <--> Storage
  Popup <--> Storage
  Popup -->|VYP_PLAY_DIRECT_VIDEO| Overlay
  Options <--> Storage
  Popout <-->|ambient-relay Port| SW
```

## Decisiones técnicas destacadas (para portfolio / entrevistas)
1. **Un único escritor de estado multi-pestaña:** `commitPlayerState()` en `service_worker.js` serializa las actualizaciones de `playerState` con `rev` monótono y validación de `ownerTabId`, eliminando condiciones de carrera y parpadeos al alternar entre pestañas.
2. **Ambient Light híbrido en tiempo real:** proyección del fotograma real (reescalado en dos pasos + capas escaladas + máscaras CSS con curva de potencia) combinada con análisis por sectores en **OKLab** para el rim light, derrame sobre el sobre, cortes de escena y escala adaptativa EWMA (`ambient_perf.js`).
3. **Aislamiento de UI y teclado con Shadow DOM:** el overlay vive dentro de un Shadow Root (`overlay.css` aislado del sitio huésped) y detiene la propagación de eventos de teclado originados en campos editables para no disparar atajos de la página (p. ej. `Espacio`/`k`/`0–9` en YouTube).
4. **Cumplimiento y modo cero API key (`store-build`):** sin scraping ni cookies de sesión; usa `oEmbed` público para metadatos, playlists locales, botón de pestaña actual y `YouTube Data API v3` + OAuth opcionales con reglas DNR acotadas (`&vyp=1`).
5. **Compatibilidad Chrome + Firefox sin build step:** wrapper `browser_polyfill.js` (`globalThis.VYP.ext`), `manifest.json` y `manifest.firefox.json` (con `data_collection_permissions`), i18n en `_locales/{es,en}` y script de empaquetado sin dependencias.

## En qué nos diferenciamos
A diferencia de un control remoto flotante genérico o de un ambient light sólo para `youtube.com`, Groove Spinner combina un **tocadiscos virtual interactivo** (disco giratorio, brazo animado, sobre donde guardar el disco y tema `lain`) con **luz ambiental en tiempo real que sale del disco** en cualquier web.

## Roadmap futuro (documentado, pendiente de decisión)
- **Etapa 7l:** vinilo arrastrable libremente por toda la pantalla (`vinylPos`).
- **Etapa 7n:** imágenes propias en vinilo/sobre (requiere definir ubicación, formatos y política CSP/terceros).
- **Etapa 15:** monetización (donaciones voluntarias opcionales una vez haya tracción).
- **Proxy Cloudflare Worker:** búsqueda abierta sin pedir API key al usuario.
