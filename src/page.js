// Top-frame content script.
// YouTube structure (Dec 2026): in fullscreen with chat open, ytd-watch-flexy gets
// [fullscreen][squeezeback][live-chat-present-and-expanded] and YouTube moves
// #chat-container (holding ytd-live-chat-frame > iframe#chatframe) into
// #panels-full-bleed-container, next to #player-full-bleed-container inside #full-bleed-container.
(() => {
  const flexy = () => document.querySelector('ytd-watch-flexy');
  const getChatContainer = () => document.querySelector('#panels-full-bleed-container #chat-container');

  function isFullscreenWithChat() {
    const f = flexy();
    return !!(document.fullscreenElement && f &&
      f.matches('[fullscreen][squeezeback][live-chat-present-and-expanded]') && getChatContainer());
  }

  let observed = null;
  const attrObserver = new MutationObserver(() => notify());
  let listeners = [];
  const notify = () => listeners.forEach((cb) => { try { cb(); } catch (e) { console.debug('[yfc]', e); } });

  function bind() {
    const f = flexy();
    if (f && f !== observed) {
      attrObserver.disconnect();
      attrObserver.observe(f, { attributes: true, attributeFilter: ['fullscreen', 'squeezeback', 'live-chat-present-and-expanded'] });
      observed = f;
    }
    notify();
  }

  function onStateChange(cb) { listeners.push(cb); }

  document.addEventListener('fullscreenchange', bind);
  document.addEventListener('yt-navigate-finish', bind);

  onStateChange(() => console.debug('[yfc] fullscreen-with-chat:', isFullscreenWithChat()));
  bind();
})();
