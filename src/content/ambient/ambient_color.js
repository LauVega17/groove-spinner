(() => {
  'use strict';

  // Utilidades puras de color (sRGB <-> OKLab / OKLCH) extraídas en Etapa 6a.
  const clamp = (v, min, max, fallback = min) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const SRGB_TO_LIN = new Float32Array(256);
  for (let i = 0; i < 256; i += 1) {
    const s = i / 255;
    SRGB_TO_LIN[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  }

  function linToSrgb(v) {
    const x = clamp(v, 0, 1);
    return x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055;
  }

  // out = [L, a, b]
  function rgbToOklab(r, g, b, out) {
    const lr = SRGB_TO_LIN[r | 0];
    const lg = SRGB_TO_LIN[g | 0];
    const lb = SRGB_TO_LIN[b | 0];

    const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
    const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
    const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

    const l_ = Math.cbrt(l);
    const m_ = Math.cbrt(m);
    const s_ = Math.cbrt(s);

    out[0] = 0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_;
    out[1] = 1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_;
    out[2] = 0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_;
    return out;
  }

  // Devuelve [r, g, b] 0..255. Si el color sale de gamut, baja chroma en OKLCH.
  function oklchToRgb(L, C, h, out) {
    let c = Math.max(0, C);
    let r = 0;
    let g = 0;
    let b = 0;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const a = c * Math.cos(h);
      const bb = c * Math.sin(h);
      const l_ = L + 0.3963377774 * a + 0.2158037573 * bb;
      const m_ = L - 0.1055613458 * a - 0.0638541728 * bb;
      const s_ = L - 0.0894841775 * a - 1.291485548 * bb;
      const l = l_ * l_ * l_;
      const m = m_ * m_ * m_;
      const s = s_ * s_ * s_;

      const lr = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
      const lg = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
      const lb = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

      r = linToSrgb(lr) * 255;
      g = linToSrgb(lg) * 255;
      b = linToSrgb(lb) * 255;

      const inGamut =
        lr >= -0.001 && lr <= 1.001 &&
        lg >= -0.001 && lg <= 1.001 &&
        lb >= -0.001 && lb <= 1.001;
      if (inGamut) break;
      c *= 0.82;
    }
    out[0] = clamp(r, 0, 255);
    out[1] = clamp(g, 0, 255);
    out[2] = clamp(b, 0, 255);
    return out;
  }

  function smoothstep(a, b, x) {
    const t = clamp((x - a) / (b - a || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  }

  function rgba(c, alpha) {
    return `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${clamp(alpha, 0, 1).toFixed(3)})`;
  }

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.ambient = globalThis.VYP.ambient || {};
  globalThis.VYP.ambient.color = {
    clamp,
    SRGB_TO_LIN,
    linToSrgb,
    rgbToOklab,
    oklchToRgb,
    smoothstep,
    rgba
  };
})();
