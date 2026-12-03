// Persisted overlay settings in chrome.storage.local under one key.
(() => {
  const STORAGE_KEY = 'yfc';
  // Chat layout while floating, least to most chrome (order = settings slider order).
  const LAYOUTS = Object.freeze(['minimal', 'chatbox', 'full']);
  // Stepper settings (px): chat text size and the vertical gap around each message.
  const RANGES = Object.freeze({ fontSize: { min: 10, max: 24 }, spacing: { min: 0, max: 16 } });
  const DEFAULTS = Object.freeze({ opacity: 0.25, rect: null, wasFloating: true, layout: 'chatbox', textShadow: true, autoHideInput: false, fontSize: 13, spacing: 4 });

  const inRange = (n, key) => typeof n === 'number' && Number.isFinite(n)
    ? Math.min(RANGES[key].max, Math.max(RANGES[key].min, Math.round(n)))
    : DEFAULTS[key];
  const isFrac = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

  function normalizeSettings(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const opacity = typeof r.opacity === 'number' && Number.isFinite(r.opacity)
      ? Math.min(1, Math.max(0, r.opacity))
      : DEFAULTS.opacity;
    const q = r.rect;
    const rect = q && typeof q === 'object' && [q.x, q.y, q.w, q.h].every(isFrac) && q.w > 0 && q.h > 0
      ? { x: q.x, y: q.y, w: q.w, h: q.h }
      : null;
    const layout = LAYOUTS.includes(r.layout) ? r.layout : DEFAULTS.layout;
    return {
      opacity, rect, wasFloating: typeof r.wasFloating === 'boolean' ? r.wasFloating : DEFAULTS.wasFloating, layout,
      textShadow: typeof r.textShadow === 'boolean' ? r.textShadow : DEFAULTS.textShadow,
      autoHideInput: r.autoHideInput === true,
      fontSize: inRange(r.fontSize, 'fontSize'),
      spacing: inRange(r.spacing, 'spacing'),
    };
  }

  async function loadSettings() {
    const got = await chrome.storage.local.get(STORAGE_KEY);
    return normalizeSettings(got[STORAGE_KEY]);
  }

  async function saveSettings(patch) {
    const next = normalizeSettings({ ...(await loadSettings()), ...patch });
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  }

  globalThis.YFCSettings = { STORAGE_KEY, DEFAULTS, LAYOUTS, RANGES, normalizeSettings, loadSettings, saveSettings };
})();
