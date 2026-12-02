# Floating Live Chat for YouTube — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Chrome + Firefox MV3 extension that, in YouTube fullscreen, lifts the live chat side panel into a draggable, resizable, frosted-glass overlay over a full-screen video, then ships to both stores.

**Architecture:** YouTube's own chat container (`ytd-live-chat-frame` + `#chatframe` iframe) is never moved in the DOM; CSS positions it `fixed` over the video while a class is on `<html>`. Our own frame element (glass background, header with dock + gear buttons, 8 resize handles) is appended to `document.fullscreenElement` at the same rect. A script inside the chat iframe turns its backgrounds transparent when the page tells it (via `postMessage`) that chat is floating. Pure geometry/settings/manifest logic is isolated in small modules with `node:test` tests; DOM behavior is verified manually against live YouTube.

**Tech Stack:** Plain JS (classic content scripts, no modules at runtime), CSS, `chrome.storage.local`, Node ≥ 22 built-in `node:test` for tests, system `zip` for packaging. No npm dependencies.

**Spec:** `docs/superpowers/specs/2026-12-02-youtube-floating-chat-design.md`

## Global Constraints

- Browsers: Chromium (Chrome, Edge, Brave, Arc) + Firefox, one source tree, Manifest V3. No Safari.
- No framework, no runtime dependencies, no background script.
- Permissions: `storage` only. Content-script matches: `https://www.youtube.com/*` only.
- Chat iframe is never moved/re-parented/reloaded; repositioning is CSS-only.
- Fail quietly: if any selector misses, do nothing (no button, no thrown errors, page untouched).
- Only active in fullscreen; exiting fullscreen restores YouTube's layout untouched.
- Extension never opens chat itself. If `wasFloating`, float as soon as the chat panel appears in fullscreen. Closing chat via YouTube's control hides the overlay with it.
- Defaults: first-use rect = width `min(360, vw)` px, height `round(0.7 × vh)`, right margin 24 px, vertically centered. Min size 280 × 240 px. Opacity range 0.2–1, default 1. Blur 14 px when opacity < 1.
- Persist in `chrome.storage.local` under key `yfc`: `{ opacity, rect: {x,y,w,h} as viewport fractions | null, wasFloating }`. Rect is always clamped fully on-screen.
- Extension name (my call, user can rename): "Floating Live Chat for YouTube". Firefox add-on ID: `{f7e6e6a3-c308-4bed-9330-87c74060289a}`, `strict_min_version` `115.0`.
- Privacy: no data collected, nothing leaves the browser.
- Version: single source of truth is `src/manifest.json` `version`, semver, starting `0.1.0`.

## Review Focus

1. **Selectors don't match** (non-live video, chat disabled, YouTube redesign) → no button, no console errors, page behaves as without the extension. Pinned in Task 3 (manual check on a normal VOD) and Task 4.
2. **Viewport changes** (window resize, fullscreen on a smaller second monitor, saved rect from a bigger screen) → overlay stays fully on-screen and ≥ min size where the viewport allows. Pinned by `clampRect`/`fromFractions` tests in Task 1 and the resize listener in Task 5.
3. **Corrupt or old stored settings** (missing fields, NaN, out-of-range opacity, rect outside 0–1) → silently fall back to defaults per field. Pinned by `normalizeSettings` tests in Task 2.
4. **Toggling float/dock mid-typing or mid-scroll** → half-typed message and chat state survive (iframe not reloaded). Pinned in Task 4 manual checklist.
5. **SPA navigation or fullscreen exit while floating** → overlay chrome removed, `yfc-floating` class gone, no leftover listeners; next live video in fullscreen re-floats if `wasFloating`. Pinned in Task 4 manual checklist.

Additional known risk for Task 4: `position: fixed` resolves against any ancestor with `transform`/`filter`/`contain`. If YouTube's chat ancestors have one, neutralize it under `.yfc-floating` and note which selector in a code comment.

---

## File Structure

```
package.json                 # "test": "node --test", "package": "node scripts/package.mjs"; no deps
src/manifest.json            # MV3, Chrome-flavored base (no browser_specific_settings)
src/geometry.js              # pure rect math → globalThis.YFCGeometry
src/settings.js              # normalizeSettings (pure) + load/save over chrome.storage.local → globalThis.YFCSettings
src/page.js                  # top-frame content script: detection, button, float/dock, frame chrome, drag/resize, gear menu
src/page.css                 # .yfc-floating layout overrides, frame/handle/menu styling
src/chat-frame.js            # runs in live_chat / live_chat_replay frames: transparency toggle
src/chat-frame.css           # html.yfc-transparent background overrides
src/icons/icon-{16,32,48,128}.png
scripts/manifest.mjs         # buildManifest(base, target) (pure, exported)
scripts/package.mjs          # writes dist/chrome.zip, dist/firefox.zip
test/geometry.test.mjs
test/settings.test.mjs
test/manifest.test.mjs
store/listing.md             # store description, short description, screenshot list
store/privacy.md             # privacy statement
README.md                    # dev load instructions (Chrome unpacked, Firefox about:debugging), test, package
```

Classic-script modules attach to `globalThis` so content scripts listed earlier in `manifest.json` are usable by later ones; tests load them with `await import('../src/geometry.js')` and read `globalThis.YFCGeometry`.

---

### Task 1: Geometry module

**Files:**
- Create: `package.json`, `src/geometry.js`, `test/geometry.test.mjs`, `.gitignore` (add `dist/`, `node_modules/`)

**Interfaces:**
- Produces on `globalThis.YFCGeometry` (all rects `{x, y, w, h}` numbers; px unless noted):
  - `MIN_W = 280`, `MIN_H = 240`
  - `defaultRect(vw, vh) -> Rect`
  - `clampRect(rect, vw, vh) -> Rect` — w/h ≥ min (but ≤ viewport), then x ∈ [0, vw−w], y ∈ [0, vh−h]
  - `toFractions(rect, vw, vh) -> Rect` (0–1) / `fromFractions(frac, vw, vh) -> Rect` (px, then clamped)
  - `resizeRect(start, edge, dx, dy) -> Rect` — `edge` ∈ `'n','s','e','w','ne','nw','se','sw'`; opposite edge stays fixed; honors min size (unclamped to viewport; caller clamps)

- [ ] **Step 1: Write failing tests** in `test/geometry.test.mjs` using `node:test` + `node:assert/strict`:
  - `defaultRect(1920, 1080)` → `{x: 1536, y: 162, w: 360, h: 756}`
  - `clampRect({x: 1800, y: -50, w: 360, h: 600}, 1920, 1080)` → `{x: 1560, y: 0, w: 360, h: 600}`
  - `clampRect({x: 0, y: 0, w: 100, h: 100}, 1920, 1080)` → `w: 280, h: 240`
  - `clampRect({x: 0, y: 0, w: 2000, h: 2000}, 1280, 720)` → `{x: 0, y: 0, w: 1280, h: 720}`
  - `fromFractions(toFractions(r, 2560, 1440), 1280, 720)` for `r = {x: 2100, y: 100, w: 400, h: 1200}` → stays within 1280×720 and w ≥ 280
  - `resizeRect({x: 1000, y: 100, w: 360, h: 600}, 'w', 500, 0)` → `{x: 1080, y: 100, w: 280, h: 600}` (right edge fixed at 1360)
  - `resizeRect(sameStart, 'se', 40, 50)` → `{x: 1000, y: 100, w: 400, h: 650}`
  - `resizeRect(sameStart, 'n', 0, -20)` → `{x: 1000, y: 80, w: 360, h: 620}`

- [ ] **Step 2: Run `node --test`** — Expected: FAIL (module/functions missing).
- [ ] **Step 3: Implement `src/geometry.js`** as an IIFE assigning `globalThis.YFCGeometry`. Round all outputs to integers in px functions.
- [ ] **Step 4: Run `node --test`** — Expected: all geometry tests PASS.
- [ ] **Step 5: Commit** `feat: add overlay geometry module`

---

### Task 2: Settings module

**Files:**
- Create: `src/settings.js`, `test/settings.test.mjs`

**Interfaces:**
- Consumes: nothing.
- Produces on `globalThis.YFCSettings`:
  - `STORAGE_KEY = 'yfc'`
  - `DEFAULTS = { opacity: 1, rect: null, wasFloating: false }`
  - `normalizeSettings(raw: unknown) -> {opacity: number, rect: Rect|null, wasFloating: boolean}` — per-field fallback; opacity clamped to [0.2, 1]; rect kept only if x,y,w,h all finite, in [0,1], w>0, h>0
  - `loadSettings() -> Promise<Settings>` — `chrome.storage.local.get(STORAGE_KEY)` → normalize
  - `saveSettings(patch: Partial<Settings>) -> Promise<void>` — load, merge, normalize, set

- [ ] **Step 1: Write failing tests** for `normalizeSettings` only:
  - `undefined`, `null`, `'garbage'` → `DEFAULTS`
  - `{opacity: 0.05}` → `opacity: 0.2`; `{opacity: 3}` → `1`; `{opacity: NaN}` → `1`; `{opacity: '0.5'}` → `1`
  - `{rect: {x: 0.5, y: 0.1, w: 0.2, h: 0.7}}` → rect kept
  - `{rect: {x: 1.5, y: 0, w: 0.2, h: 0.5}}` → `rect: null`; `{rect: {x: 0, y: 0, w: 0, h: 0.5}}` → `null`
  - `{wasFloating: 'yes'}` → `false`; `{wasFloating: true}` → `true`
- [ ] **Step 2: Run `node --test`** — Expected: FAIL.
- [ ] **Step 3: Implement `src/settings.js`** (IIFE → `globalThis.YFCSettings`; `loadSettings`/`saveSettings` reference `chrome` lazily so the file imports cleanly in Node).
- [ ] **Step 4: Run `node --test`** — Expected: PASS.
- [ ] **Step 5: Commit** `feat: add settings normalization and storage`

---

### Task 3: Manifest + detection spike (both browsers)

**Files:**
- Create: `src/manifest.json`, `src/page.js` (detection only), `src/chat-frame.js` (stub), `src/page.css`, `src/chat-frame.css` (empty), `README.md` (dev load steps)

**Interfaces:**
- Consumes: `YFCGeometry`, `YFCSettings` (loaded first in `content_scripts`).
- Produces in `page.js` (internal, used by Task 4):
  - `getChatContainer() -> Element|null` — YouTube's `ytd-live-chat-frame` that is currently visible
  - `isFullscreenWithChat() -> boolean`
  - `onStateChange(cb)` — calls `cb()` on `fullscreenchange`, `yt-navigate-finish`, and chat-panel show/hide (MutationObserver scoped to the chat container's parent, attribute/childList only)

Manifest content scripts:
1. `matches: ["https://www.youtube.com/*"]`, `exclude_matches: ["https://www.youtube.com/live_chat*"]`, `js: [geometry.js, settings.js, page.js]`, `css: [page.css]`, `run_at: document_idle`
2. `matches: ["https://www.youtube.com/live_chat*"]` (covers `live_chat_replay`), `all_frames: true`, `js: [chat-frame.js]`, `css: [chat-frame.css]`, `run_at: document_start`

- [ ] **Step 1: Write manifest** (`name` per Global Constraints, `version: "0.1.0"`, `permissions: ["storage"]`, icons referenced from Task 7 paths — add placeholder solid-color PNGs now).
- [ ] **Step 2: Implement detection** in `page.js`; temporarily `console.debug('[yfc]', isFullscreenWithChat())` on each state change.
- [ ] **Step 3: Verify in Chrome** (load unpacked `src/`): on a live stream with chat, enter fullscreen with chat panel showing → logs `true`; close chat → `false`; exit fullscreen → `false`. On a regular VOD (no chat) → never `true`, no errors in console.
- [ ] **Step 4: Verify in Firefox** (`about:debugging` → Load Temporary Add-on → `src/manifest.json`): same checks. **If YouTube does not show the fullscreen chat side panel in Firefox, stop and report to the user before continuing** (spec: fallback needs a decision).
- [ ] **Step 5: Record findings** in a short comment block at top of `page.js`: the fullscreen element selector, chat container selector, and any Chrome/Firefox difference.
- [ ] **Step 6: Commit** `feat: add manifest and fullscreen chat detection`

---

### Task 4: Float / dock + frame chrome

**Files:**
- Modify: `src/page.js`, `src/page.css`

**Interfaces:**
- Consumes: Task 3 detection; `YFCGeometry.defaultRect/fromFractions/clampRect`; `YFCSettings.loadSettings/saveSettings`.
- Produces (used by Tasks 5, 6):
  - `float()` / `dock()` — set/remove `yfc-floating` on `<html>`, build/remove `#yfc-frame` inside `document.fullscreenElement`, persist `wasFloating`
  - `applyRect(rectPx)` — writes CSS vars `--yfc-x/--yfc-y/--yfc-w/--yfc-h` on `<html>` (both frame and chat container read them; chat container is inset below the 36 px header)
  - `postChatState()` — `chatframe.contentWindow.postMessage({ yfc: 'state', floating: boolean }, 'https://www.youtube.com')`
  - DOM: `#yfc-frame` > `.yfc-header` (`.yfc-dock-btn`, `.yfc-gear-btn`) + 8 `.yfc-handle[data-edge]`

Behavior:
- Inject a float button into the chat panel header only while `isFullscreenWithChat()`; remove it otherwise. Use YouTube-looking icon button; `aria-label="Float chat over video"`.
- While floating: the video/player layout expands to full width (CSS under `.yfc-floating`, plus `window.dispatchEvent(new Event('resize'))` after toggling so the player recomputes).
- On state change: if fullscreen-with-chat and `wasFloating` → `float()`; if not fullscreen or chat panel gone → tear down frame + class (without clearing `wasFloating` unless the user pressed dock).
- `.yfc-dock-btn` → `dock()` and `wasFloating = false`.

- [ ] **Step 1: Implement button injection, `float`, `dock`, `applyRect`, teardown.**
- [ ] **Step 2: Manual check — core:** live stream, fullscreen, click float → video fills screen, chat floats at default rect (right, 360 wide, 70% tall, centered); type and send a message from the overlay; dock → side panel layout restored exactly.
- [ ] **Step 3: Manual check — Review Focus 4:** type a half message, float, dock, float → text still in the input, chat not reloaded (no spinner, scroll position kept).
- [ ] **Step 4: Manual check — Review Focus 5:** while floating: exit fullscreen → normal page, no `#yfc-frame`, no `yfc-floating` class; re-enter fullscreen → floats again automatically. SPA-navigate to another live stream → floats in fullscreen; to a VOD without chat → nothing left behind.
- [ ] **Step 5: Manual check — Review Focus 1:** on a VOD with no chat in fullscreen: no button, console clean. Close chat via YouTube's own control while floating → overlay disappears with it.
- [ ] **Step 6: Manual check — chat replay:** past stream with chat replay, floated; seek the video → replay chat follows the new time.
- [ ] **Step 7: Repeat Steps 2–6 in Firefox.**
- [ ] **Step 8: Commit** `feat: float and dock live chat in fullscreen`

---

### Task 5: Drag and resize

**Files:**
- Modify: `src/page.js`, `src/page.css`

**Interfaces:**
- Consumes: `applyRect`, `#yfc-frame` DOM from Task 4; `YFCGeometry.resizeRect/clampRect/toFractions/fromFractions`; `saveSettings({rect})`.
- Produces: nothing new for later tasks.

Behavior:
- Pointer down on `.yfc-header` (not on its buttons) → drag; on `.yfc-handle` → resize with its `data-edge`. Use pointer events + `setPointerCapture`.
- During drag/resize show `#yfc-shield` (transparent, full-viewport, above the iframe) so the iframe can't swallow events; remove on pointerup/pointercancel.
- Every move: `applyRect(clampRect(...))`. On pointerup: `saveSettings({ rect: toFractions(rect, vw, vh) })`.
- On `window` resize while floating: `applyRect(fromFractions(saved.rect, vw, vh))` (Review Focus 2).
- Handles: 6 px edges, 12 px corners, matching cursors.

- [ ] **Step 1: Implement drag, resize, shield, persistence, window-resize reclamp.**
- [ ] **Step 2: Manual check:** drag fast across the chat iframe area → no stall; resize from each of 8 handles; can't shrink below 280×240; can't drag off-screen.
- [ ] **Step 3: Manual check — Review Focus 2:** set a large rect, exit fullscreen, resize browser window small, re-enter fullscreen → overlay fully visible. Reload page → rect restored.
- [ ] **Step 4: Repeat in Firefox.**
- [ ] **Step 5: Commit** `feat: drag and resize floating chat`

---

### Task 6: Glass opacity + gear menu + chat frame transparency

**Files:**
- Modify: `src/page.js`, `src/page.css`, `src/chat-frame.js`, `src/chat-frame.css`

**Interfaces:**
- Consumes: `postChatState()`, `#yfc-frame`, `.yfc-gear-btn` from Task 4; `loadSettings/saveSettings({opacity})`.
- Produces: `applyOpacity(opacity)` in `page.js` — sets `--yfc-bg-alpha` on `<html>`; `#yfc-frame` background `rgba(15,15,15,var(--yfc-bg-alpha))`, `backdrop-filter: blur(14px)` only when opacity < 1 (class `yfc-glass` on frame).

Behavior:
- `.yfc-gear-btn` toggles `.yfc-menu` dropdown (inside `#yfc-frame`) containing one row: label "Background opacity", `<input type="range" min="20" max="100" step="5">` + percentage readout. `input` event → `applyOpacity` live; `change` → `saveSettings`. Closes on outside click or `Escape`. Menu is a list structure so more rows can be added later.
- `chat-frame.js`: listen for `message`; accept only if `event.source === window.parent && event.origin === 'https://www.youtube.com' && event.data?.yfc === 'state'`. Toggle `html.yfc-transparent`. On load, post `{ yfc: 'ready' }` to parent (`'https://www.youtube.com'`) so the page re-sends state after iframe reloads YouTube does on its own.
- `chat-frame.css`: under `html.yfc-transparent`, transparent backgrounds for the chat app, header, item list, ticker, and input panel (builder finds exact elements); text keeps YouTube's dark-theme colors.
- `page.js`: on `message` from `chatframe.contentWindow` with `{yfc: 'ready'}` → `postChatState()`.

- [ ] **Step 1: Implement chat-frame transparency + handshake.**
- [ ] **Step 2: Implement gear menu + `applyOpacity`.**
- [ ] **Step 3: Manual check:** opacity 100% → solid, no blur. Drag slider to 40% → video visible behind chat, blurred; messages readable; sending still works. Reload → opacity restored. Docked chat in a second tab is unaffected (not transparent).
- [ ] **Step 4: Manual check:** posting `{yfc:'state', floating:true}` from a non-parent window (DevTools console in another frame) has no effect.
- [ ] **Step 5: Repeat in Firefox** (verify `backdrop-filter` blur renders over video).
- [ ] **Step 6: Commit** `feat: glass background opacity setting`

---

### Task 7: Packaging + store assets

**Files:**
- Create: `scripts/manifest.mjs`, `scripts/package.mjs`, `test/manifest.test.mjs`, `src/icons/icon-{16,32,48,128}.png` (final), `store/listing.md`, `store/privacy.md`
- Modify: `README.md`, `package.json`

**Interfaces:**
- Consumes: `src/manifest.json`.
- Produces: `buildManifest(base: object, target: 'chrome'|'firefox') -> object` (does not mutate `base`); `npm run package` → `dist/chrome.zip`, `dist/firefox.zip` with `manifest.json` at zip root.

- [ ] **Step 1: Write failing tests** in `test/manifest.test.mjs`:
  - `buildManifest(base, 'firefox').browser_specific_settings` deep-equals `{ gecko: { id: '{f7e6e6a3-c308-4bed-9330-87c74060289a}', strict_min_version: '115.0' } }`
  - `buildManifest(base, 'chrome')` has no `browser_specific_settings`
  - both keep `base.version`, `permissions` deep-equal `['storage']`, and no `host_permissions` / `background` keys
  - `base` unchanged after both calls
- [ ] **Step 2: Run `node --test`** — Expected: FAIL.
- [ ] **Step 3: Implement `scripts/manifest.mjs`** and `scripts/package.mjs` (copy `src/` → `dist/<target>/`, write built manifest, `zip -r` via `child_process.execFileSync`; clears `dist/` first).
- [ ] **Step 4: Run `node --test`** — Expected: PASS. Run `npm run package`; verify with `unzip -p dist/firefox.zip manifest.json` (has gecko id) and `unzip -p dist/chrome.zip manifest.json` (doesn't).
- [ ] **Step 5: Lint Firefox build:** `npx --yes web-ext lint --source-dir dist/firefox` — Expected: 0 errors.
- [ ] **Step 6: Load each zip's folder** in its browser once more; smoke-test float + opacity.
- [ ] **Step 7: Write store docs:** `store/listing.md` (name, ≤132-char short description, full description, 3–5 screenshot shots to capture, category), `store/privacy.md` (no data collected; `storage` used only for overlay position, size, opacity; nothing transmitted). README: dev load, `npm test`, `npm run package`, release steps (bump `src/manifest.json` version → package → upload both zips).
- [ ] **Step 8: Commit** `chore: packaging script and store assets`

Store submission itself (developer accounts, uploading, review) is done by the user; not part of this plan.
