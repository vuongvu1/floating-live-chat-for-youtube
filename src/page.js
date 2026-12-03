// Top-frame content script.
// YouTube structure (Dec 2026): in fullscreen with chat open, ytd-watch-flexy gets
// [fullscreen][squeezeback][live-chat-present-and-expanded] and YouTube moves
// #chat-container (holding ytd-live-chat-frame > iframe#chatframe) into
// #panels-full-bleed-container, next to #player-full-bleed-container inside #full-bleed-container.
// The fullscreen element is <html>. The chat header lives inside the iframe, so the
// "float" button is injected by chat-frame.js and reaches us via postMessage.
(() => {
  const G = globalThis.YFCGeometry;
  const S = globalThis.YFCSettings;
  const ORIGIN = 'https://www.youtube.com';
  const HEADER_H = 32;
  const INSET = 6; // chat sits inside the frame by this much so edge handles stay grabbable
  const SVG_NS = 'http://www.w3.org/2000/svg';
  // Same order as YFCSettings.LAYOUTS.
  const LAYOUT_NAMES = ['Minimal', 'Chat box', 'Full'];
  const LAYOUT_TIPS = [
    'Messages only: no chat header, message box, donate or reactions',
    'Messages and the message box (with donate and reactions); no chat header',
    "YouTube's full chat, including the Top chat header",
  ];
  const ICONS = {
    dock: 'M16 20H2V4h14v16zm2-12h4V4h-4v4zm0 12h4v-4h-4v4zm0-6h4v-4h-4v4z',
    gear: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2z',
  };

  const flexy = () => document.querySelector('ytd-watch-flexy');
  const getChatContainer = () => document.querySelector('#panels-full-bleed-container #chat-container');
  const chatWindow = () => document.querySelector('#chatframe')?.contentWindow || null;
  const root = document.documentElement;

  function isFullscreenWithChat() {
    const f = flexy();
    return !!(document.fullscreenElement && f &&
      f.matches('[fullscreen][squeezeback][live-chat-present-and-expanded]') && getChatContainer());
  }

  // ---- state ----
  let settings = { ...S.DEFAULTS };
  let floating = false;
  let frac = null; // current rect as viewport fractions
  let frame = null;
  let bar = null; // drag bar + gear + dock, floats over the top of the chat
  let menu = null;
  const settingsReady = S.loadSettings().then((s) => { settings = s; }).catch(() => {});

  // ---- DOM helpers (no innerHTML: YouTube enforces Trusted Types) ----
  function el(tag, attrs = {}, children = []) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
    for (const c of children) e.append(c);
    return e;
  }
  function icon(path) {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', path);
    svg.append(p);
    return svg;
  }

  // ---- messaging with the chat iframe ----
  function postChatState() {
    const w = chatWindow();
    if (w) w.postMessage({ yfc: 'state', available: isFullscreenWithChat(), floating, layout: settings.layout, textShadow: settings.textShadow, autoHideInput: settings.autoHideInput, fontSize: settings.fontSize, spacing: settings.spacing }, ORIGIN);
  }
  // The chat frame can't see hover on our bar or the menu; tell it so its message box shows too.
  function postPeek() {
    chatWindow()?.postMessage({ yfc: 'peek', on: !!(menu || bar?.matches(':hover')) }, ORIGIN);
  }
  window.addEventListener('message', (e) => {
    if (e.origin !== ORIGIN || !e.source || e.source !== chatWindow()) return;
    const type = e.data?.yfc;
    // The chat frame (re)loads when YouTube moves it into fullscreen, possibly after the
    // watch-flexy attributes changed; re-run detection rather than only echoing state.
    if (type === 'ready') sync();
    else if (type === 'float' && isFullscreenWithChat()) float();
    else if (type === 'pointerdown') closeMenu();
  });

  // ---- geometry ----
  function applyRect(r) {
    root.style.setProperty('--yfc-x', r.x + 'px');
    root.style.setProperty('--yfc-y', r.y + 'px');
    root.style.setProperty('--yfc-w', r.w + 'px');
    root.style.setProperty('--yfc-h', r.h + 'px');
    root.style.setProperty('--yfc-header', HEADER_H + 'px');
    root.style.setProperty('--yfc-inset', INSET + 'px');
  }
  const viewport = () => [window.innerWidth, window.innerHeight];
  const currentRect = () => G.fromFractions(frac, ...viewport());

  // Full keeps YouTube's own chat header, so the chat starts below our bar instead of under it.
  function applyLayout() {
    root.classList.toggle('yfc-full', settings.layout === 'full');
  }

  function applyOpacity(opacity) {
    root.style.setProperty('--yfc-bg-alpha', String(opacity));
    frame?.classList.toggle('yfc-glass', opacity > 0 && opacity < 1); // 0 = fully clear, no blur
  }

  // ---- float / dock ----
  function float() {
    if (floating) return;
    floating = true;
    const [vw, vh] = viewport();
    frac = settings.rect || G.toFractions(G.defaultRect(vw, vh), vw, vh);
    applyRect(currentRect());
    buildFrame();
    applyOpacity(settings.opacity);
    applyLayout();
    root.classList.add('yfc-floating');
    root.classList.toggle('yfc-light', !root.hasAttribute('dark'));
    window.dispatchEvent(new Event('resize')); // let the player re-measure its now-wider box
    postChatState();
    if (!settings.wasFloating) { settings.wasFloating = true; S.saveSettings({ wasFloating: true }); }
  }

  // Removes the overlay without changing the user's preference.
  function teardown() {
    if (!floating) return;
    floating = false;
    closeMenu();
    frame?.remove();
    bar?.remove();
    frame = bar = null;
    root.classList.remove('yfc-floating', 'yfc-light', 'yfc-full');
    window.dispatchEvent(new Event('resize'));
    postChatState();
  }

  function dock() {
    teardown();
    settings.wasFloating = false;
    S.saveSettings({ wasFloating: false });
  }

  function buildFrame() {
    const dockBtn = el('button', { class: 'yfc-btn yfc-dock-btn', type: 'button', 'aria-label': 'Dock chat', title: 'Dock chat' }, [icon(ICONS.dock)]);
    const gearBtn = el('button', { class: 'yfc-btn yfc-gear-btn', type: 'button', 'aria-label': 'Chat overlay settings', title: 'Settings', 'aria-haspopup': 'true', 'aria-expanded': 'false' }, [icon(ICONS.gear)]);
    // The bar is its own fixed element so it can sit above the chat iframe (the frame paints behind it).
    bar = el('div', { id: 'yfc-bar' }, [el('span', { class: 'yfc-grip', 'aria-hidden': 'true' }), gearBtn, dockBtn]);
    frame = el('div', { id: 'yfc-frame' });
    for (const edge of ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw']) frame.append(el('div', { class: 'yfc-handle', 'data-edge': edge }));
    dockBtn.addEventListener('click', dock);
    gearBtn.addEventListener('click', (e) => { e.stopPropagation(); menu ? closeMenu() : openMenu(); });
    bar.addEventListener('pointerenter', postPeek);
    bar.addEventListener('pointerleave', postPeek);
    bar.addEventListener('pointerdown', (e) => { if (!e.target.closest('.yfc-btn')) startGesture(e, 'move'); });
    frame.addEventListener('pointerdown', (e) => { const h = e.target.closest('.yfc-handle'); if (h) startGesture(e, h.dataset.edge); });
    // Appended next to the chat so it is always inside the fullscreen element.
    getChatContainer().parentElement.append(frame, bar);
  }

  // ---- drag / resize ----
  function startGesture(e, mode) {
    if (e.button !== 0) return;
    e.preventDefault();
    closeMenu();
    const start = currentRect();
    const sx = e.clientX;
    const sy = e.clientY;
    // Shield keeps the chat iframe from swallowing pointer events mid-gesture.
    const shield = el('div', { id: 'yfc-shield', 'data-mode': mode });
    frame.parentElement.append(shield);
    try { shield.setPointerCapture(e.pointerId); } catch { /* shield covers the viewport anyway */ }
    const [vw, vh] = viewport();
    const onMove = (ev) => {
      const dx = ev.clientX - sx;
      const dy = ev.clientY - sy;
      const next = mode === 'move' ? { ...start, x: start.x + dx, y: start.y + dy } : G.resizeRect(start, mode, dx, dy);
      const r = G.clampRect(next, vw, vh);
      frac = G.toFractions(r, vw, vh);
      applyRect(r);
    };
    const onUp = () => {
      shield.removeEventListener('pointermove', onMove);
      shield.remove();
      settings.rect = frac;
      S.saveSettings({ rect: frac });
    };
    shield.addEventListener('pointermove', onMove);
    shield.addEventListener('pointerup', onUp, { once: true });
    shield.addEventListener('pointercancel', onUp, { once: true });
  }

  window.addEventListener('resize', () => { if (floating && frac) applyRect(currentRect()); });

  // ---- settings menu ----
  function openMenu() {
    // Shown as transparency (100% = see-through); stored as opacity.
    const pct = Math.round((1 - settings.opacity) * 100);
    const readout = el('span', { class: 'yfc-readout' }, [pct + '%']);
    const slider = el('input', { type: 'range', min: '0', max: '100', step: '5', value: String(pct), id: 'yfc-opacity' });
    slider.addEventListener('input', () => { readout.textContent = slider.value + '%'; settings.opacity = 1 - slider.value / 100; applyOpacity(settings.opacity); });
    slider.addEventListener('change', () => S.saveSettings({ opacity: settings.opacity }));

    const shadow = el('input', { type: 'checkbox', id: 'yfc-shadow' });
    shadow.checked = settings.textShadow;
    shadow.addEventListener('change', () => { settings.textShadow = shadow.checked; postChatState(); S.saveSettings({ textShadow: shadow.checked }); });

    const autoHide = el('input', { type: 'checkbox', id: 'yfc-autohide' });
    autoHide.checked = settings.autoHideInput;
    autoHide.addEventListener('change', () => { settings.autoHideInput = autoHide.checked; postChatState(); S.saveSettings({ autoHideInput: autoHide.checked }); });

    const chips = S.LAYOUTS.map((name, i) => {
      const chip = el('button', { type: 'button', class: 'yfc-chip', title: LAYOUT_TIPS[i], 'aria-pressed': String(name === settings.layout) }, [LAYOUT_NAMES[i]]);
      chip.addEventListener('click', () => {
        settings.layout = name;
        for (const c of chips) c.setAttribute('aria-pressed', String(c === chip));
        applyLayout();
        postChatState();
        S.saveSettings({ layout: name });
      });
      return chip;
    });

    // (-) value (+) for a px setting in S.RANGES; buttons disable at the ends.
    const stepper = (key, label) => {
      const { min, max } = S.RANGES[key];
      const value = el('span', { class: 'yfc-readout', 'aria-live': 'polite' });
      const minus = el('button', { type: 'button', class: 'yfc-step', 'aria-label': 'Decrease ' + label.toLowerCase() }, ['\u2212']);
      const plus = el('button', { type: 'button', class: 'yfc-step', 'aria-label': 'Increase ' + label.toLowerCase() }, ['+']);
      const show = () => {
        value.textContent = settings[key] + 'px';
        minus.disabled = settings[key] <= min;
        plus.disabled = settings[key] >= max;
      };
      const step = (d) => {
        settings[key] = Math.min(max, Math.max(min, settings[key] + d));
        show();
        postChatState();
        S.saveSettings({ [key]: settings[key] });
      };
      minus.addEventListener('click', () => step(-1));
      plus.addEventListener('click', () => step(1));
      show();
      return [el('span', { class: 'yfc-label-inline' }, [label]), el('div', { class: 'yfc-stepper' }, [minus, value, plus])];
    };

    menu = el('ul', { id: 'yfc-menu' }, [
      el('li', { class: 'yfc-row', title: 'How much of the video shows through the chat background. 0% = solid, 100% = fully see-through' }, [el('label', { for: 'yfc-opacity' }, ['Background transparency']), slider, readout]),
      el('li', { class: 'yfc-row', title: 'Which parts of YouTube chat to show while floating' }, [el('span', { class: 'yfc-label', id: 'yfc-layout-label' }, ['Chat layout']), el('div', { class: 'yfc-chips', role: 'group', 'aria-labelledby': 'yfc-layout-label' }, chips)]),
      el('li', { class: 'yfc-row', title: 'Size of chat message text' }, stepper('fontSize', 'Font size')),
      el('li', { class: 'yfc-row', title: 'Space around each chat message: above, below and from the chat edges' }, stepper('spacing', 'Spacing')),
      el('li', { class: 'yfc-row yfc-check', title: 'Outline chat text so it stays readable over bright video' }, [el('label', { for: 'yfc-shadow' }, ['Text shadow']), shadow]),
      el('li', { class: 'yfc-row yfc-check', title: 'Hide the message box until the mouse is over the chat (Chat box and Full layouts)' }, [el('label', { for: 'yfc-autohide' }, ['Auto-hide message box']), autoHide]),
    ]);
    const r = currentRect();
    menu.style.top = r.y + HEADER_H + 'px';
    menu.style.right = Math.max(0, window.innerWidth - (r.x + r.w)) + 'px';
    frame.parentElement.append(menu);
    bar.querySelector('.yfc-gear-btn').setAttribute('aria-expanded', 'true');
    postPeek();
    slider.focus();
  }
  function closeMenu() {
    if (!menu) return;
    menu.remove();
    menu = null;
    bar?.querySelector('.yfc-gear-btn').setAttribute('aria-expanded', 'false');
    postPeek();
  }
  document.addEventListener('pointerdown', (e) => { if (menu && !menu.contains(e.target) && !e.target.closest('.yfc-gear-btn')) closeMenu(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); }, true);

  // ---- react to YouTube state ----
  async function sync() {
    await settingsReady;
    const ok = isFullscreenWithChat();
    if (!ok && floating) teardown();
    else if (ok && !floating && settings.wasFloating) float();
    postChatState();
  }

  let observed = null;
  const attrObserver = new MutationObserver(() => sync());
  function bind() {
    const f = flexy();
    if (f && f !== observed) {
      attrObserver.disconnect();
      attrObserver.observe(f, { attributes: true, attributeFilter: ['fullscreen', 'squeezeback', 'live-chat-present-and-expanded'] });
      observed = f;
    }
    sync();
  }

  document.addEventListener('fullscreenchange', bind);
  document.addEventListener('yt-navigate-finish', bind);
  bind();
})();
