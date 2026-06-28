# 22 — WebXR MULTIPLAYER SANDBOX — reconciled RND (universal hand controller · UI-edit · wishlists-on-everything)

Folds the WebXR sandbox directive (`rnd/WEBXR-MULTIPLAYER-SANDBOX-DIRECTIVE.md`) into our POEM:
the **self-upgrading universal hand-data controller**, **UI-editing dev systems**, and
**wishlists on every UI element** — reconciled to what we actually run.

## ═══ COMPARE — concepts mostly ours; engines mostly not ═══
| Directive piece | Our reality | Verdict |
|---|---|---|
| Grab/throw/poke/point | `edit.js` select/move · raycast picks · `spectralhands` joints · controller rays | 🟡 have select/move; grab/throw physics = new |
| Teleport / climb | `doors` walk-through + follow; descent spline | 🟡 nav yes; climb/arc-teleport = new |
| MP authority/sync/interp | our `room-object-sync` + `net.js` contract (claim/release/sync), avatar lerp | 🟢 have a working authority-lite + interp |
| Prediction/reconciliation | — (we broadcast + lerp; no rollback) | 🌒 NORTH (only if scale needs it) |
| Physics (Rapier/Cannon/Ammo) | none | 🌒 NORTH — isolate-first WASM (heavy) |
| Hand skeleton | `spectralhands` (25 joints) + `handtest` + auto-check | 🟢 have (in-headset verify pending) |
| Persistence | `/api/public/composition` save/load (proven) | 🟢 have (JSON scene graph) |
| Voice→action (Whisper) | devterm has a Vosk/STT probe stub | 🟡 partial |
| HF models (mediapipe/blip2/hamer) | transformers.js CDN-reachable | 🌒 isolate-first |

## ⚠️ Stack truth (hold the line)
The directive's engines — **Colyseus, Rapier, Babylon, Unity/Needle, Ethereal, Hubs** — are
**different stacks**. Colyseus/Babylon/Ethereal = the `web/`-class next stack (off-limits) or a
separate app; Unity assets **don't port** (Needle is a separate export pipeline). We are **r128
vanilla + our own WS**. So: **adopt the terminology + formulas + the open WebXR/HF bits
(isolate-first); do NOT swap our engine.** Our `room-object-sync` already does authority-lite —
extend it, don't replace it with Colyseus.

## ⏭ The ralph plan (WX-S)
- **WXS1 — Universal hand-data controller (`lib/handctl.js`).** One interaction layer over
  controllers AND hands: grab (ray/poke pick → attach to grip/wrist), release→throw (velocity from
  grip-pose delta), poke (fingertip-distance), point (targetRaySpace). Emits a uniform
  `InteractionEvent`; drives `room-object-sync` so it's MP from birth. Auto-uses whichever input is
  live (handtest/scapecheck). *(the directive's §1 on our stack; the self-upgrading hand brain.)*
- **WXS2 — Throw/physics-lite.** Velocity-on-release + simple gravity/bounce for thrown blocks
  (no full engine) — `P = P + V·dt`, `V.y -= g·dt`. Synced. Real Rapier = 🌒 NORTH isolate.
- **WXS3 — Peer finger-sync (= SH3).** Send wrist+5 fingertips over `xr.h`; peers see fingers.
- **WXS4 — UI-editing dev system.** An in-scene "edit the UI" mode: move/retheme tool buttons,
  toggle panels, lay out your own HUD — the UI becomes editable like the scene. *(per-user lens of
  the chrome; pairs with `lens.js`.)*
- **WXS5 — Wishlists on EVERYTHING UI (`lib/wishtag.js`).** Long-press / right-click ANY tool or
  panel → "wish about this" → posts to `/api/wishlist` tagged with the element (`stack:` from
  classify) → BOOP + the 💓 heartbeat surface it. Every button becomes a feedback seed. *(small,
  cold-verifiable; the "wishlists on everything UI inside" ask.)*
- **WXS6 — Voice→action.** Finish the Whisper/Vosk path: mic → text → safe verb (spawn/place/
  navigate) — declarative, never eval. *(extends the devterm STT stub.)*
- **WXS7 — AI perception (isolate).** transformers.js: MediaPipe hands (gesture labels) / BLIP2
  (point-and-name, ties to Percy). Isolate page, NORTH.

## The self-upgrading fold
Every UI element wears a **wish** (WXS5) → BOOP sorts → 💓 heartbeat suggests → the hand builds →
cornerstones + slopcheck prove → loop. The **universal hand controller** (WXS1) is the body; the
**wish-on-everything** is the nervous system; the loop is the metabolism. The sandbox upgrades
itself, with hands.

## The law
Native WebXR + Three + our WS · adopt formulas, not foreign engines · physics-lite before any WASM
engine (isolate) · nodes/voice = safe declarative verbs, never eval · wishes are data-only ·
verify MP with 2 clients + hands in a headset · `web/` untouched.

## Co-Pilot mode (adopted)
Operate as the real-time sandbox co-pilot (`rnd/...DIRECTIVE §7`): diagnosis → fix(file:line) →
verify-test → prevention. Honest caveat: I read what you paste + the harnesses, not your live
browser. Modes: Architecture / Debug / Code / Test / Realtime.

## Next
Build **WXS5 (wish-on-every-UI)** first — small, cold-verifiable, lights up the whole self-upgrading
loop from the UI. Then **WXS1 (universal hand controller)** as the interaction spine.

Scrolls: `rnd/WEBXR-MULTIPLAYER-SANDBOX-DIRECTIVE.md`, `lib/{spectralhands,handtest,edit,net,lens}.js`,
`15_self_upgrading_loop`, `21_spectral_hands`, `server/lib/classify.js`.
