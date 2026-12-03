// Runs inside youtube.com/live_chat and live_chat_replay frames.
// - Injects the "float" button into the chat header while the parent says it's available.
// - Turns chat backgrounds transparent while floating, so the overlay's glass shows through.
(() => {
  if (window.top === window) return; // pop-out chat window: nothing to do
  const ORIGIN = 'https://www.youtube.com';
  const SVG_NS = 'http://www.w3.org/2000/svg';
  const FLOAT_ICON = 'M19 7h-8v6h8V7zm2-4H3c-1.1 0-2 .9-2 2v14c0 1.1.9 1.98 2 1.98h18c1.1 0 2-.88 2-1.98V5c0-1.1-.9-2-2-2zm0 16.01H3V4.98h18v14.03z';
  let state = { available: false, floating: false, layout: 'full', textShadow: false, autoHideInput: false, fontSize: 13, spacing: 4 };
  let button = null;

  function makeButton() {
    const b = document.createElement('button');
    b.id = 'yfc-float-btn';
    b.type = 'button';
    b.title = 'Float chat over video';
    b.setAttribute('aria-label', 'Float chat over video');
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS(SVG_NS, 'path');
    p.setAttribute('d', FLOAT_ICON);
    svg.append(p);
    b.append(svg);
    b.addEventListener('click', () => window.parent.postMessage({ yfc: 'float' }, ORIGIN));
    return b;
  }

  // Floating is always dark (matches our bar/glass). YouTube's newer chat components only get
  // dark colours from the dark stylesheet, so on Light YouTube the frame reloads with
  // dark_theme=1 while floating (marked yfc_dark) and reloads without it once docked.
  function syncTheme() {
    const url = new URL(location.href);
    const forced = url.searchParams.has('yfc_dark');
    // YouTube may load the frame with dark_theme itself (e.g. its dark fullscreen panel) before
    // html[dark] shows up: that one is YouTube's, never ours to add or strip.
    const youtubeDark = !forced && url.searchParams.get('dark_theme') === '1';
    if (state.floating && !forced && !youtubeDark && !document.documentElement.hasAttribute('dark')) {
      url.searchParams.set('dark_theme', '1');
      url.searchParams.set('yfc_dark', '1');
    } else if (!state.floating && forced) {
      url.searchParams.delete('dark_theme');
      url.searchParams.delete('yfc_dark');
    } else return false;
    location.replace(url.href);
    return true;
  }

  function render() {
    if (syncTheme()) return;
    const html = document.documentElement;
    html.classList.toggle('yfc-transparent', state.floating);
    html.classList.toggle('yfc-text-shadow', state.floating && state.textShadow);
    html.classList.toggle('yfc-autohide', state.floating && state.autoHideInput);
    if (state.floating) {
      html.dataset.yfcLayout = state.layout;
      html.style.setProperty('--yfc-font-size', state.fontSize + 'px');
      html.style.setProperty('--yfc-spacing', state.spacing + 'px');
    } else {
      delete html.dataset.yfcLayout;
      html.classList.remove('yfc-peek'); // docking via the bar's own button leaves no pointerleave
    }
    const header = document.querySelector('yt-live-chat-header-renderer');
    const want = state.available && !state.floating && header;
    if (!want) { button?.remove(); return; }
    button ??= makeButton();
    if (!header.contains(button)) {
      const anchor = header.querySelector('#live-chat-header-context-menu') || header.querySelector('#close-button');
      anchor ? anchor.before(button) : header.append(button);
    }
  }

  window.addEventListener('message', (e) => {
    if (e.source !== window.parent || e.origin !== ORIGIN) return;
    if (e.data?.yfc === 'peek') { document.documentElement.classList.toggle('yfc-peek', e.data.on === true); return; }
    if (e.data?.yfc !== 'state') return;
    const d = e.data;
    state = { available: d.available === true, floating: d.floating === true, layout: String(d.layout), textShadow: d.textShadow === true, autoHideInput: d.autoHideInput === true, fontSize: Number(d.fontSize) || 13, spacing: Number(d.spacing) || 0 };
    render();
  });

  // YouTube re-renders the header; put the button back when that happens.
  new MutationObserver(() => { if (state.available && !state.floating && !button?.isConnected) render(); })
    .observe(document, { childList: true, subtree: true });

  // Clicks in here never reach the parent page; tell it so it can close the settings menu.
  document.addEventListener('pointerdown', () => window.parent.postMessage({ yfc: 'pointerdown' }, ORIGIN), true);

  window.parent.postMessage({ yfc: 'ready' }, ORIGIN);
})();
