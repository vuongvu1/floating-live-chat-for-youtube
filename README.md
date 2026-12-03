# Floating Live Chat for YouTube

Browser extension (Chrome/Chromium + Firefox, Manifest V3). In YouTube fullscreen it lifts the live chat side panel into a draggable, resizable, frosted-glass overlay so the video can use the whole screen. YouTube's own chat iframe is kept in place (only restyled), so sending messages and chat-replay sync keep working.

Design: `docs/superpowers/specs/2026-12-02-youtube-floating-chat-design.md` · Plan: `docs/superpowers/plans/2026-12-02-youtube-floating-chat.md`

## Layout

| Path | Role |
|------|------|
| `src/manifest.json` | Shared MV3 manifest; **source of truth for `version`** |
| `src/page.js`, `src/page.css` | Top-frame script: detects fullscreen chat, floats/docks it, frame, drag/resize, settings menu |
| `src/chat-frame.js`, `src/chat-frame.css` | Runs in the `live_chat*` iframe: float button in the chat header, transparency while floating |
| `src/geometry.js`, `src/settings.js` | Pure rect math and settings normalization/storage (unit-tested) |
| `scripts/manifest.mjs`, `scripts/package.mjs` | Per-browser manifest + zips |
| `scripts/make-icons.py` | Regenerates `src/icons/*.png` (stdlib only) |
| `store/` | Store listing text and privacy policy |

## Develop

- **Chrome:** `chrome://extensions` → Developer mode → *Load unpacked* → `src/`.
- **Firefox:** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* → `src/manifest.json` (removed on browser restart).

Then open a live stream (or a past stream with chat replay), open chat, and go fullscreen: chat floats over the video. The dock button on its bar puts it back in the side panel (remembered); the float button in the chat header brings it back.

```sh
npm test          # node --test, no dependencies (Node ≥ 22)
npm run package   # dist/chrome.zip, dist/firefox.zip
npx web-ext lint --source-dir dist/firefox
```

## How it hooks into YouTube

In fullscreen with chat open, `ytd-watch-flexy` gets `[fullscreen][squeezeback][live-chat-present-and-expanded]` and YouTube moves `#chat-container` into `#panels-full-bleed-container`. While floating, `html.yfc-floating` collapses that panel (width 0, transform removed) and positions `#chat-container` `fixed` from CSS variables. If YouTube changes these names, the extension does nothing (no button) rather than breaking the page — update the selectors in `page.js` and `page.css`.

## Release

1. Bump `version` in `src/manifest.json`.
2. `npm test && npm run package`.
3. Upload `dist/chrome.zip` to the Chrome Web Store dashboard and `dist/firefox.zip` to addons.mozilla.org (AMO may ask for source: upload the repo zip; there is no build step beyond copying).
4. Listing text and privacy policy: `store/`.

Firefox add-on ID (never change after first publish): `{f7e6e6a3-c308-4bed-9330-87c74060289a}`.
