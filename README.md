# Floating Live Chat for YouTube

Watch YouTube live streams fullscreen with the chat floating on top of the video, instead of a side panel that squeezes it.

![Chat floating over a fullscreen stream](store/screenshots/1-floating.png)

## Features

- **Floats automatically.** Go fullscreen and the chat appears over the video.
- **Move and resize.** Drag the top bar to move it; drag any edge or corner to resize.
- **See-through background.** Anywhere from frosted glass to fully transparent.
- **Three layouts.** Minimal (messages only), Chat box (messages plus the message box; the default), or the full YouTube chat.
- **Readable.** Font size, spacing and an optional text shadow for bright scenes.
- **Out of the way.** Optionally hide the message box until you hover over the chat.
- **Still YouTube's chat.** Typing, emoji, Super Chats and chat replay on past streams all work as usual, with no delay.
- **Dock it back.** One click returns chat to the side panel, and one click floats it again. Position, size and settings are remembered.

| Minimal and fully transparent | Settings |
|---|---|
| ![Minimal layout, fully transparent](store/screenshots/2-minimal-transparent.png) | ![Settings menu](store/screenshots/3-settings.png) |

![Docked chat with the float button](store/screenshots/4-docked.png)

## Install

Chrome Web Store and Firefox Add-ons links will be added here once the listings are approved.

To install from source, see [Develop](#develop).

## Privacy

No account, no tracking, no network requests. Settings are stored only in your browser. See the [privacy policy](store/privacy.md).

---

## Develop

Chrome/Chromium and Firefox, Manifest V3. No build step and no dependencies (Node ≥ 22 for tests and packaging).

- **Chrome:** `chrome://extensions` → Developer mode → *Load unpacked* → `src/`
- **Firefox:** `about:debugging#/runtime/this-firefox` → *Load Temporary Add-on* → `src/manifest.json` (removed when the browser restarts)

Open a live stream (or a past stream with chat replay), open chat and go fullscreen.

```sh
npm test          # unit tests (node --test)
npm run package   # dist/chrome.zip, dist/firefox.zip
npx web-ext lint --source-dir dist/firefox
```

### Layout

| Path | Role |
|------|------|
| `src/manifest.json` | Shared MV3 manifest; **source of truth for `version`** |
| `src/page.js`, `src/page.css` | Top frame: detects fullscreen chat, floats/docks it, drag/resize, settings menu |
| `src/chat-frame.js`, `src/chat-frame.css` | Inside the `live_chat*` iframe: float button in the chat header, transparency and dark style while floating |
| `src/geometry.js`, `src/settings.js` | Pure rect math and settings normalization/storage (unit-tested) |
| `scripts/manifest.mjs`, `scripts/package.mjs` | Per-browser manifest and zips |
| `scripts/make-icons.py` | Regenerates `src/icons/*.png` (stdlib only) |
| `store/` | Store listing text, privacy policy, screenshots |
| `docs/superpowers/` | Original design spec and implementation plan |

### How it hooks into YouTube

In fullscreen with chat open, `ytd-watch-flexy` gets `[fullscreen][squeezeback][live-chat-present-and-expanded]` and YouTube moves `#chat-container` into `#panels-full-bleed-container`. While floating, `html.yfc-floating` collapses that panel and positions `#chat-container` `fixed` from CSS variables. YouTube's own chat iframe stays in place and is only restyled, which is why sending messages and replay sync keep working.

On Light YouTube the chat frame is reloaded with `dark_theme=1` while floating, so it matches the dark overlay, and reloaded without it once docked.

If YouTube renames these elements, the extension does nothing (no float button) rather than breaking the page. Update the selectors in `page.js` and `page.css`.

### Release

1. Bump `version` in `src/manifest.json`.
2. `npm test && npm run package`.
3. Upload `dist/chrome.zip` to the Chrome Web Store dashboard and `dist/firefox.zip` to addons.mozilla.org. The code isn't minified or bundled, so AMO doesn't need a separate source upload.
4. Listing text, privacy policy and screenshots are in `store/`.

Firefox add-on ID (never change after first publish): `{f7e6e6a3-c308-4bed-9330-87c74060289a}`.
