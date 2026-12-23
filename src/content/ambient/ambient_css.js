(() => {
  'use strict';

  // Helpers de máscaras CSS y textura estática de dithering (Etapa 6a).
  let cachedDitherUrl = null;

  function maskStops(fn, steps) {
    const parts = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = i / steps;
      const a = Math.min(1, Math.max(0, fn(t)));
      parts.push(`rgba(0,0,0,${a.toFixed(3)}) ${(t * 100).toFixed(1)}%`);
    }
    return parts.join(',');
  }

  function getDitherDataUrl() {
    if (cachedDitherUrl) return cachedDitherUrl;
    try {
      const size = 128;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const ctx = c.getContext('2d');
      const img = ctx.createImageData(size, size);
      const d = img.data;
      // PRNG determinista rápido (xorshift32) para ruido uniforme sin patrones.
      let seed = 0x9e3779b9;
      for (let i = 0; i < d.length; i += 4) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const v = (seed >>> 0) & 255;
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
        d[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      cachedDitherUrl = c.toDataURL('image/png');
      return cachedDitherUrl;
    } catch {
      return null;
    }
  }

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.ambient = globalThis.VYP.ambient || {};
  globalThis.VYP.ambient.css = {
    maskStops,
    getDitherDataUrl
  };
})();
