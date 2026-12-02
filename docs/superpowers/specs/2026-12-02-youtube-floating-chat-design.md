# YouTube Floating Fullscreen Chat — Design

Date: 2026-12-02
Status: approved 2026-12-02

## Intent

When watching a YouTube livestream (or a past stream with recorded chat replay)
in fullscreen, YouTube shows live chat as a side panel next to the video. The
panel takes a large slice of the screen and shrinks the video. Closing it is not
a good alternative: the streamer's in-video chat overlay (when there is one)
lags a few seconds behind, and with the panel closed the viewer can't post.

The extension turns the fullscreen chat panel into a floating, draggable,
resizable overlay on top of the video, so the video gets the full screen while
chat stays real-time and fully usable (read, type, send, emoji, Super Chat).

## Goals

- In fullscreen, a button in the YouTube live chat panel header pops chat out
  into a floating overlay; the video then fills the screen.
- The overlay can be moved by dragging and resized from its edges and corners
  (width and height independently).
- Chat inside the overlay works exactly like normal YouTube chat, including
  sending messages.
- A settings (gear) button on the overlay opens a dropdown. First setting:
  background opacity. Below 100% opacity the background becomes frosted glass
  (backdrop blur of the video behind it).
- Works for live streams and for chat replay on past streams; replay stays in
  sync with video time.
- Runs on Chromium browsers (Chrome, Edge, Brave, Arc) and Firefox.
- Published to the Chrome Web Store and Firefox Add-ons (AMO).

## Non-goals

- Safari.
- Floating chat outside fullscreen (normal or theater mode).
- Replacing or re-rendering chat ourselves (no custom chat client, no YouTube
  API usage, no login handling).
- More settings beyond opacity in v1 (the dropdown is built to hold more later).

## Anti-goals (failure even if it "works")

- Chat reloads when toggling the overlay (loses scroll position or a
  half-typed message).
- Replay chat drifts out of sync with the video.
- The overlay blocks YouTube's player controls or keyboard shortcuts in a way
  the user can't get around (e.g. can't exit fullscreen, can't reach the
  progress bar).
- Any breakage of the page when the extension's selectors stop matching —
  it must fail quietly (button simply doesn't appear), never break YouTube.

## Constraints

- YouTube's chat is an iframe (`#chatframe` inside `ytd-live-chat-frame`).
  Moving an iframe in the DOM reloads it, so the chat element must stay where
  it is in the DOM and be repositioned with CSS only.
- Replay sync works because the YouTube page sends playback time to that
  specific iframe. Keeping the original iframe preserves this for free.
- Only elements inside the current fullscreen element render in fullscreen.
  The overlay chrome (drag bar, resize handles, gear menu) must live inside
  whatever element YouTube fullscreens. The chat container is already inside
  it when the fullscreen side panel is showing.
- The glass effect requires the chat iframe's own document to have a
  transparent background, so a content script must also run inside
  `youtube.com/live_chat*` and `youtube.com/live_chat_replay*` frames.
- YouTube is a single-page app: navigation between videos does not reload the
  page; the extension must react to SPA navigation and fullscreen changes.

## Approaches considered

**A. Restyle YouTube's own chat in place — CHOSEN.** Keep the existing chat
container and iframe where they are in the DOM; with CSS, take it out of the
side-panel layout and position it `fixed` over the video. Add our own frame
around it (drag bar, gear, resize handles). A content script inside the chat
iframe makes its background transparent and applies the opacity setting.
Trade-off: depends on YouTube's DOM structure and class names; a YouTube
redesign can break it until selectors are updated. Chosen because it is the
only approach with no chat reload and free replay sync.

**B. Own iframe pointing at YouTube's pop-out chat URL**
(`/live_chat?v=ID`, `/live_chat_replay?v=ID`). Less coupled to player layout,
but replay chat would not stay in sync without reimplementing YouTube's
time-forwarding, chat loads a second connection, and toggling loses typed
text. Rejected.

**C. Document Picture-in-Picture window.** Chromium-only and cannot sit above a
fullscreen video. Rejected.

## Decided

- Browsers: Chromium + Firefox from one codebase, Manifest V3.
- Approach A (restyle in place).
- Tech: plain JavaScript and CSS, no framework, no runtime dependencies.
  Source loads unpacked in Chrome / as a temporary add-on in Firefox for dev.
- Distribution: published to Chrome Web Store and Firefox Add-ons. Needs:
  - a small packaging script producing one zip per browser (manifests differ,
    e.g. Firefox `browser_specific_settings.gecko.id`; avoid a background
    script entirely if possible so the difference stays minimal)
  - minimal permissions: `storage` only; host match limited to
    `https://www.youtube.com/*` (main page + `live_chat*` frames)
  - icons (16/32/48/128), store listing text and screenshots
  - privacy statement: no data collected, nothing leaves the browser
  - semantic versioning; one version number shared by both packages
- Entry point: a button injected into the YouTube live chat panel header,
  visible only while in fullscreen.
- Overlay controls: drag to move; resize from all four edges and four corners;
  gear button opens a settings dropdown.
- Setting 1: background opacity. At 100%: solid (YouTube's normal chat
  background). Below 100%: semi-transparent background plus backdrop blur
  (frosted glass) over the video.

## Proposed defaults (builder's calls, user can correct)

- Overlay remembers position, size and opacity across videos and sessions
  (`storage.local`). "Reopen floating" means: if it was floating last time,
  then whenever YouTube's chat panel appears in fullscreen it floats straight
  away. The extension never opens chat itself; if the user closed chat,
  nothing happens. Closing chat via YouTube's own control while floating
  hides the overlay along with the panel.
- Position/size stored relative to the viewport (fractions), so they survive
  screen-size changes; clamped so the overlay is always fully on screen.
- First-use default: right side of screen, about 360 px wide × 70% of screen
  height, vertically centered.
- Minimum size about 280 × 240 px.
- Opacity slider range 20%–100%; blur strength fixed (~12–16 px) in v1.
- Overlay header (drag bar) contains: a "dock back" button (return to side
  panel), the gear button. The gear dropdown closes on outside click or Esc.
- Exiting fullscreen restores YouTube's normal layout untouched.
- While dragging/resizing, a transparent full-screen shield is shown so the
  iframe doesn't swallow pointer events mid-drag.
- Overlay stays visible when YouTube's player controls auto-hide.

## Left to the builder

- Exact selectors and how to detect "fullscreen with chat panel showing"
  (verify in both Chrome and Firefox; Firefox may not get YouTube's fullscreen
  chat side panel — if so, report back before building a fallback).
- How to keep YouTube's video sized to the full screen once the panel is lifted
  out (likely CSS on the fullscreen layout plus a resize event to the player).
- Visual styling of the frame, handles, and dropdown — should feel native to
  YouTube's dark UI.
- Code inside the chat iframe: how opacity is passed in (shared
  `storage.local` + `storage.onChanged` is simplest).
- File layout.
- Manual test checklist: live stream, chat replay, typing + sending, toggling
  mid-typing, SPA navigation to another stream, exit/re-enter fullscreen,
  screen resize, both browsers.
