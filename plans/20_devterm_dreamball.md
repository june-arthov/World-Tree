# 20 — DEVTERM DREAMBALL — the live console, in-scene, for everyone (incl. VR)

The breakthrough: the **live dev console** stops being a dev-only page and becomes a **dreamball-
wrapped module** any dreamer can open *inside a 3D scene*, type into (even in VR via an on-screen /
OpenXR keyboard), and share — turning the world itself into a programmable surface. "Program the
world from inside the world," for real, for anyone.

## ═══ GROUNDED — the pieces exist ═══
- **In-scene console:** `lib/devpanel.js` (🖥 iframe of `/devterm/` in ballroom/farm/dreamballforge)
  + `/ballroomdevterm` (inline console). Same-origin → the parent scape **can reach the iframe's
  `window.term`** (ttyd's xterm), so we can feed it keystrokes programmatically.
- **Mobile keys:** `devterm-mobile.js` already injects a paste+keys helper bar *inside* ttyd.
- **Auth:** `/devterm/` keeps its own basic-auth. "Anyone" = anyone who can authenticate — we
  **never weaken that** (it's a root shell).

## ⚠️ The honest VR wall
A DOM `<iframe>` console renders in **browser / phone / flat-screen** — but **NOT inside an
immersive WebXR session** (DOM overlays don't appear in-headset). So:
- **Now (DTD1–3):** typeable in-scene console for browser/mobile/flat-VR — the 90% win.
- **Headset (DTD4):** WebXR **DOM-Overlay** feature can float the console in AR/passthrough; pair
  with our virtual keyboard.
- **True immersive (DTD5, NORTH):** render terminal lines to a **canvas texture** on a 3D panel +
  a **grabbable 3D keyboard** — fully in-world, heavy.

## ⏭ The ralph plan (DTD)
- **DTD1 — Virtual keyboard (`lib/vrkeys.js`).** An on-screen key grid (QWERTY + Enter/Tab/Esc/
  Ctrl-C/arrows/⌫) that feeds the in-scene console's `term.input()` — so mobile + flat-VR users
  type without a physical keyboard. Wired into devpanel via a ⌨ toggle. *(shipping now.)*
- **DTD2 — Console-as-dreamball.** A placeable 🖥 console *object* in scapes — MP-synced
  (room-object-sync, `kind:'console'`) so everyone sees it placed; tap → opens the panel. The
  console becomes a thing in the world you can summon, themed as a dreamball capsule.
- **DTD3 — Shared presence / driver.** Who has the console open; a "driver" claim via
  `room-object-claim` so a group can watch one person drive (a shared screen-share vibe).
- **DTD4 — WebXR DOM-Overlay.** Request `dom-overlay` so the console + vrkeys float in headset
  AR/passthrough; OpenXR system soft-keyboard as a fallback input.
- **DTD5 — True in-3D console (NORTH).** Terminal-output → canvas texture on a 3D billboard + a
  3D grabbable keyboard; fully immersive, no DOM.
- **DTD6 — Sign it as a .ball (gated).** Wrap the console module as a real signed `.ball` with
  Duke's encoder — a verifiable, shareable, forkable console dreamball.

## The law
The console is a **root shell** — `/devterm/` basic-auth stays; vrkeys only feeds an *already-
authenticated* term; never expose to anon, never proxy/weaken the gate. Same-origin only. `web/`
untouched. Don't fake the immersive console — flat now, in-3D = honest NORTH.

## Next
Ship **DTD1 (vrkeys)** now; **DTD2 (console-as-dreamball)** next so anyone can summon it in-scene;
DTD4 when we test a headset; DTD5/6 are the cathedral.

Scrolls: `lib/devpanel.js`, `devterm-mobile.js`, `/ballroomdevterm`, `18_ballroomdevterm`,
`15_self_upgrading_loop`.
