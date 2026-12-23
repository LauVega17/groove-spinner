// Prueba de humo del Ambient Light (sin navegador): carga el motor en jsdom con un canvas real,
// le manda frames sintéticos en todas las combinaciones fuente de luz × modo y verifica que
// no haya errores y que la proyección de video pinte píxeles.
//
// Uso (una sola vez, dentro de /tests):  npm init -y && npm i jsdom @napi-rs/canvas
//        luego:                          node tests/ambient_smoke.js
//
// IMPORTANTE (Etapa 6): al separar ambient_engine.js en módulos, actualizar la lista FILES
// con el MISMO orden de carga que el manifest.
'use strict';
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { ImageData } = require('@napi-rs/canvas');

const SRC = path.join(__dirname, '..', 'src');
const FILES = [
  'shared/constants.js',
  'content/ambient/ambient_params.js',
  'content/ambient/ambient_color.js',
  'content/ambient/ambient_css.js',
  'content/ambient/ambient_perf.js',
  'content/ambient_engine.js'
];

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', {
  pretendToBeVisual: true,
  runScripts: 'outside-only',
  url: 'https://example.com/'
});
const w = dom.window;
w.ImageData = ImageData;
w.innerWidth = 1280;
w.innerHeight = 720;
const errors = [];
w.addEventListener('error', (e) => errors.push(e.message));
for (const f of FILES) w.eval(fs.readFileSync(path.join(SRC, f), 'utf8'));

const { AmbientEngine, constants } = w.VYP;
const W = 160;
const H = 90;

// Escena sintética: cielo azul a la izquierda, "explosión" naranja arriba a la derecha, piso oscuro.
function makeFrame() {
  const buf = new w.Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y += 1) {
    for (let x = 0; x < W; x += 1) {
      const i = (y * W + x) * 4;
      const u = x / W;
      const v = y / H;
      let r = 20 + 40 * (1 - u);
      let g = 60 + 80 * (1 - u);
      let b = 140 + 90 * (1 - u);
      const e = Math.max(0, 1 - Math.hypot(u - 0.78, v - 0.28) / 0.3);
      r += 235 * e;
      g += 150 * e * e;
      b += 20 * e;
      if (v > 0.72) { r *= 0.25; g *= 0.25; b *= 0.3; }
      buf[i] = Math.min(255, r);
      buf[i + 1] = Math.min(255, g);
      buf[i + 2] = Math.min(255, b);
      buf[i + 3] = 255;
    }
  }
  return buf;
}

const countPainted = (canvas) => {
  if (!canvas) return 0;
  const d = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 0) n += 1;
  return n;
};

let failed = 0;
const check = (ok, msg) => {
  if (!ok) failed += 1;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${msg}`);
};

const eng = new AmbientEngine();
eng.updateConfig({ ...constants.DEFAULT_AMBIENT_CONFIG });
eng.setGeometry({ centerX: 1280 - 94, centerY: 360, discSize: 180, zoom: 1.1, sleeveRect: null });
eng.setPlayback({ paused: false, rate: 1 });

for (const source of ['video', 'sectors']) {
  for (const mode of ['vinyl-halo', 'overlay-screen', 'cinema-veil', 'frame-glow']) {
    eng.updateConfig({ ...constants.DEFAULT_AMBIENT_CONFIG, mode, lightSource: source });
    eng.reset();
    eng.setActive(true);
    for (let k = 0; k < 6; k += 1) {
      eng.ingestFrame({ width: W, height: H, buffer: makeFrame().buffer, cropRect: { sx: 0, sy: 0, sw: 1, sh: 1 } });
    }
    const tag = `${source}/${mode}`;
    if (source === 'video') {
      const glowExpected = mode !== 'frame-glow';
      const screenExpected = mode !== 'vinyl-halo';
      check(!glowExpected || countPainted(eng.glowCanvas) > 0, `${tag}: halo pintado`);
      check(!screenExpected || countPainted(eng.screenCanvas) > 0, `${tag}: campo de pantalla pintado`);
      check(
        eng.container.style.mixBlendMode === (mode === 'cinema-veil' ? 'normal' : 'screen'),
        `${tag}: mezcla del contenedor (${eng.container.style.mixBlendMode})`
      );
    } else {
      check(eng.glowCanvas.style.display === 'none', `${tag}: sin halo de video`);
    }
  }
}

// Relay del Modo Continuo (frame 32×18).
eng.updateConfig({ ...constants.DEFAULT_AMBIENT_CONFIG, mode: 'vinyl-halo', lightSource: 'video' });
eng.reset();
eng.setActive(true);
const rc = eng.relayCanvas.getContext('2d');
rc.fillStyle = '#c33';
rc.fillRect(0, 0, 32, 18);
eng.relayImage = eng.relayCanvas;
eng._ingestRelayPixels();
check(eng.hasVideoFrame === true, 'relay (Modo Continuo) alimenta la proyección');

// reset() debe descartar el frame acumulado (sin colores viejos al cambiar de pestaña/tema).
eng.reset();
check(eng.hasVideoFrame === false, 'reset() descarta el frame acumulado');

check(errors.length === 0, `sin errores de ejecución (${errors.length})`);
eng.destroy();
console.log(failed ? `\n${failed} chequeo(s) fallaron` : '\nTodo OK');
process.exit(failed ? 1 : 0);
