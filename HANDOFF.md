# HANDOFF — Vinyl YouTube Player

> Documento de traspaso para continuar el desarrollo en otra sesión de IA sin perder contexto ni repetir trabajo ya hecho.
> Última actualización: **Etapas 1–14 completadas en rama `store-build`** (Groove Spinner). `main` conserva el Portfolio build original. Ver `docs/ARCHITECTURE.md`, `docs/STORE_CONFIG.md`, `docs/PRIVACY.md`, `docs/STORE_LISTING.md` y `docs/RELEASE_CHECKLIST.md`. Pendientes para decisión de producto antes de publicar/ampliar: Etapa 7l (vinilo libre), Etapa 7n (imágenes propias), Etapa 15 (monetización) y reemplazo de `https://vinyl-player.app/` por dominio propio en `rules/dnr_youtube.json`.
> Las pruebas manuales de las Etapas 2, 3, 3.5, 3.6 y 3.7 ya fueron confirmadas por el usuario como correctas.
> Sin bugs abiertos conocidos al cierre de la Etapa 3.6. `LIMITS.maxFps` está en 60 en `constants.js`.
> Las etapas pendientes se reordenaron/ajustaron tras la Etapa 3.5 (nueva Etapa 3.6; la Etapa 6 ahora incluye una **arquitectura de módulos** para el Ambient Light, el overlay y el bridge). Hay un smoke test en `tests/ambient_smoke.js`.
> Lau pidió además 5 funciones/decisiones nuevas (continuidad al cerrar pestaña, vinilo movible a cualquier lugar, más personalización del ambient, imágenes propias en vinilo/sobre y monetización): ver "Peticiones de Lau" y las Etapas 3.7, 7l–7n, 10b y 15. **Hay riesgos de cumplimiento con las políticas de YouTube investigados el 22/12/2026 que afectan a la continuidad entre pestañas y a la monetización.**

---

## Resumen de cambios realizados en esta sesión

### Fixes previos (Embed / Carga)
- **`rules/dnr_youtube.json`:**
  - Regla `id: 1`: mantiene `Origin: https://www.youtube.com` + `Referer: https://www.youtube.com/` sólo para `xmlhttprequest` hacia `||www.youtube.com/youtubei/`.
  - Reglas `id: 2` y `id: 3`: fijan `Referer: https://vinyl-player.app/` (sin `Origin`) para `sub_frame` hacia `||www.youtube.com/embed/` y `||www.youtube-nocookie.com/embed/`.
  - **Por qué:** sin `Referer` YouTube devolvía **Error 153**; con `Referer: https://www.youtube.com/` devolvía **Error 152 - 4** (bloqueo de autorreferencia); con `https://vinyl-player.app/` responde `playableInEmbed: true` sin `errorScreen` (verificado por script Python).
- **`src/content/yt_frame_bridge.js`:** se agregó detección de código `152` en `detectEmbedError()`.
- **`src/content/overlay.js` / `src/popout/player.js`:** `allow` y `referrerpolicy="strict-origin-when-cross-origin"` se asignan antes de `iframe.src`.

### Bug abierto ("disco en blanco con reproductor avanzando")
- El usuario confirmó: *"En youtube me pasó. Sólo con ese video. Y no me fijé en los warnings. Después, nunca más me pasó."*
- No se modificó `yt_frame_bridge.js` de forma especulativa. Si vuelve a ocurrir, revisar consola del iframe y ampliar `detectEmbedError()` para verificación de edad/interstitials.

### Etapa 1 — Un único escritor de `playerState` ✅ (probada manualmente)
- **`src/shared/constants.js`:** se agregaron `rev: 0` y `ownerTabId: null` a `DEFAULT_PLAYER_STATE`.
- **`src/shared/storage.js`:** se agregó `updateSection(key, updater)` para leer-transformar-escribir dentro de la misma cola serializada.
- **`src/background/service_worker.js`:** se implementó `commitPlayerState(...)` con allowlist (`PLAYBACK_FIELDS`, `PREF_FIELDS`), incremento monótono de `rev`, sincronización de `ownerTabId` con `activeAudioTabId` / `popoutTabId`, y descarte de actualizaciones viejas o de pestañas sin ownership. Se integró en `CLAIM_AUDIO_TAB`, `RELEASE_AUDIO_TAB`, `POPOUT_OPEN`, `clearPopoutSession`, `POPOUT_STATE_UPDATE`, `SYNC_STATE` y `tabs.onRemoved`.
- **`src/content/overlay.js`:** se eliminaron todas las escrituras directas a `STORAGE_KEYS.playerState` y se reemplazaron por `_syncPlayerStateToSW`, `_syncPlayerStateThrottled`, `_flushPlayerStateThrottled` y `_discardPlayerStateThrottled`. En `_handleStorageChanges` se descartan eventos con `rev` estrictamente menor al local.
- **`src/popout/player.js`:** lleva `lastRev`, envía `baseRev` en `POPOUT_STATE_UPDATE` y actualiza `lastRev` con la respuesta del SW.
- **Resultado de pruebas manuales del usuario:**
  - ✅ Alternar rápidamente entre pestaña 1 (tema A) y pestaña 2 (tema B): título, autor y tiempo **no parpadean** ni vuelven al tema anterior; suena un solo audio.
  - ✅ Modo Continuo (pop-out): volumen y `shuffle` responden bien desde ambos lados.
  - ℹ️ Cerrar la ventana pop-out con la `X` pausa la reproducción (comportamiento intencional en `clearPopoutSession(true)` para que la UI no quede en "reproduciendo" sin iframe).
  - ℹ️ Volver desde el botón de Modo Continuo retoma donde iba el tema (breve silencio mientras carga el nuevo iframe).
  - ⚠️ Observación detectada: al volver a la pestaña 1 y reclamar audio, asomaron unos segundos los colores viejos del tema A → **corregido en Etapa 3 con `ambient.reset()`**.

### Etapa 2 — Overlay deshabilitado desde el popup ✅ (probada por Lau)
- **`src/shared/constants.js`:** se agregó `hiddenOnly: false` a `DEFAULT_SETTINGS`.
- **`src/popup/popup.html` / `src/popup/popup.js`:**
  - Switch **Habilitar overlay** (`settings.enabled`): siempre **Opción A** (apaga overlay, pausa, desmonta iframe y suelta el claim de audio).
  - Botón independiente **Sólo ocultar (seguir sonando)** / **Mostrar vinilo** (`settings.hiddenOnly`): oculta vinilo y ambient al instante **sin cortar la música**. Al volver a habilitar `enabled: true` se resetea `hiddenOnly: false`.
  - `autoHideOnFullscreen`: intacto (oculta sin cortar la música).
- **`src/content/overlay.js`:** se separó `_isDisabledForTab()` (`!enabled || isHostExcluded`) de `_shouldBeHidden()` (`_isDisabledForTab() || hiddenOnly || fullscreen`). `_suspendAudioForDisable()` corta el audio sólo cuando `_isDisabledForTab()` es `true`.
- **Pendiente de re-prueba manual:** el usuario reportó el bug de la primera versión (cuando era un flag `keepAudioWhenHidden`); ya fue reemplazado por el botón independiente `hideOnlyBtn` (`hiddenOnly`), listo para que el usuario lo re-pruebe.

### Etapa 3 — Calidad y rendimiento del Ambient Light ✅ (probada por Lau)
- **Causa raíz de los rayos radiales detectada en capturas:** `screenCanvas` proyectaba los 36 sectores angulares (`1` cada `10°`) con un blur mínimo de `~5–6 px`.
- **`src/shared/constants.js`:** se agregaron `dither: true` y `lightsOut: false` a `DEFAULT_AMBIENT_CONFIG`.
- **`src/content/ambient_engine.js`:**
  - `_smoothSectors()` (suavizado circular gaussiano en `OKLab`) con doble LUT: `this.lut` (1 pase, detalle cercano al disco) y `this.screenLut` (6 pases circulares para `screenCanvas`, funde las costuras angulares y elimina los rayos).
  - Blur de `screenCanvas` proporcional al viewport (`24–52 px`) con padding ampliado a `48 px` por lado.
  - Capa `ditherEl` separada encima de `screenCanvas` (fuera del blur) con textura estática `128×128` por PRNG determinista (`mix-blend-mode: overlay`, opacidad `0.024–0.035`).
  - `_recordPaintCost()` + `getPerfStats()`: rendimiento adaptativo EWMA (baja `_adaptiveScale` hasta `0.5×` si `_paintCostMs > 12 ms`, recupera si `< 5 ms`).
  - Ahorro en escenas estáticas (`_staticMode` tras 10 frames con `diff < 0.0045`; espacia análisis a `320 ms`).
  - `lightsOut` en modo `cinema-veil`: velo más profundo (`0.72–0.90`) con recorte radial suave alrededor del disco.
  - `reset()`: limpia buffers, LUTs y canvas para evitar que se cuelen colores del tema anterior.
- **`src/content/overlay.js`:** checkboxes **Dithering (anti-banding)** y **Luces apagadas (Cine)**, atajo de teclado `Alt+Shift+A` (ignora inputs/textareas/contenteditable) y llamadas a `this.ambient.reset()` en `_handleAudioReleased()`, `_openPopout()` y cambio de `videoId` en `_playTrackInner()`.
- **Nota de verificación del entorno:** `node` no está instalado en la máquina donde se editó, por lo que no se ejecutó `node --check`. Se verificó balanceo sintáctico (`()`, `{}`, `[]`) con Python en todos los archivos editados.
- **Prueba manual del usuario:** ✅ Etapas 2 y 3 confirmadas como correctas.

### Etapa 3.5 — Ambient Light: proyección de video ✅ (implementada, pendiente de prueba visual)
**Motivo:** al usuario no le gustaba la calidad/aspecto del ambient. Comparado con "Ambient light for YouTube" (Wessel Kroos), la diferencia de fondo es que aquel usa el **frame real del video como imagen** (capas escaladas + blur + máscara con curva de potencia, sincronizado a 60 fps), mientras que el motor propio lo resumía en **36 colores por sector angular**, perdiendo toda la estructura 2D (de ahí rayos, bandas y un look "anillo de color"), a 12 fps y con muestreo de 48×27 sin buen reescalado.

**Qué cambió (modo nuevo por defecto: `lightSource: 'video'`; el modelo anterior sigue disponible como `'sectors'`):**
- **`src/content/yt_frame_bridge.js`:**
  - Reescalado de calidad en dos pasos (`drawVideoToSample`): video → canvas GPU `midCanvas` (2× el tamaño final) → canvas final, con `imageSmoothingQuality = 'high'` (antes un solo `drawImage` desde 1080p: aliasing/centelleo).
  - Sincronización con frames reales de video con `requestVideoFrameCallback` (`armVideoFrameCallback`), con caída al muestreo por tiempo si el navegador no lo soporta o no dispara (> 500 ms).
  - fps por defecto 12 → 20. El umbral de "negro sostenido" que suspende la captura pasó de 45 frames a `fps × 3,75` (mismo ~3,75 s de antes).
- **`src/shared/constants.js`:** `lightSource: 'video'` y `fps: 20` en `DEFAULT_AMBIENT_CONFIG`; `AMBIENT_RESOLUTIONS` ahora 96×54 / **160×90** / 224×126 (antes 24×14 / 48×27 / 96×54); nueva lista `AMBIENT_LIGHT_SOURCES`; presets: subtle 14 fps, cinema 20 fps, vibrant 24 fps.
- **`src/shared/storage.js`:** `ensureDefaults()` migra una `ambientConfig` guardada sin `lightSource` (anterior a 3.5): sube `fps` a mínimo 20 y respeta el resto de sus ajustes.
- **`src/content/ambient_engine.js`:**
  - El frame muestreado se carga a `rawCanvas` y se mezcla en `smoothCanvas` con mezcla exponencial (`_pushVideoFrame`, `alpha = 1 − e^(−dt/τ)`, `τ = 20 ms … 150 ms` según `smoothing`); un corte de escena (`_lastWasCut`, detectado por `_commitColors`) reemplaza de golpe.
  - **Halo (`glowCanvas`, dentro del rotor):** `_paintGlow()` dibuja el frame 4 veces a escalas `GLOW_LAYERS = [3.4, 2.4, 1.7, 1.2]` × tamaño del disco (los bordes del video se estiran hacia afuera), con aspecto comprimido (`GLOW_ASPECT_BLEND = 0.5`) para que los laterales del 16:9 lleguen al borde del glow. Canvas de ≤176 px (escala con `_adaptiveScale`), blur/gradación por CSS (`_gradeFilter()` + `blur(blurPx × 0.5)`), máscara de caída con 28 paradas `(1 − smoothstep)^1.35` (`_applyGlowStyle()`).
  - **Campo de pantalla (`screenCanvas`)** en `overlay-screen` y `cinema-veil`: el video ampliado (`SCREEN_VIDEO_SCALE = 1.9`) centrado en el disco, con máscara radial `(1 − t)^1.6`. En **`frame-glow`** el video se estira al viewport y la máscara deja sólo los bordes (`_applyScreenStyle()`).
  - El análisis por sectores se **conserva** para el rim, el derrame sobre el sobre, el color dominante, la detección de cortes y el factor de oscuridad (`darkFactor` mínimo 0,75 en modo video). `_buildLut(skipFields)` sólo recalcula el rim en modo video, y `_buildScreenMap()` no arma mapas angulares.
  - Mezcla de la capa con la página: en modo video el contenedor usa `mix-blend-mode: screen` (el negro no oscurece nada), salvo en Cine, donde el velo necesita componerse normal y el glow se mezcla con él.
  - Dither: capa nueva `glowDitherEl` (con la misma máscara del glow, fuera del rotor para que el patrón no rote); `ditherEl` ahora lleva la máscara del campo de pantalla en modo video.
  - Acople a la rotación limitado a 0,35 en modo video (Cine sigue en 0,18): girar la imagen real rápido se leía como caleidoscopio.
  - Modo Continuo: el frame relay de 32×18 también alimenta la proyección (se ve más borroso, es esperable).
  - `reset()` descarta también el frame acumulado (sin colores viejos al cambiar de pestaña/tema).
- **`src/content/overlay.js`:** selector **"Fuente de luz"** (Video real / Colores por sector) en el panel de Ambient, persistido en `ambientConfig.lightSource`. Con fuente "video", las capas "Glow lejano" y "Halo cercano" controlan el mismo halo.
- **Verificación hecha:** `node --check` OK en todos los archivos tocados; prueba de humo con jsdom + canvas real (8 combinaciones fuente × modo, relay, reset, destroy: sin errores); vista previa comparativa emulada. **No** se probó en un navegador real.
- **Limitaciones conocidas:**
  - Sobre **fondos claros** el glow en modo video casi no se ve (la luz es aditiva, `screen`); el modo clásico sí se veía como tinte translúcido. **Confirmado por Lau como bug** (ver "Bugs abiertos", punto 4).
  - Si se cambia de "sectores" a "video" con el video en pausa, el halo queda vacío hasta el próximo frame (el rim sí se ve).
  - El dither del modo clásico se movió por encima del rotor (afecta también a los campos de halo, a 2,4 % de opacidad).
  - No se implementó WebGL en el overlay; si el costo de CPU resulta alto, bajar "Resolución de muestreo" a Baja o los fps.


---

### Cambios hechos por Lau (autor) fuera de las sesiones de IA
- **`src/shared/constants.js`:** Lau subió a mano `LIMITS.maxFps` de **30 a 60 fps**. El archivo de la Etapa 3.5 entregado por la IA todavía tiene `maxFps: 30`: al integrar, **conservar el 60 de Lau** (no sobrescribirlo).
- Consecuencia a tener en cuenta (no resuelta): `yt_frame_bridge.js` compara `now - lastCaptureTime < 1000/fps` en un `requestAnimationFrame`; a 60 fps el intervalo (16,67 ms) es apenas mayor que el período de un rAF a 60 Hz (~16,6 ms), así que en la práctica se saltearía algún frame y quedaría cerca de 30. Hace falta una pequeña tolerancia (p. ej. restar 2–3 ms al intervalo). Además el tope real es el fps del video (el muestreo va atado a `requestVideoFrameCallback`). El Modo Continuo sigue limitado a ≤12 fps.

### 🐞 Bugs abiertos reportados por Lau (con la extensión funcionando en una pestaña) — resolver ANTES de la Etapa 4
Reportados tras la Etapa 3.5. **No fueron investigados todavía**; no se sabe si se relacionan con la 3.5 o son anteriores.
1. **El reproductor deja de funcionar correctamente al pasar de una página a otra** (navegación entre páginas con la extensión activa). *Actualización 22/12/2026: Lau siguiendo los pasos no logra reproducirlo; queda en observación (pedirle que avise si vuelve a pasar y con qué páginas).*
2. **Al actualizar la página (F5), volver a reproducir el video no funciona.** *Detalle de Lau (22/12/2026): ocurre en youtube.com, con un video de la página reproduciéndose y la extensión reproduciendo música; al actualizar, el reproductor primero queda quieto y sin música, el primer clic en play no hace nada y recién el segundo clic funciona. Lau usa uBlock Origin (no se probó todavía si influye: ver pruebas pedidas abajo). Este patrón ("primer clic no, segundo sí") es compatible con H1(b): el estado guardado dice `paused:false`, la interfaz se cree reproduciendo y el primer clic termina enviando PAUSE; todavía no confirmado con consolas.*
3. **Al actualizar la página, el reproductor no vuelve a funcionar** (surgió del bug 2: queda inutilizable tras la recarga).
4. **Sobre fondos blancos las luces ambientales no se ven** (con fuente "video" la luz es aditiva, `mix-blend-mode: screen`, y el blanco no se puede aclarar; es la limitación ya anotada en la Etapa 3.5, ahora confirmada como bug por Lau). Ideas a evaluar: detectar el fondo de la página y, si es claro, componer con `normal`/`multiply` y alfa derivado de la luminancia; o un ajuste manual "Mezcla: aditiva / normal".
5. **En el buscador de la extensión, escribir controla el video de YouTube de la página.** Con un video reproduciéndose en youtube.com y el reproductor de la extensión en funcionamiento, al usar el buscador: la barra espaciadora pausa/reproduce el video de YouTube, y al tocar un número el video salta de posición. Ejemplo reportado por Lau: buscar "persona 4" → el espacio pausa/reanuda el video y el "4" lo manda a otro punto. (Detalle técnico: en YouTube las teclas 0–9 saltan al 0 %–90 % de la duración del video, no al minuto N; "4" ⇒ 40 %.)
6. **La cola parece no funcionar al agregar una canción a mano.** Lau lo reporta de forma general; falta el detalle de cómo la agregó (botón "+Cola" de los resultados de búsqueda, pegando una URL de video en el buscador, etc.) y qué esperaba ver.
7. **Los botones "Opciones", "Siguiente" y "Modo Continuo" sobresalen un poco del lado derecho del sobre del vinilo.** Falta una captura y el `vinylSizePx` con el que se ve.

**Pistas para empezar (no verificadas):**
- Bisecar primero: ¿se reproducen 1–3 con el Ambient Light desactivado, o con `lightSource: 'sectors'`? La Etapa 3.5 tocó `yt_frame_bridge.js` (captura con `requestVideoFrameCallback`, canvas intermedio), así que conviene descartarla.
- Revisar el ciclo de vida entre páginas/recargas: reclamo y liberación del audio (`CLAIM_AUDIO_TAB`/`RELEASE_AUDIO_TAB`), `ownerTabId`/`rev` en `commitPlayerState` (Etapa 1), re-inyección del iframe y del bridge (`BRIDGE_HELLO`/`BRIDGE_READY`, `bridgeToken`), `_settingsStale`/`_revalidateSettings`, y si el estado guardado (`playerState.paused`, `videoId`) deja al overlay creyendo que ya está reproduciendo tras recargar.
- Pedirle a Lau la consola del iframe de YouTube y la del service worker al reproducir el fallo (con la pestaña recargada).

**Análisis estático hecho con `manifest.json`, `service_worker.js` y `overlay.js` (SIN consolas ni prueba en navegador; son hipótesis, no causas confirmadas):**
- *Contexto del diseño:* el iframe de YouTube vive dentro de la página (content script con `all_frames: false`, `run_at: document_idle`). Al recargar (F5) o navegar a otra página el iframe se destruye siempre; `playerState` (en `storage.local`) conserva `paused:false`, `videoId` y `mode:'embedded'`, y `activeAudioTabId` (en `storage.session`) sigue apuntando a la misma pestaña, porque el id de pestaña no cambia. No hay `tabs.onUpdated`/`webNavigation` en el service worker: sólo `tabs.onRemoved`.
- *H1 (bugs 2 y 3):* `overlay.js` libera el audio sólo en `beforeunload` (`init()`), que no está garantizado y no hay `pagehide`. Dos ramas: (a) si el `RELEASE_AUDIO_TAB` llegó, la página nueva no tiene claim y muestra el disco "reproduciendo" sin iframe; (b) si se perdió, `GET_AUDIO_STATUS` devuelve `isThisTabAudio:true`, `_syncIframeForState()` monta el iframe con `autoplay: !ps.paused` (= true) **sin gesto del usuario**, el navegador probablemente lo bloquea, y la UI queda "reproduciendo" con el video detenido. En ese caso el primer clic cae en `togglePlayPause()` con `wasLive` verdadero y `shouldPlay = playerState.paused` (= false), o sea envía PAUSE: hace falta un segundo clic. Esto encaja con el bug 2 y, si el estado queda mal, con el 3.
- *H2 (bug 2, variante):* `_claimAudioHere()` devuelve `false` sin avisar si el service worker responde `popout-active` (sesión de pop-out vieja en `storage.session`) u `other-tab-active`; `togglePlayPause()` hace `if (!granted) return;` y el clic parece no hacer nada.
- *H3 (bug 1) — RESUELTA COMO DECISIÓN DE PRODUCTO (opción D de la Etapa 3.7):* con la arquitectura actual, cambiar de página corta la música por diseño (el iframe muere con la página). Es una decisión de producto (ver Etapa 3.6): reanudar automáticamente en la página nueva (sujeto a la política de autoplay), abrir Modo Continuo al navegar, o aceptar el corte pero dejar la UI consistente (pausada y lista para un clic).
- *Arreglos candidatos (no aplicados):* al iniciar una página, si no hay iframe vivo con claim, tratar el estado como pausado hasta que el bridge informe reproducción real (`paused:true` local y por `SYNC_STATE` con `force`); no auto-reproducir al cargar; liberar también en `pagehide`; dar feedback visible cuando el claim se deniega; limpiar sesiones de pop-out huérfanas; tests manuales con F5 y navegación (ver lista de verificación en la Etapa 5).
- *H5 (bug 5, causa probable por lectura de código):* el panel de búsqueda vive en un shadow DOM (`host.attachShadow({ mode: 'open' })` en `_buildShadowUI`) y su `input` sólo maneja `Enter` (`keydown` en `_buildSearchPanel`); **ningún listener detiene la propagación** de `keydown`/`keypress`/`keyup` hacia la página. Los eventos de teclado son *composed*, así que salen del shadow root y llegan al `document`/`window`, donde YouTube escucha sus atajos globales. Por el retargeting del shadow DOM, para YouTube el `event.target` es el elemento host del overlay (un `div`), no un `input`, así que no lo trata como campo de texto y ejecuta el atajo. `_handleKeydown()` de `overlay.js` ya ignora los campos editables, pero eso sólo protege los atajos de la extensión, no impide que el evento llegue a YouTube. Probablemente pasa también con otros campos del overlay (el campo de importar/pegar playlist, el filtro de playlists y el input manual) y con otras teclas de YouTube: `k`/`j`/`l` (pausa, ±10 s), `m` (silencio), `f` (pantalla completa), `c`, `t`, `i`, `/`, `,`, `.`, `<`, `>`; ("persona" no dispara ninguna de esas letras, por eso el reporte sólo menciona espacio y números).
- *Arreglo candidato para el bug 5 (no aplicado):* un único manejador en el host del overlay que, si `event.composedPath()[0]` es `input`/`textarea`/`select`/`contenteditable` dentro del shadow root, llame a `stopPropagation()` para `keydown`, `keypress` y `keyup` (sin `preventDefault`, para no romper la escritura). Si YouTube escucha en la fase de captura de `window`/`document`, ese manejador en burbuja llega tarde: probar también un listener de captura en `window` con `stopImmediatePropagation()` (puede requerir registrarlo antes que los de YouTube, p. ej. `run_at: document_start` en el content script del overlay). Verificar en youtube.com (watch, shorts, con y sin foco previo en el reproductor) y en otras webs con atajos propios.
- *H6 (bug 6, por lectura de código; no verificado):* (a) el botón "+Cola" de `_executeSearch()` agrega el tema **al final** de `queueState.items`; cuando se reprodujo desde una playlist, `_playTrack()` reemplaza la cola por la playlist completa, así que el tema agregado a mano suena después de todos los demás y parece que "no hace nada" (no existe "reproducir a continuación"); (b) tras agregar sólo se actualiza el texto de estado: no se re-renderiza la pestaña "Cola" ni hay contador, así que el tema no aparece hasta reabrir el panel; (c) se calcula sobre `this.queueState` local y se guarda con `storage.setSection` sin validar duplicados (se puede agregar dos veces el mismo tema) ni sincronizar con otras pestañas; (d) `playNext()` avanza con `q.currentIndex + 1`: si el tema actual no pertenece a la cola (índice -1 o desfasado) el "siguiente" puede ser el primero de la cola y no el agregado. Idea de diseño: separar una "cola del usuario" (prioritaria, como en otros reproductores) de la "fuente" (playlist/búsqueda), con "Reproducir a continuación" y "Agregar al final", contador, feedback visible y re-render inmediato. Antes de implementar, pedir a Lau el paso a paso exacto.
- *H7 (bug 7, por lectura de código; no verificado):* los tres botones llevan `data-tip` y su tooltip (`[data-tip]::after`, centrado, `white-space: nowrap`, `bottom: calc(100% + 7px)`) se centra sobre el botón: en los botones más a la derecha del sobre el texto se sale por el borde derecho. El sobre usa `margin-right: calc(var(--vinyl-size) * -0.44)` y `padding-right` compensatorio para meterse debajo del disco, y `.vyp-vbar [data-tip]` ya tiene una variante que abre el tooltip a la izquierda, pero el botón "Opciones" (cabecera) y los de la fila de controles no la usan. También puede ser el propio botón y no el tooltip: hace falta una captura. Arreglos candidatos: anclar el tooltip a la izquierda/derecha según la posición del botón, limitar el ancho de la fila de controles con `min-width: 0` y `flex-wrap`, y probar con distintos `vinylSizePx` y con el vinilo cerca de los bordes (relacionado con la Etapa 7l).
- *Pruebas pedidas a Lau para el bug 2 (aún sin resultados):* (i) repetirlo en una página que no sea YouTube (por ejemplo Wikipedia) para ver si depende de youtube.com; (ii) repetirlo con uBlock Origin desactivado en ese sitio (o en un perfil/ventana sin otras extensiones) para descartar interferencia; (iii) capturar las consolas con "Preserve log" (en DevTools > Console, ⚙ Configuración > "Conservar registro") del service worker y de la página al recargar. Sobre uBlock Origin: no es causa probable de un patrón "primer clic no, segundo sí" (apunta a lógica de estado), pero puede interferir con YouTube (filtros de anuncios y scriptlets que se aplican también al iframe de embed y a las peticiones `youtubei`) y conviene descartarlo; las reglas DNR de las extensiones se combinan, y un bloqueo de otra extensión prevalece sobre nuestros `modifyHeaders`.
- *Evidencia aportada por Lau el 22/12/2026 (consola de la pestaña de youtube.com con el iframe incluido, tras recargar; sin consola del service worker todavía):* (1) **no aparece ningún error ni log de la extensión**; (2) los únicos errores son `net::ERR_BLOCKED_BY_CLIENT` en telemetría de YouTube (`api/stats/qoe`, `youtubei/v1/log_event`, `ptracking`, `generate_204`), bloqueada por uBlock Origin, y en las trazas aparecen scriptlets de uBO (`json-prune-fetch-response`, `adjust-setTimeout`, `trusted-replace-fetch-response`) ejecutándose **dentro del iframe de embed**; eso es ruido típico y no impide reproducir; (3) la URL del iframe recién cargado era `.../embed/hPmuITfvbYM?enablejsapi=1&controls=0&modestbranding=1&rel=0&playsinline=1&iv_load_policy=3&autoplay=1&start=13`: **tras la recarga la extensión monta el iframe con `autoplay=1` sin que el usuario haya hecho clic**, lo que confirma la mitad de H1(b); (4) los reportes de estadísticas del reproductor muestran estado "PL" (reproduciendo) a los ~2 s y el tiempo de media avanzando (13 s → 51 s en ~40 s), o sea que el embed sí llegó a reproducir, así que el fallo está en la sincronización entre la interfaz y el estado real (primer clic = PAUSA), no en el embed; (5) el reproductor informó `view=…:320:180` y `vis=…:0` (ver Etapa 10b).
- *Datos que faltan:* para cada bug, pasos exactos (qué sitio, ¿sonando o en pausa antes de recargar?, qué pasa al hacer clic: nada / pausa / error) y las consolas del iframe de YouTube y del service worker.

### Peticiones de Lau (diciembre 2026) y dónde quedaron
1. **Continuidad al cerrar una pestaña:** que al cerrar la pestaña, en la que viene siga sonando la música "junto con lo demás" → **Etapa 3.7**. **Decidido (22/12/2026): NO se hace; se elige la opción D (la más segura) por la política de YouTube que prohíbe la reproducción en segundo plano**: la música sigue mientras la pestaña original esté abierta y, al cerrarla, la pestaña siguiente queda pausada y lista para un clic.
2. **Vinilo movible a cualquier lugar de la pantalla** → **Etapa 7l**.
3. **Más opciones de personalización del Ambient Light** → **Etapa 7m**.
4. **Imágenes en el vinilo o en el sobre** (archivo descargado en la PC —imagen/GIF/video— o URL de Imgur), revisando que no rompa lineamientos de Chrome Web Store ni de Firefox → **Etapa 7n**.
5. **Monetización** si la extensión tiene éxito (¿donaciones?) → **Etapa 15** y **Etapa 10b**.

### Revisión de políticas (investigada el 22/12/2026; releer el texto vigente antes de publicar, cambian seguido)
- **YouTube API Services (Developer Policies, Required Minimum Functionality y la guía "Complying with…"):** las reglas para "API clients que usan el reproductor incrustado (incluida la IFrame Player API)" cubren a esta extensión, que arma el embed con `enablejsapi=1`; no está confirmado si YouTube las hace cumplir a extensiones sin clave de API, pero el riesgo existe. Puntos relevantes: (1) **está prohibido permitir la reproducción en segundo plano** (el ejemplo oficial: que el video siga sonando con la ventana del servicio cerrada o minimizada) → choca con la Etapa 3.7 y hay que revisar el Modo Continuo; (2) está prohibido modificar, agregar o bloquear la función estándar de reproducción; los overlays son aceptables para consentimiento o controles de reproducción (silenciar, pantalla completa, play, pausa) siempre que no choquen con la interfaz del reproductor → revisar el recorte circular y `controls=0`; (3) el reproductor incrustado debe tener un viewport de **al menos 200×200 px** (el disco mide 180 px por defecto: verificar el tamaño real del iframe); (4) el cliente debe identificarse con el encabezado `Referer` (la regla DNR usa `https://vinyl-player.app/`, hoy un dominio de relleno); (5) autoplay sólo cuando más de la mitad del reproductor es visible y un solo reproductor autoplay por página; (6) el servicio debe agregar "valor independiente suficiente"; (7) deben mostrarse una política de privacidad y el aviso de uso de YouTube API Services con enlace a la política de Google; (8) el historial de revisiones menciona la verificación del estado "Made for Kids" con la Data API antes de incrustar (III.E.4.j) y un formulario de **"Commercialization approval"** (III.G.1); el formulario de auditoría pregunta el modelo de monetización (suscripción, freemium, gratis, publicidad) y exige aprobación escrita previa para vender anuncios dentro del video o del reproductor. La guía recomienda pedir una **API Compliance Audit** si hay dudas. Fuentes: `developers.google.com/youtube/terms/developer-policies`, `.../developer-policies-guide`, `.../required-minimum-functionality`, `.../revision-history`.
- **Chrome Web Store:** propósito único y descripción detallada, uso mínimo y justificado de permisos, política de datos de usuario con "Limited Use" y enlace a la política de privacidad, no facilitar el acceso/descarga/streaming no autorizado de contenido con copyright, contenido para adultos marcado como "Mature", la extensión debe "agregar valor"; **afiliados** sólo con divulgación, acción del usuario y beneficio directo (se aplica desde el 10/06/2025). Reglas específicas sobre donaciones/pagos: no verificadas en esta pasada, revisarlas en la política vigente.
- **Firefox (AMO):** el listado debe **informar cuando se requiere pago para habilitar funciones**; sin código remoto ni ofuscado; no relajar los encabezados de seguridad de las páginas (CSP); desde el **03/11/2025** las extensiones nuevas deben declarar `browser_specific_settings.gecko.data_collection_permissions` en el manifest (`none` si no recolectan datos) y se prevé exigirlo a todas en 2026; hay una versión nueva de las políticas con vigencia **01/12/2026** (leer el preview). Fuentes: `extensionworkshop.com/documentation/publish/add-on-policies/` y el blog de add-ons de Mozilla.
- No se encontró en esta pasada una prohibición explícita de aceptar donaciones, pero **no se puede afirmar que cobrar o poner anuncios sea compatible con los términos de YouTube**: ver Etapa 15. No soy abogado ni contador; confirmar con las políticas vigentes (y, si hay ingresos, con un contador).

### Etapa 3.6 + 3.7 (opción D) — Bugs 1–7, mezcla manual y fps a 60 ✅ (probada y confirmada por Lau)
- **`src/shared/constants.js`:** se conservó `LIMITS.maxFps: 60`; se agregó `blendMode: 'screen'` a `DEFAULT_AMBIENT_CONFIG` y la lista `AMBIENT_BLEND_MODES` (`screen` / `normal`).
- **`src/background/service_worker.js`:**
  - Logs de diagnóstico `[VYP SW]` (`swLog`/`swWarn`) en claim/release/pop-out/cierre de pestaña para poder ver actividad en la consola del service worker.
  - `verifyPopoutAlive()` limpia sesiones de pop-out huérfanas antes de responder `GET_AUDIO_STATUS` o `CLAIM_AUDIO_TAB`.
  - `tabs.onRemoved` y `RELEASE_AUDIO_TAB` ahora confirman `paused: true` (conservando `videoId`, `currentTime` y cola) cumpliendo la **opción D (Etapa 3.7)**.
- **`src/content/overlay.js`:**
  - **Bugs 1–3 + Etapa 3.7 (opción D):** en `init()`, una página recién cargada siempre arranca pausada y sin `autoplay` (evita el desfasaje "primer clic no, segundo sí" tras F5/navegación); se agregó `pagehide` junto a `beforeunload`; feedback accesible cuando el claim se deniega (`other-tab-active` / `popout-active`).
  - **Bug 4 (fondos blancos):** selector **"Mezcla con la página"** en el panel de Ambient (`screen` / `normal`), sincronizado con `ambientConfig.blendMode`.
  - **Bug 5 (teclas del buscador que controlan YouTube):** aislamiento de `keydown`/`keypress`/`keyup` dentro de `this.shadow` (`e.stopPropagation()`) cuando el origen es un campo editable (`input`/`textarea`/`select`/`contenteditable`), manteniendo `Escape` para cerrar paneles.
  - **Bug 6 (cola):** nuevo `_addToQueue(track)` que deduplica, inserta en orden FIFO justo detrás del tema actual con `queuedByUser: true` (fija el tema actual al frente si no estaba en la cola), re-renderiza la cola al instante, actualiza el contador `Cola (N)` en la pestaña y anuncia la posición. `playNext()` reconcilia `currentIndex` por `videoId` y respeta temas `queuedByUser` incluso con `shuffle` activado.
- **`src/content/ambient_engine.js`:** `_applyStyles()` aplica `c.blendMode` (`screen` o `normal`) en el contenedor y las capas (`glowCanvas`, `screenCanvas`, `farCanvas`, `nearCanvas`, `spillEl`, `frameEl`).
- **`src/content/overlay.css` (Bug 7):** `.vyp-sleeve` pasó de `calc(var(--vinyl-size) + 116px)` a `+ 132px` y `padding-right` pasó de `0.44 + 8px` a `0.44 + 24px` (`--vyp-space-10`) para despejar los botones derechos del recorte/sombra del disco; `min-width: 0` en filas de controles y tooltips derechos anclados a `right: 0`.
- **`src/content/yt_frame_bridge.js`:** tolerancia de `2.5 ms` en `captureLoop()` para que a `60 fps` el `requestAnimationFrame` de 60 Hz no saltee frames.
- **Verificación:** `node` no está instalado en este entorno, por lo que no se corrió `node --check` ni `ambient_smoke.js`. Se validó balanceo sintáctico (`()`, `{}`, `[]`) con Python en los 6 archivos modificados (`OK` en todos).

## Prompt actualizado para continuar (copiar y pegar a la próxima IA)

```markdown
Sos un ingeniero senior de extensiones de navegador (Manifest V3, Chrome y Firefox) y además me ayudás a preparar el proyecto para portfolio y para publicarlo en tiendas. Te paso el código de "Vinyl YouTube Player": un overlay con forma de vinilo que reproduce YouTube embebido en cualquier web, con Ambient Light que sale del disco, Modo Continuo (pop-out), temas visuales y búsqueda/playlists. Trabajá en español rioplatense (textos de UI, comentarios y explicaciones).

## Estructura (confirmala con el manifest.json)
src/background: service_worker.js, yt_api.js, yt_parsers.js
src/content: overlay.js, overlay.css, ambient_engine.js, yt_frame_bridge.js (estructura objetivo modular: ver Etapa 6)
tests: ambient_smoke.js (jsdom + @napi-rs/canvas; `node tests/ambient_smoke.js`)
manifest.json confirmado (Lau lo subió): MV3, versión 1.0.0, permisos `storage`, `tabs`, `windows`, `declarativeNetRequest`; `host_permissions` youtube.com / youtube-nocookie.com / ytimg.com; service worker `type: module`; dos content scripts: (1) overlay en `<all_urls>` (excluye `accounts.google.com`), `all_frames:false`, `document_idle`, orden `browser_polyfill → constants → storage → ambient_engine → overlay`; (2) bridge en youtube.com y youtube-nocookie.com con `all_frames:true`, orden `browser_polyfill → constants → yt_frame_bridge`; `web_accessible_resources`: `src/popout/*`, `overlay.css`, `assets/icons/*` para `<all_urls>`. Al separar módulos (Etapa 6) hay que actualizar esa lista de `js` en el orden indicado allí.
src/popout: player.html, player.js
src/popup: popup.html, popup.css, popup.js
src/shared: browser_polyfill.js, constants.js, storage.js
rules/dnr_youtube.json
manifest.json (Chromium) / manifest.firefox.json (Firefox)

## Posicionamiento (importante para decisiones de producto)
Ya existen extensiones de ambient light para YouTube (muchas, mercado saturado), reproductores flotantes de YouTube y widgets flotantes con vinilo para YouTube Music/Spotify (p. ej. "that cool widget", "Music PiP"). Lo que nos diferencia es la combinación: un vinilo con su propio reproductor embebido que flota en cualquier web, con luz ambiental que sale del disco, sobre con búsqueda/playlists, disco guardable y temas (Lain). No presentar el proyecto como "ambient light para YouTube". Antes de publicar, revisá la competencia directa (that cool widget, Music PiP, Ambilight for YouTube, Ambient Light for YouTube de Wezelkrozum, CineGlow, Floating for YouTube) y confirmá en qué nos diferenciamos con datos actuales.

## Ya implementado (no lo rompas ni lo rehagas)
- **Fixes de embed (Error 153 y 152 - 4):**
  - `rules/dnr_youtube.json`: regla 1 con `Origin`/`Referer` de `youtube.com` sólo para `xmlhttprequest` en `||www.youtube.com/youtubei/`; reglas 2 y 3 con `Referer: https://vinyl-player.app/` (sin `Origin`) para `sub_frame` en `||www.youtube.com/embed/` y `||www.youtube-nocookie.com/embed/`.
  - `overlay.js` y `player.js`: `allow` y `referrerpolicy="strict-origin-when-cross-origin"` se asignan antes de `iframe.src`.
  - `yt_frame_bridge.js`: `detectEmbedError()` detecta código `152` además de `153`, `150`/`101` y `private`/`privad`.
- Parpadeo del título al cambiar de pestaña: guard `_pendingTrackId` en `_playTrack` (wrapper sobre `_playTrackInner`) y filtro en `_handleStorageChanges`.
- Overlay deshabilitado que parpadeaba al cambiar de pestaña: `_settingsStale` + `_revalidateSettings()`. Mientras los ajustes están sin revalidar se oculta con `opacity` (no con `visibility`, porque eso puede dejar en blanco el iframe de YouTube).
- Modo Cine del ambient: campo de pantalla fijo, coupling limitado a 0.18, rim sin tirar a blanco (`_computeCoupling`, `_paintScreen`).
- Temas "vinyl" y "lain" (ajuste `settings.theme`, atributo `data-vyp-theme` en el host, selector en el popup).
- `sanitizeImageUrl` estricto: sólo https y dominios ytimg.com / googleusercontent.com / ggpht.com (dominio exacto o subdominio).
- Media Session en overlay (play/pausa, anterior/siguiente, seek) y en el pop-out (play/pausa, seek).
- Disco guardable en el sobre: ajuste `settings.discStowed`, clase `stowed` en el root, mini disco que asoma por el borde del sobre; el audio sigue y se apagan rotación y ambient.
- Botón de apagado en la barra del disco: doble clic de confirmación; pausa, suelta el audio y pone `enabled:false` (se reactiva desde el popup).
- Error de embed: mensaje que menciona la posible restricción de edad y botón "Abrir en YouTube".
- Brazo del tocadiscos: baja al reproducir y se levanta al pausar (clase `vyp-playing` en el root; variables `--vyp-arm-rest` y `--vyp-arm-play`).
- Temporizador para dormir: botón en la barra del disco, ciclo 15/30/60 min / fin del tema / off, fade de volumen de 15 s, estado sólo en memoria de la pestaña dueña del audio.
- **Etapa 1 — Un único escritor de `playerState` (HECHA Y PROBADA):**
  - `constants.js`: `rev: 0` y `ownerTabId: null` en `DEFAULT_PLAYER_STATE`.
  - `storage.js`: helper `updateSection(key, updater)` dentro de la cola serializada.
  - `service_worker.js`: `commitPlayerState(...)` es el único escritor de `playerState` (allowlist `PLAYBACK_FIELDS`/`PREF_FIELDS`, bump de `rev`, validación de `ownerTabId`/`popoutTabId`/`baseRev`). Integrado en `CLAIM_AUDIO_TAB`, `RELEASE_AUDIO_TAB`, `POPOUT_OPEN`, `clearPopoutSession`, `POPOUT_STATE_UPDATE`, `SYNC_STATE` y `tabs.onRemoved`.
  - `overlay.js`: todas las escrituras de `playerState` pasan por `_syncPlayerStateToSW`, `_syncPlayerStateThrottled`, `_flushPlayerStateThrottled` y `_discardPlayerStateThrottled` (cero escrituras directas a `STORAGE_KEYS.playerState`). Descarta eventos con `rev` menor al local en `_handleStorageChanges`.
  - `player.js`: trackea `lastRev` y envía `baseRev` en `POPOUT_STATE_UPDATE`.
- **Etapa 2 — Overlay deshabilitado desde el popup (HECHA Y PROBADA):**
  - `constants.js`: `hiddenOnly: false` en `DEFAULT_SETTINGS`.
  - `popup.html` / `popup.js`: switch `Habilitar overlay` (`settings.enabled`, siempre pausa/desmonta/suelta audio al apagar) + botón independiente `Sólo ocultar (seguir sonando)` / `Mostrar vinilo` (`settings.hiddenOnly`, oculta overlay y ambient sin cortar audio). `autoHideOnFullscreen` sigue intacto y no corta la música.
  - `overlay.js`: `_isDisabledForTab()` separado de `_shouldBeHidden()`; `_suspendAudioForDisable()` corta el audio sólo cuando `_isDisabledForTab()` es `true`.
- **Etapa 3.5 — Proyección de video del Ambient Light (HECHA, pendiente de prueba visual):** `ambientConfig.lightSource` (`'video'` por defecto | `'sectors'` clásico). Archivos: `yt_frame_bridge.js` (reescalado en dos pasos, `requestVideoFrameCallback`, 20 fps), `constants.js` (resoluciones 96×54/160×90/224×126), `storage.js` (migración de fps), `ambient_engine.js` (`glowCanvas`, `_paintGlow`, `_paintScreenVideo`, `_pushVideoFrame`), `overlay.js` (selector "Fuente de luz"). El análisis por sectores se conserva para rim/derrame/color dominante/cortes. No lo rompas ni lo rehagas; ver el detalle en "Etapa 3.5" del resumen de cambios.
- **Etapa 3 — Calidad y rendimiento del Ambient Light (HECHA Y PROBADA):**
  - `constants.js`: `dither: true` y `lightsOut: false` en `DEFAULT_AMBIENT_CONFIG`.
  - `ambient_engine.js`:
    - Doble LUT con `_smoothSectors()` en `OKLab`: `this.lut` (1 pase, detalle cercano) y `this.screenLut` (6 pases circulares, elimina rayos radiales en abanico).
    - `screenCanvas` de alta resolución (`~1` celda cada `6 px`, hasta `320×180`) con blur proporcional al viewport (`24–52 px`) y `48 px` de margen fuera del viewport.
    - Capa `ditherEl` separada del blur (patrón `128×128` por PRNG determinista, `mix-blend-mode: overlay`, opacidad `0.024–0.035`).
    - Rendimiento adaptativo EWMA (`_recordPaintCost()`, `_adaptiveScale` en `[0.5, 1.0]`, método `getPerfStats()`).
    - Ahorro en escenas estáticas (`_staticMode` tras 10 frames con `diff < 0.0045`; espacia análisis a `320 ms`).
    - Opción `lightsOut` en `cinema-veil` (velo `0.72–0.90` con recorte radial suave alrededor del disco).
    - `reset()`: limpia colores, LUTs y canvas al perder audio o cambiar de `videoId`.
  - `overlay.js`: checkboxes **Dithering (anti-banding)** y **Luces apagadas (Cine)**, atajo `Alt+Shift+A` para encender/apagar ambient, y llamadas a `this.ambient.reset()` en `_handleAudioReleased()`, `_openPopout()` y cambio de `videoId`.

## Decisiones de producto firmes
- NO implementar ni sugerir formas de saltarse la verificación de edad de YouTube. El camino soportado es "Abrir en YouTube" con la sesión del usuario.
- NO bloquear ni saltar anuncios.
- NO cargar código remoto (MV3).
- Sin dependencias ni build steps: JS plano, sin bundler.
- Compatibilidad Chrome + Firefox: usar siempre `globalThis.VYP.ext` (browser_polyfill).
- **Sin reproducción en segundo plano (política de YouTube, decidido por Lau el 22/12/2026):** la música sólo suena mientras la pestaña que la inició esté abierta; al cerrarla no continúa ni se reanuda automáticamente en otra pestaña, ventana o documento `offscreen`. Modo Continuo sólo por acción explícita del usuario. Detalle en la Etapa 3.7.
- Código modular: ningún archivo nuevo debe superar ~500 líneas ni mezclar responsabilidades (hoy `overlay.js` ~3250, `ambient_engine.js` ~1800 y `yt_frame_bridge.js` ~600 son deuda a pagar en la Etapa 6). No agregar funciones grandes a esos archivos sin pasar por el plan de separación.
- Accesibilidad: foco visible, aria-labels, `prefers-reduced-motion`.
- Descartadas a propósito: ecualizador/graves/audio 8D/visualizador 360° (no son viables sobre un iframe y nos alejan de la identidad), letras (requieren servicio externo y complican la privacidad), telemetría o estadísticas en vivo.

## Bugs abiertos y cambios de Lau (leer antes de tocar nada)
- Lau cambió a mano `LIMITS.maxFps` a **60** en `constants.js`: conservado. Ya se agregó tolerancia de `2.5 ms` al intervalo de captura en `yt_frame_bridge.js`.
- **Bugs 1–7 de la Etapa 3.6: todos corregidos y confirmados por Lau (23/12/2026).**
- **Pedidos nuevos de Lau:** continuidad al cerrar pestaña (Etapa 3.7 — **HECHA con opción D**), vinilo movible (7l), personalización del ambient (7m), imágenes propias (7n), cumplimiento con YouTube (10b) y monetización (15). **No implementes continuidad automática entre pestañas ni `offscreen` sin que Lau lo pida de nuevo. Antes de implementar la 7n o la 15 leé la "Revisión de políticas" del resumen.**

## Historial del bug "disco en blanco con reproductor avanzando"
Ocurrió una sola vez en `youtube.com` con un video puntual; el usuario no revisó warnings y nunca volvió a reproducirse. No se modificó `yt_frame_bridge.js` por esto. Si reaparece, pedir consola y ampliar `detectEmbedError()`.

## Reglas de trabajo
1. Antes de tocar nada, leé completos los archivos que vayas a modificar. Si falta alguno, pedímelo; no inventes su contenido.
2. Una etapa por vez. Al terminar cada una: archivos modificados, qué cambió y por qué, y pasos concretos de prueba manual.
3. Entregá archivos completos (o actualizalos completos en el workspace), con el mismo nombre y ruta del proyecto.
4. Verificá sintaxis con `node --check` (si `node` no está instalado en el entorno, avisalo claramente y validá balanceo/JSON con Python). Decime claramente qué NO pudiste probar en un navegador.
5. Si algo es ambiguo o es una decisión de producto, preguntame antes de implementar.
6. No des asesoría legal definitiva: señalá riesgos y mandame a leer las políticas vigentes de cada tienda y los términos de YouTube.
7. Los archivos modificados de Etapas 1, 2, 3, 3.5, 3.6 y 3.7 ya están guardados y confirmados en el proyecto.

## Etapas pendientes (arrancar por la Etapa 4)

### Etapa 3.6 — Bugs abiertos y fps ✅ (HECHA Y PROBADA — 23/12/2026)
a) **Bugs 1–3 (ciclo de vida entre páginas y recargas).** Empezar por las hipótesis H1–H3 del análisis estático (sección de bugs del resumen) y confirmarlas con las consolas; **la decisión sobre qué pasa con la música al cambiar de página ya está tomada: corte con interfaz consistente y un clic para reanudar (opción D de la Etapa 3.7, por política de YouTube); implementar los bugs 1–3 junto con la 3.7.** Reproducir el fallo, bisecar (Ambient desactivado / `lightSource: 'sectors'` / bridge de antes de la 3.5), pedir las consolas del iframe de YouTube y del service worker, diagnosticar y corregir. Criterios de aceptación: (1) navegar entre páginas con música sonando no la corta ni deja el overlay inconsistente; (2) tras F5 se puede volver a reproducir el video; (3) tras F5 el reproductor sigue funcionando sin tener que reabrir nada.
b) **Bug 4 (fondos blancos).** Es una decisión de producto: preguntar a Lau antes de implementar. Opciones: ajuste "Mezcla: aditiva / normal / automática" o detección de la luminancia del fondo de la página (estilo computado de `html`/`body`) y, si es claro, componer el glow con `normal` y alfa derivado de la luminancia (evitar manchas grises por las zonas oscuras del video). Probar en página blanca, gris y oscura, con los cuatro modos.
c) **fps a 60.** Conservar el `maxFps: 60` que puso Lau en `constants.js`; agregar tolerancia (2–3 ms) al intervalo de captura del bridge; evaluar la opción "Seguir el fps del video" (sin tope fijo, sólo `requestVideoFrameCallback`); que el rendimiento adaptativo también pueda bajar el tope de fps si el pintado supera el presupuesto; medir CPU/GPU con un video de 60 fps. El Modo Continuo sigue ≤12 fps (frame relay 32×18).
d) **Bug 5 (teclas del buscador que controlan el video de YouTube).** Arreglo pequeño y acotado: aislar los eventos de teclado de todos los campos editables del overlay (ver H5). Criterios de aceptación: en youtube.com con un video sonando, escribir en el buscador "persona 4", "k j l m f" y espacios no pausa, no salta, no silencia ni cambia nada del video; Enter sigue ejecutando la búsqueda; los atajos propios de la extensión con foco fuera de un campo (K, M, flechas, N/P/O, ?) siguen funcionando. Probar también el campo de playlists, el input manual y los selectores del panel de Ambient.
e) **Bug 6 (cola).** Pedir a Lau el paso a paso exacto; confirmar H6 y corregir: re-render inmediato de la pestaña "Cola", feedback visible, evitar duplicados y definir "Reproducir a continuación" frente a "Agregar al final" (la reordenación por arrastre y las colas con nombre siguen en la Etapa 7b). Criterios de aceptación: agregar un tema desde la búsqueda aparece al instante en la cola; "Siguiente" reproduce el tema agregado cuando corresponde; la cola persiste y se sincroniza entre pestañas.
f) **Bug 7 (botones del sobre).** Pedir captura y `vinylSizePx`; confirmar H7; corregir sin romper la alineación en distintos tamaños de vinilo, con el vinilo cerca de los bordes y en los dos temas (Vinilo/Lain). Criterio de aceptación: ningún botón ni tooltip sobresale del sobre a 120, 180 y 260 px de vinilo.
g) Actualizar este HANDOFF (resultado y pruebas) y correr `tests/ambient_smoke.js`.

### Etapa 3.7 — Continuidad entre pestañas (cierre de pestaña y cambio de página) — DECIDIDO: opción D (la más segura)
**Decisión de Lau (22/12/2026): se elige la opción D.** Motivo: **política de YouTube.** Las reglas de YouTube API Services (guía "Complying with YouTube's Developer Policies") prohíben permitir la reproducción en segundo plano del reproductor incrustado; el ejemplo oficial es que el video siga sonando con la ventana del servicio cerrada o minimizada. Para no arriesgar la extensión ni la futura publicación en las tiendas, la música NO debe seguir sonando cuando se cierra la pestaña que la inició, ni se debe reanudar sola en otra pestaña. Esto queda como regla de producto firme.

**Comportamiento a implementar:**
- La música sigue sonando mientras la pestaña dueña del audio esté abierta (aunque esté en segundo plano detrás de otra pestaña): eso no se toca.
- Al **cerrar** la pestaña dueña, o al **recargar/navegar** a otra página, la reproducción termina (el iframe muere con la página). Nada la retoma automáticamente: ni la pestaña que pasa a estar activa, ni una ventana de Modo Continuo abierta sola, ni un documento `offscreen`.
- La interfaz tiene que quedar **consistente**: en la pestaña siguiente (o en la página nueva) el overlay aparece con el mismo tema (`videoId`, título, miniatura), la posición guardada (`currentTime`, como mucho unos 2 s de diferencia por el throttle), la cola, el vinilo y el ambient, pero en estado **pausado** y listo: un primer clic en el vinilo reproduce (con gesto del usuario, así que el autoplay no se bloquea).
- Nunca auto-reproducir al cargar una página (esto corrige la causa probable H1 de los bugs 2–3).
- El Modo Continuo sigue siendo una **acción explícita del usuario** (botón); no se abre automáticamente. Revisar su caso con la ventana minimizada en la Etapa 10b.

**Implementación sugerida (pasa por `commitPlayerState` y el reclamo de audio del service worker de la Etapa 1):**
1. Service worker: en `tabs.onRemoved`, si la pestaña era la dueña del audio y sonaba, liberar el reclamo (`activeAudioTabId = null`, `ownerTabId = null`) y confirmar `paused:true` conservando `currentTime`, `videoId` y la cola (`source:'system'`, `force:true`).
2. Overlay (`init()`): si el estado dice "reproduciendo" pero no hay iframe vivo con reclamo en esta página, tratarlo como pausado (local y por `SYNC_STATE`), sin montar el iframe con autoplay hasta el primer clic; liberar también en `pagehide` además de `beforeunload`.
3. Dar feedback visible cuando un reclamo de audio se deniega (`popout-active`, `other-tab-active`) y limpiar sesiones de pop-out huérfanas.
4. Opcional: sugerencia sutil en el sobre ("Tocá para continuar") la primera vez.

**Criterios de aceptación:** (a) con música sonando, cerrar la pestaña dueña no deja ninguna otra pestaña reproduciendo sola ni abre ventanas; (b) en la pestaña siguiente el vinilo aparece pausado con el tema y la posición correctos y un clic lo reproduce; (c) F5 y navegación entre páginas dejan el reproductor funcional con un clic (bugs 1–3); (d) nunca hay dos pestañas sonando; (e) el estado queda guardado también si el service worker se reinició.

**Alternativas descartadas por ahora (sólo reconsiderar si Lau lo pide y tras consultar a YouTube / API Compliance Audit; ver "Revisión de políticas"):** A) que retome la pestaña que pasa a estar activa; B) pasar automáticamente a Modo Continuo al cerrarse la pestaña; C) documento `offscreen` (sólo Chrome, y es justo la reproducción en segundo plano). Se conservan abajo como referencia.
Pedido de Lau: al cerrar la pestaña, inmediatamente en la que viene tiene que seguir reproduciéndose la música junto con lo demás (disco, ambient, posición, cola). Hoy el service worker sólo hace `activeAudioTabId = null` cuando se cierra la pestaña dueña del audio (`tabs.onRemoved`) y ninguna otra pestaña retoma. Opciones a presentarle (con pros y contras) antes de escribir código:
- **A) Retoma la pestaña que pasa a estar activa:** el service worker detecta el cierre de la dueña mientras sonaba (`paused:false`, modo embebido), espera `tabs.onActivated`/`onRemoved` y le manda a esa pestaña un mensaje para reclamar el audio y continuar desde `currentTime`. Riesgos: política de autoplay (cerrar con Ctrl+W no cuenta como gesto del usuario, así que el navegador puede bloquear la reproducción en la pestaña nueva); hace falta un plan B visible ("Tocá para continuar" o tecla multimedia). Hay que ignorar páginas donde el overlay no se inyecta (`chrome://`, tienda de extensiones, `accounts.google.com`, PDFs).
- **B) Pasar automáticamente a Modo Continuo** (ventana pop-out) al cerrarse la pestaña dueña: la música no se corta, pero abre una ventana y es la opción más expuesta a la política de YouTube sobre reproducción en segundo plano.
- **C) Documento `offscreen` (sólo Chrome, razón AUDIO_PLAYBACK):** suena sin pestaña ni ventana, pero Firefox no lo soporta y es justo la "reproducción en segundo plano" que las políticas de YouTube listan como prohibida. **No recomendado.**
- **D) Aceptar el corte** pero dejar la UI consistente (pausada, lista para un clic) en la pestaña siguiente. Es el comportamiento más seguro frente a las políticas.
Implicancias: la Etapa 1 ya dejó un único escritor de `playerState`; cualquier opción debe pasar por `commitPlayerState` y el reclamo de audio del service worker, evitar dobles reproducciones (dos pestañas sonando) y respetar `ownerTabId`. Mismo diseño para el cambio de página (hipótesis H3). Leer la "Revisión de políticas" antes de elegir; si Lau prefiere A, B o C, sugerir una consulta a YouTube (API Compliance Audit).

### Etapa 4 — Brazo y temporizador: pulido
- Brazo: revisar alineación en distintos tamaños de vinilo (`vinylSizePx`) y con el disco guardado/sacado; opción en ajustes para ocultarlo.
- Temporizador: agregar atajo de teclado, persistir la elección entre pestañas si el audio cambia de dueña, y mostrar la cuenta regresiva también en el sobre.

### Etapa 5 — Resiliencia del scraping (yt_api.js / yt_parsers.js)
- Caché corto de búsquedas y playlists.
- Errores accionables en la UI con "Reintentar" (sin conexión / no logueado / cambió el formato).
- Fallback a InnerTube de búsqueda si falla `ytInitialData`.
- Carpeta `tests/` con fixtures y un script Node sin librerías que corra los parsers (junto al `tests/ambient_smoke.js` que ya existe, que sí usa `jsdom` y `@napi-rs/canvas` como dependencias de desarrollo).
- Lista de verificación manual del ciclo de vida (navegar entre páginas, F5 con audio sonando y en pausa, volver a reproducir, abrir/cerrar Modo Continuo, escribir en el buscador con un video de YouTube reproduciéndose) para repetirla antes de cada release.
(Subordinada a la Etapa 10: si migramos a API oficial, aplicá caché y errores a la nueva capa.)

### Etapa 6 — Separar el código en módulos (overlay.js ~3250 líneas, ambient_engine.js ~1800, yt_frame_bridge.js ~600)
Regla: ningún archivo > ~500 líneas, una responsabilidad por archivo, sin bundler (content scripts cargados en orden, API compartida por `globalThis.VYP`), sin cambios funcionales. Mostrame el plan y esperá mi OK. Actualizá `manifest.json` y `manifest.firefox.json`. **No empezar antes de cerrar la Etapa 3.6** (no mezclar un refactor con la caza de bugs).

**Arquitectura objetivo del Ambient Light** (propuesta, a confirmar con Lau) — carpeta `src/content/ambient/`:
- `ambient_params.js` (~40 líneas): todos los números "mágicos" en un objeto congelado `VYP.ambient.params` (`GLOW_LAYERS`, `GLOW_ASPECT_BLEND`, `GLOW_CANVAS_PX`, `SCREEN_VIDEO_SCALE`, `SCREEN_ASPECT_BLEND`, `LUT_SIZE`, `MAX_SAMPLES`, umbrales de corte de escena y de modo estático, tau del suavizado). Un solo lugar para afinar el look.
- `ambient_color.js` (~110): `clamp`, `smoothstep`, `rgba`, `rgbToOklab`, `oklchToRgb`, tabla sRGB→lineal. Código puro, testeable en Node.
- `ambient_css.js` (~90): `maskStops()`, `gradeFilter()` y la textura de dither (`getDitherDataUrl`).
- `ambient_dom.js` (~250): `mount()`/`destroy()`; crea el árbol (container, veil, screenCanvas, ditherEl, spillEl, rotor, glowCanvas, rimEl, sweepEl, glowDitherEl, frameEl) y devuelve las referencias. Sin lógica de pintado.
- `ambient_layout.js` (~180): geometría → tamaños y posiciones, visibilidad y opacidades por modo y capa, mezcla del contenedor (hoy `_layout`, `_applyStyles`, `_setVisible`).
- `ambient_perf.js` (~90): calidad adaptativa (costo de pintado EWMA, `_adaptiveScale`, modo estático) y `getPerfStats()`.
- `scene_analysis.js` (~280): análisis por sectores en OKLab (`_analyze`, `_grade`), cortes de escena y suavizado temporal de colores (`_commitColors`), derrame y color dominante. Lo usan los dos renderers (rim, sobre, cortes).
- `ambient_accents.js` (~70): rim, tinte del barrido, derrame en el sobre y marco (`_paintRim`, `_paintSweepTint`, `_paintSpill`, `_paintFrame`); iguales en ambos modos.
- `renderer_video.js` (~280): proyección de video (`smoothCanvas`, mezcla temporal, `_paintGlow`, `_paintScreenVideo`, máscaras y filtros).
- `renderer_sectors.js` (~260): modo clásico (mapas radiales, LUT, `_paintField`, `_paintScreen`, `_buildScreenMap` de sectores).
- `ambient_engine.js` (~280): sólo orquestación: API pública (`updateConfig`, `setGeometry`, `setActive`, `setHidden`, `setPlayback`, `setDiscAngle`, `ingestFrame`, `ingestRelayFrame`, `reset`, `destroy`), loop de `requestAnimationFrame` (fade, barrido) y elección del renderer según `lightSource`.
- **Contrato de renderer** (la misma idea que `Projector2d`/`ProjectorWebGL` en Ambient light for YouTube: interfaz común y el orquestador elige uno): `mount(dom, state)`, `layout()`, `applyStyles()`, `ingest(frame, analysis)`, `paint()`, `reset()`, `destroy()`. Así desaparecen los `if (this._useVideo())` repartidos por el motor y un tercer renderer (por ejemplo WebGL) no toca al resto.
- **Estado compartido:** `state = { config, geometry, haloRadius, analysis: { current, dominantRgb, spillRgb, meanL, lastWasCut } }`; lo posee el engine y lo pasa por referencia.
- **Dependencias sólo hacia abajo, sin ciclos:** `params`/`color`/`css` → `dom`/`layout`/`perf`/`scene_analysis`/`accents` → `renderer_*` → `engine` → `overlay`.
- **Orden de carga (content scripts):** `browser_polyfill`, `constants`, `storage`, `ambient_params`, `ambient_color`, `ambient_css`, `ambient_dom`, `ambient_layout`, `ambient_perf`, `scene_analysis`, `ambient_accents`, `renderer_sectors`, `renderer_video`, `ambient_engine`, y después los módulos del overlay. Cada archivo es una IIFE con `'use strict'` que exporta en `globalThis.VYP.ambient.<nombre>`.
- **Qué copiar y qué no de Ambient light for YouTube:** su `ambientlight.js` (~4000 líneas) es justo lo que no queremos repetir. Sí conviene imitar la separación de proyectores con interfaz común (`projector-2d`/`projector-webgl` ↔ `renderer_*`), la sombra/máscara aislada (`projector-shadow.js` ↔ `maskStops`), el análisis aparte (`bar-detection.js` ↔ captura del bridge) y las estadísticas aparte (`stats.js` ↔ `ambient_perf.js`).

**Overlay** (`src/content/overlay/`): `overlay_ui.js` (DOM del disco, sobre y barra), `overlay_player.js` (iframe, pista actual, estado), `overlay_queue.js`, `overlay_panels.js` (búsqueda y playlists), `overlay_panel_ambient.js` (panel de Ambient, ~200 líneas hoy dentro de `overlay.js`), `overlay_sleep_stow.js` (temporizador y disco guardado), `overlay_bridge_link.js` (postMessage con el iframe y reclamo de audio), `overlay_main.js` (clase principal e inicio).

**Bridge** (opcional, sólo si crece): `src/content/bridge/` con `bridge_capture.js` (muestreo en dos pasos, `requestVideoFrameCallback`, barras negras, relay; ~250), `bridge_player.js` (localizar el `<video>`, comandos, errores de embed, estado) y `bridge_main.js` (init y mensajería con el host).

**Orden de trabajo (un commit por paso; probar cada uno con `tests/ambient_smoke.js` —actualizando su lista `FILES` al mismo orden que el manifest— y con la prueba manual):** 6a extraer `params`/`color`/`css`; 6b `perf` y `scene_analysis`; 6c `dom` y `layout`; 6d `accents` + interfaz de renderers (`renderer_sectors`, `renderer_video`); 6e adelgazar `ambient_engine.js` y actualizar los manifests; 6f separar `overlay.js`; 6g (opcional) separar el bridge.

### Etapa 7 — Funciones nuevas (un commit lógico por cada una; los ítems l, m y n conviene hacerlos después de la Etapa 6)
a) Looks del ambient compartibles: guardar con nombre y exportar/importar como código corto (base64 validado y sanitizado). El esquema ya incluye `lightSource` (`'video'`/`'sectors'`), fps hasta 60 y las resoluciones 96×54/160×90/224×126: validar y sanitizar todos esos campos (rangos de `LIMITS`) y versionar el formato del código para poder migrarlo.
b) Cola: reordenar por arrastre, quitar temas, guardar/cargar colas con nombre (el bug 6 de la cola se corrige antes, en la Etapa 3.6; acá va la mejora de producto).
c) Recordar la posición por tema (últimos ~50 videos).
d) Exportar/importar ajustes, ambient y colas en JSON, validando y sanitizando.
e) Página de opciones (`options_ui`) con todos los ajustes, tema, atajos y comportamiento del disco guardado.
f) Siguiente/Anterior en los controles multimedia del Modo Continuo, pasando el comando por el service worker al overlay de la pestaña activa.
g) Atajos configurables vía `commands` del manifest: guardar/sacar disco, ambient, temporizador, play/pausa.
h) Cruce suave (crossfade) de carátula/miniatura entre temas.
i) Opción "pausa inteligente": pausar al cambiar de pestaña o minimizar y retomar al volver (apagada por defecto).
j) Modo barra/píldora como tercera forma de visualización (disco, sobre, píldora), con tamaño y redondez ajustables.
k) Crujido de vinilo opcional SINTETIZADO con Web Audio (sin muestras de terceros, por derechos), con niveles de desgaste y volumen propio. Verificá que sea viable junto al iframe y, si no, proponé alternativa.
l) **Vinilo movible a cualquier lugar de la pantalla.** Hoy el vinilo está anclado al borde derecho y sólo se mueve en vertical (`settings.vinylSideY`, 12–88 %, con el `dragHandle` del sobre y flechas arriba/abajo; el popup tiene "Centrar vinilo"). Propuesta: reemplazarlo por `settings.vinylPos` (porcentaje o píxeles relativos al viewport, con migración desde `vinylSideY`), arrastre libre con Pointer Events (`setPointerCapture`, soporte táctil), teclado (flechas, Shift para paso grande), límites para que nunca quede fuera de pantalla (también tras redimensionar la ventana o cambiar el zoom), y que el sobre se abra hacia el lado con espacio (si el disco está cerca del borde derecho el sobre sale a la izquierda y viceversa). Mover junto con la posición: geometría del ambient (`setGeometry` ya recibe `centerX`/`centerY`), paneles (playlists/búsqueda/ambient) y tooltips para que no se corten, brazo, temporizador, modo pantalla completa (`autoHideOnFullscreen`) y el botón del popup ("Restablecer posición"). Decidir con Lau si la posición es global o por sitio. Hacer esta etapa después de la Etapa 6 (separar `overlay.js`), y revisar junto con el bug 7.
m) **Personalización avanzada del Ambient Light.** Hoy el panel tiene modo, fuente de luz, presets, intensidad, radio, acople a la rotación, capas, fps, resolución, suavizado, anti-parpadeo, recorte de barras, dither, luces apagadas, blur, brillo, saturación y contraste. Agregar (todo validado con rangos de `LIMITS` y guardado en `ambientConfig`): forma de la caída del halo (exponente de la máscara, hoy 1,35) y alcance (escala de `GLOW_LAYERS`); mezcla aditiva / normal / automática (ligado al bug 4 de fondos blancos); tinte o color fijo opcional y "vibrance"; sensibilidad a cortes de escena; modo ahorro automático y tope de fps (60); presets propios con nombre y botón "Restablecer"; panel con secciones "Básico" y "Avanzado" y vista previa en vivo; persistencia por modo. Inspirarse en las opciones de Ambient light for YouTube (spread, edge, curva de caída, bloom, vibrance, frame blending) sin copiar su código. Textos listos para i18n (Etapa 9) y compatible con el código corto de la 7a.
n) **Imágenes propias en el vinilo y el sobre.** Pedido de Lau: poner imagen/GIF/video descargado en la PC o desde una URL de Imgur. **Antes de implementar, preguntar:** (1) ¿la imagen reemplaza al video dentro del disco, es la etiqueta central del disco, o sólo se ve cuando el disco está guardado o no hay video?; (2) ¿en el sobre es fondo o carátula?; (3) ¿qué formatos y tamaños máximos? Diseño propuesto: carga con `<input type="file">` desde el popup o la futura página de opciones; guardado local en IndexedDB (no `storage.local`, tope de 10 MB) con límites (p. ej. imagen/GIF ≤ 5 MB, video ≤ 15 MB y duración corta), verificación del tipo real por firma de bytes (no sólo la extensión), **sin SVG** (riesgo de scripts), reducción de resolución y pausa con `prefers-reduced-motion` y cuando la pestaña no está visible. **URL de Imgur:** aceptar sólo `https://i.imgur.com/...` (o enlaces directos a imagen), descargar **desde el service worker** (no inyectar nunca la URL en la página), validar `Content-Type`/tamaño/firma, guardar una copia local y no volver a pedirla; evaluar si hace falta un permiso de host o alcanza con CORS (hoy el manifest no tiene `imgur.com`); revisar los términos y la disponibilidad de Imgur (alternativa: aceptar cualquier URL https de imagen directa con las mismas validaciones, o sólo archivos locales). **Problema técnico a resolver:** el overlay se inyecta en páginas ajenas y la CSP de la página (`img-src`, `media-src`) puede bloquear `blob:`, `data:` o URLs remotas; mitigaciones: dibujar en `<canvas>` a partir de `ImageBitmap` (`createImageBitmap(blob)` no está sujeto a la CSP), usar `ImageDecoder` para GIF y dejar el video como segunda fase con una prueba en páginas con CSP estricta (p. ej. GitHub). **Cumplimiento (ver "Revisión de políticas"):** el contenido es del usuario y queda local (no se comparte ni sube; los looks compartibles de la 7a **no** incluyen imágenes); la política de privacidad debe aclarar que una URL de Imgur implica una petición a un tercero (expone la IP del usuario a Imgur); no incluir imágenes con copyright en la extensión; incluir aviso "usá sólo contenido sobre el que tengas derechos"; declarar el tratamiento en `data_collection_permissions` (Firefox) y en el formulario de prácticas de datos (Chrome); permisos mínimos y justificados; nada de código remoto. Además revisar que mostrar contenido propio encima del reproductor no choque con la regla de YouTube sobre overlays y modificación del reproductor (Etapa 10b).

### Etapa 8 — Tema Lain completo
- Aplicarlo también a `player.html` (Modo Continuo), al brazo, al mini disco y a los paneles de Ambient.
- Preset de ambient "Wired" (cian/rojo sobre negro, scanlines tenues, Cine con coupling bajo), definido para la fuente de video: con la proyección el color sale del video real, así que "Wired" tiene que lograrse con filtros (saturación/contraste/tinte) y no con una paleta fija; tener en cuenta el tope de acople de 0,35 y la mezcla `screen` (y lo que resuelva la Etapa 3.6 para fondos claros).
- Sin artwork, logos ni capturas de la serie: sólo paleta, tipografía y efectos propios.
- Rendimiento: nada de blur costoso ni animaciones sin `prefers-reduced-motion`.

### Etapa 9 — Internacionalización
Textos a `_locales/es` y `_locales/en` con `chrome.i18n` (polyfill para Firefox), español por defecto, `default_locale` y textos del manifest actualizados. Incluir los textos nuevos de la Etapa 3.5: selector "Fuente de luz", `AMBIENT_LIGHT_SOURCES` y las etiquetas de `AMBIENT_RESOLUTIONS` en `constants.js`, que hoy están hardcodeadas en español.

## Etapas de publicación

### Etapa 10 — Versión apta para tiendas (cumplimiento)
Primero hacé una auditoría breve y mostrámela:
- Qué hace hoy `yt_api.js` (lee HTML de YouTube, usa `INNERTUBE_API_KEY` y cookies del usuario) y por qué eso es riesgoso para las políticas de las tiendas y los términos de YouTube.
- Qué permisos y `host_permissions` tiene el manifest y cuáles se pueden recortar o volver opcionales (`optional_host_permissions`), y qué content scripts corren en todas las webs.
- Hallazgos ya detectados en `manifest.json` y `rules/dnr_youtube.json` (a confirmar en la auditoría): el overlay corre en `<all_urls>` (revisión de tiendas); `web_accessible_resources` expone `src/popout/*` y `overlay.css` a todas las webs; las reglas DNR 2 y 3 fijan `Referer: https://vinyl-player.app/` para **todo** sub_frame hacia `youtube.com/embed/` y `youtube-nocookie.com/embed/` en cualquier pestaña (también los videos incrustados de otras webs y el uso normal de YouTube), y la regla 1 fija `Origin`/`Referer` en **todo** `xmlhttprequest` a `youtube.com/youtubei/`. Ideas: acotar las reglas 2 y 3 a nuestros iframes agregando un parámetro marcador a la URL del embed (p. ej. `&vyp=1`) y filtrando por él en `urlFilter`; acotar la regla 1 a las peticiones del service worker con `initiatorDomains` (id de la extensión); `vinyl-player.app` debería ser un dominio que Lau controle o documentarse como placeholder; evaluar si `tabs` y `windows` se pueden reducir.
Después proponeme dos variantes y esperá mi elección:
 A) "Store build": búsqueda y playlists con YouTube Data API v3 + OAuth (`identity`), reproducción con la IFrame Player API, y/o entrada por pegado de links de video/playlist. Sin scraping ni claves internas.
 B) "Portfolio build": el comportamiento actual, claramente marcado como uso personal/educativo y no apto para tienda.
Implementá la que elija, manteniendo la otra en una rama o carpeta separada si es viable. Reglas: sin saltar anuncios, sin eludir restricción de edad, sin código remoto, permisos mínimos y justificados uno por uno.

### Etapa 10b — Cumplimiento con las políticas de YouTube (riesgo de producto; hacer junto con la Etapa 10)
Auditoría breve, a mostrar a Lau antes de publicar, sobre lo detectado en la "Revisión de políticas": (1) reproducción en segundo plano (la Etapa 3.7 ya quedó resuelta con la opción D; falta revisar el Modo Continuo, sobre todo con la ventana minimizada); (2) modificación del reproductor: recorte circular, `controls=0`, overlays y posibles imágenes propias encima; (3) tamaño mínimo del reproductor incrustado (200×200 px) frente a un disco de 180 px: **el propio reproductor informó un viewport de 320×180 (`view=…:320:180`) y visibilidad 0 (`vis=…:0`) en el log del 22/12/2026**, o sea que la altura queda por debajo de 200 px y YouTube lo considera no visible (iframe recortado/oculto); revisar el tamaño real del iframe y cómo se recorta; (4) identificación del cliente por `Referer` (reemplazar `vinyl-player.app` por un dominio real y documentarlo); (5) condiciones de autoplay (visibilidad > 50 %, un solo reproductor autoplay); (6) política de privacidad y aviso de uso de YouTube API Services con el enlace a la política de Google; (7) verificación "Made for Kids" antes de incrustar (hoy no se usa la Data API: ver variante A de la Etapa 10); (8) uso de `youtubei`/`INNERTUBE_API_KEY` y cookies. Proponer mitigaciones y qué consultar a YouTube (API Compliance Audit) antes de cualquier ingreso económico. No tomar estas notas como asesoramiento legal.

### Etapa 11 — Identidad y marca
- Proponeme 5 nombres que no usen la marca YouTube ni sugieran afiliación (p. ej. "Vinyl Player") y esperá mi elección.
- Revisá íconos y recursos: sin logos de YouTube/Google, sin material con copyright. Actualizá manifest, popup, textos y README.
- Aviso en README, ficha y popup, al estilo de la competencia: "Extensión no oficial. No afiliada a YouTube ni a Google. YouTube es marca de Google LLC."

### Etapa 12 — Privacidad y documentos
Redactá, en español e inglés, adaptado a lo que la extensión realmente hace:
- Política de privacidad (qué se guarda localmente, qué no se envía a servidores, qué datos de la cuenta se leen si hay OAuth). Aclarar que el bridge toma frames reducidos del video (hasta 224×126) únicamente para calcular el Ambient Light, que se procesan en el navegador y no se guardan ni se envían a ningún servidor.
- Justificación de permisos (texto por permiso, para el formulario de la tienda).
- Para Firefox: declaración de `data_collection_permissions` del manifest, coherente con la política.
- LICENSE (MIT, salvo que te pida otra) y archivo de avisos/atribuciones para tipografías o recursos de terceros.

### Etapa 13 — Portfolio (GitHub)
- README con: descripción corta, GIFs/capturas pensadas (disco girando con el brazo, ambient Cine, disco entrando al sobre, tema Lain, popup, temporizador), instalación en modo desarrollador (Chrome y Firefox), arquitectura, decisiones técnicas (MV3, sincronización multi-pestaña, Ambient Light por proyección del frame real —capas escaladas + blur/máscara por CSS— con análisis por sectores en OKLab para el rim y los cortes de escena, Media Session, arquitectura modular sin bundler) y aviso de no afiliación.
- Sección "En qué nos diferenciamos" basada en el posicionamiento de arriba, con las capturas del ambient hechas con el modo de proyección de video y la comparación con Ambient light for YouTube (qué técnica comparten y qué es propio: luz que sale de un disco, rotación acoplada, sobre con derrame).
- `docs/` con diagrama de arquitectura (mermaid) y guion de capturas.
- CONTRIBUTING/roadmap breve, `.gitignore` y limpieza de rutas o datos personales.
- Lista de "qué mostraría en una entrevista" con 5 puntos técnicos.

### Etapa 14 — Empaquetado y ficha de tienda
- Script Node simple (sin dependencias) que arme los ZIP de Chrome y Firefox desde `src/`, con manifest ajustado por navegador (service worker vs background scripts, `browser_specific_settings` para Firefox).
- Checklist previo a subir: versión, íconos 16/32/48/128, capturas 1280x800, textos de ficha en es/en, categoría, política de privacidad, justificación de permisos, pruebas manuales finales (incluyendo página con fondo blanco, navegación entre páginas, F5 con audio sonando y `node tests/ambient_smoke.js`).
- Texto de ficha honesto: sin prometer saltar anuncios ni restricciones.
- Plan de publicación: primero Firefox AMO, luego Chrome Web Store (registro de desarrollador con pago único) y qué esperar de la revisión.

### Etapa 15 — Monetización (sólo después de lanzar y si hay tracción) — PEDIDO DE LAU: pensar cómo
Primero leer la "Revisión de políticas" y la Etapa 10b: antes de cobrar o poner anuncios hay que aclarar la situación con YouTube (los términos hablan de aprobación de comercialización y exigen aprobación previa para anuncios dentro del reproductor). Propuesta de camino, de menor a mayor riesgo, para presentar a Lau y esperar su elección:
- **A) Donaciones voluntarias, sin bloquear funciones (recomendada para empezar):** enlace discreto en el popup, la ficha de tienda y el README a una plataforma de aportes (Cafecito o Mercado Pago —comunes en Argentina—, Ko-fi, Buy Me a Coffee, GitHub Sponsors o Patreon). Sin recordatorios molestos ni ventanas emergentes, sin recolectar datos, y activable recién cuando haya uso real (p. ej. cientos de usuarios activos y reseñas). Revisar la política vigente de cada tienda sobre enlaces de donación en la ficha y el producto.
- **B) Freemium "Pro" cosmético (después de A, si hay demanda y claridad con YouTube):** núcleo gratis (reproducir, cola, ambient básico) y extras de personalización (imágenes propias 7n, presets avanzados 7m, temas extra) por pago único o suscripción. Requiere proveedor de pagos externo (Chrome ya no ofrece pagos propios; verificar), un sistema de licencias (idealmente una clave firmada que se valida sin servidor para no enviar datos), declarar en AMO que hay funciones de pago, actualizar la política de privacidad y `data_collection_permissions`, y resolver antes la aprobación de comercialización de YouTube.
- **C) No recomendado:** anuncios dentro de la extensión o del reproductor, afiliados (reglas estrictas de Chrome Web Store) y vender datos.
- **D) Valor indirecto:** el proyecto como portfolio (Etapa 13), patrocinio de la comunidad y ofertas laborales; no depende de las políticas de pago.
- Aspectos administrativos si hay ingresos (monotributo/facturación, comisiones del proveedor, impuestos): consultar con un contador.

## Formato de entrega de cada etapa
1. Resumen (3-5 líneas).
2. Archivos completos modificados/nuevos.
3. Pasos de prueba manual.
4. Riesgos y cosas que no pudiste verificar.
5. Preguntame si seguimos con la siguiente etapa.

Antes de arrancar la Etapa 4 (Brazo y temporizador: pulido), confirmame el estado de los archivos actuales. Las Etapas 1, 2, 3, 3.5, 3.6 (bugs 1–7, mezcla manual del ambient y tolerancia de 60 fps) y 3.7 (opción D) ya están implementadas y confirmadas por Lau. Recordá no tocar `LIMITS.maxFps: 60` en `constants.js`.
```
