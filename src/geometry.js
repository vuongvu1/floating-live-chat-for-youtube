// Pure rect math for the floating chat overlay. Rects are {x, y, w, h}.
(() => {
  const MIN_W = 280;
  const MIN_H = 240;
  const DEFAULT_W = 360;
  const DEFAULT_H_RATIO = 0.7;
  const RIGHT_MARGIN = 24;

  const round = (r) => ({ x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) });

  function defaultRect(vw, vh) {
    const w = Math.min(DEFAULT_W, vw);
    const h = Math.round(DEFAULT_H_RATIO * vh);
    return round({ x: Math.max(0, vw - w - RIGHT_MARGIN), y: (vh - h) / 2, w, h });
  }

  function clampRect(rect, vw, vh) {
    const w = Math.min(Math.max(rect.w, MIN_W), vw);
    const h = Math.min(Math.max(rect.h, MIN_H), vh);
    const x = Math.min(Math.max(rect.x, 0), vw - w);
    const y = Math.min(Math.max(rect.y, 0), vh - h);
    return round({ x, y, w, h });
  }

  const toFractions = (r, vw, vh) => ({ x: r.x / vw, y: r.y / vh, w: r.w / vw, h: r.h / vh });

  const fromFractions = (f, vw, vh) => clampRect({ x: f.x * vw, y: f.y * vh, w: f.w * vw, h: f.h * vh }, vw, vh);

  // Opposite edge stays fixed; min size honored. Viewport clamping is the caller's job.
  function resizeRect(start, edge, dx, dy) {
    let { x, y, w, h } = start;
    if (edge.includes('e')) w = Math.max(MIN_W, start.w + dx);
    if (edge.includes('s')) h = Math.max(MIN_H, start.h + dy);
    if (edge.includes('w')) {
      w = Math.max(MIN_W, start.w - dx);
      x = start.x + start.w - w;
    }
    if (edge.includes('n')) {
      h = Math.max(MIN_H, start.h - dy);
      y = start.y + start.h - h;
    }
    return round({ x, y, w, h });
  }

  globalThis.YFCGeometry = { MIN_W, MIN_H, defaultRect, clampRect, toFractions, fromFractions, resizeRect };
})();
