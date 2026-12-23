(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const RING_RADIUS = 48;

  // Parámetros centralizados del motor Ambient Light (Etapa 6a).
  // Un solo lugar para afinar el look sin tocar la lógica de pintado.
  const params = Object.freeze({
    TAU,
    LUT_SIZE: 1024, // muestras angulares por vuelta (potencia de 2)
    MAX_SAMPLES: 1200, // píxeles analizados por frame
    RING_RADIUS,
    RING_CIRC: TAU * RING_RADIUS,
    // Proyección de video (Etapa 3.5)
    GLOW_LAYERS: Object.freeze([3.4, 2.4, 1.7, 1.2]),
    GLOW_ASPECT_BLEND: 0.5,
    GLOW_CANVAS_PX: 176,
    SCREEN_VIDEO_SCALE: 1.9,
    SCREEN_ASPECT_BLEND: 0.65,
    NO_CROP: Object.freeze({ sx: 0, sy: 0, sw: 1, sh: 1 })
  });

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.ambient = globalThis.VYP.ambient || {};
  globalThis.VYP.ambient.params = params;
})();
