(() => {
  'use strict';

  // Seguimiento de rendimiento adaptativo (EWMA) y modo estático del Ambient Light (Etapa 6b).
  function createPerfTracker({ onScaleChange } = {}) {
    const state = {
      paintCostMs: 0,
      perfSamples: 0,
      perfMaxMs: 0,
      adaptiveScale: 1,
      lastAdaptiveAdjust: 0
    };

    function record(ms) {
      state.perfSamples += 1;
      if (ms > state.perfMaxMs) state.perfMaxMs = ms;
      state.paintCostMs = state.perfSamples === 1
        ? ms
        : state.paintCostMs * 0.85 + ms * 0.15;

      const now = performance.now();
      if (now - state.lastAdaptiveAdjust < 1500) return state.adaptiveScale;

      let changed = false;
      if (state.paintCostMs > 12 && state.adaptiveScale > 0.5) {
        state.adaptiveScale = Math.max(0.5, state.adaptiveScale - 0.15);
        state.lastAdaptiveAdjust = now;
        changed = true;
      } else if (state.paintCostMs < 5 && state.adaptiveScale < 1) {
        state.adaptiveScale = Math.min(1, state.adaptiveScale + 0.1);
        state.lastAdaptiveAdjust = now;
        changed = true;
      }
      if (changed && typeof onScaleChange === 'function') {
        onScaleChange(state.adaptiveScale);
      }
      return state.adaptiveScale;
    }

    function getStats(extra = {}) {
      return {
        avgPaintMs: Number(state.paintCostMs.toFixed(2)),
        maxPaintMs: Number(state.perfMaxMs.toFixed(2)),
        samples: state.perfSamples,
        adaptiveScale: Number(state.adaptiveScale.toFixed(2)),
        ...extra
      };
    }

    function reset() {
      state.paintCostMs = 0;
      state.perfSamples = 0;
      state.perfMaxMs = 0;
      state.adaptiveScale = 1;
      state.lastAdaptiveAdjust = 0;
    }

    return {
      state,
      record,
      getStats,
      reset
    };
  }

  globalThis.VYP = globalThis.VYP || {};
  globalThis.VYP.ambient = globalThis.VYP.ambient || {};
  globalThis.VYP.ambient.perf = { createPerfTracker };
})();
