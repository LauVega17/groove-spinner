# Checklist manual de ciclo de vida (antes de cada release)

Repetir estos pasos en Chrome y Firefox con la extensión recargada desde cero.

## 1. Tests automáticos
- [ ] `node tests/parsers.test.mjs` — todos los tests `PASS`.
- [ ] `node tests/ambient_smoke.js` — sin errores en las combinaciones de fuente × modo.

## 2. Ciclo de vida entre páginas y recargas (Etapa 3.6 + 3.7 opción D)
- [ ] Con música sonando en la pestaña A, presionar **F5**:
  - La UI vuelve **pausada** (sin autoplay inesperado), con el mismo tema y posición aproximada.
  - Un **primer clic** en play reanuda la reproducción sin desfasaje.
- [ ] Con música **en pausa**, presionar **F5**: permanece pausada y reproduce al primer clic.
- [ ] Navegar a otra página desde la pestaña A con música sonando:
  - El audio se detiene de forma limpia y la página nueva queda pausada y lista para un clic.
- [ ] Cerrar la pestaña dueña con música sonando:
  - Ninguna otra pestaña empieza a sonar sola ni se abre Modo Continuo.
  - La pestaña siguiente muestra el tema y la posición guardada en estado pausado.
- [ ] Alternar rápido entre dos pestañas (tema A y tema B): nunca suenan dos audios a la vez y el título/tiempo no parpadean.

## 3. Modo Continuo (Pop-out)
- [ ] Abrir Modo Continuo desde el sobre o popup: la música sigue sin perder volumen/shuffle.
- [ ] Cerrar la ventana pop-out con la `X`: la UI queda en estado pausado y consistente.
- [ ] Volver desde el botón de Modo Continuo al overlay embebido: retoma desde la posición actual.

## 4. Buscador, playlists y errores accionables (Etapa 3.6 + Etapa 5)
- [ ] En `youtube.com` con un video de la página reproduciéndose, escribir `"persona 4"`, `"k j l m f"` y espacios en el buscador del overlay: el video de YouTube **no** se pausa, salta ni silencia.
- [ ] Agregar un tema con **+Cola** desde la búsqueda: aparece al instante en la pestaña Cola y se actualiza el contador.
- [ ] Desconectar red (o modo Offline en DevTools) y buscar / cargar playlists: aparece error **"Sin conexión"** con botón **Reintentar**.
- [ ] Reconectar red y presionar **Reintentar**: carga resultados sin necesidad de recargar la página.

## 5. Brazo, temporizador y controles visuales (Etapa 4)
- [ ] Probar `vinylSizePx` en ~120, 180 y 260 px (en reproducción y pausa): brazo proporcionado y bien apoyado.
- [ ] Guardar y sacar el disco del sobre: el brazo se levanta y se desvanece junto al disco.
- [ ] Switch **Mostrar brazo** en el popup: oculta/muestra el brazo al instante en todas las pestañas.
- [ ] Atajo `T` y clic en la insignia `☾ ...` del sobre: cicla 15m → 30m → 60m → fin → off.
- [ ] Activar temporizador en pestaña A y mover el audio a pestaña B: la cuenta regresiva continúa en pestaña B.

## 6. Ambient Light y compatibilidad visual
- [ ] Probar Ambient Light sobre fondo oscuro (`screen`) y fondo blanco (`normal`).
- [ ] Probar los 4 modos (`vinyl-halo`, `overlay-screen`, `frame-glow`, `cinema-veil`) y ambos temas (`vinyl` / `lain`).
