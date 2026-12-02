// Persisted overlay settings in chrome.storage.local under one key.
(() => {
  const STORAGE_KEY = 'yfc';
  const DEFAULTS = Object.freeze({ opacity: 1, rect: null, wasFloating: false });

  const isFrac = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;

  function normalizeSettings(raw) {
    const r = raw && typeof raw === 'object' ? raw : {};
    const opacity = typeof r.opacity === 'number' && Number.isFinite(r.opacity)
      ? Math.min(1, Math.max(0.2, r.opacity))
      : DEFAULTS.opacity;
    const q = r.rect;
    const rect = q && typeof q === 'object' && [q.x, q.y, q.w, q.h].every(isFrac) && q.w > 0 && q.h > 0
      ? { x: q.x, y: q.y, w: q.w, h: q.h }
      : null;
    return { opacity, rect, wasFloating: r.wasFloating === true };
  }

  async function loadSettings() {
    const got = await chrome.storage.local.get(STORAGE_KEY);
    return normalizeSettings(got[STORAGE_KEY]);
  }

  async function saveSettings(patch) {
    const next = normalizeSettings({ ...(await loadSettings()), ...patch });
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  }

  globalThis.YFCSettings = { STORAGE_KEY, DEFAULTS, normalizeSettings, loadSettings, saveSettings };
})();
