---
name: pen-overlay
description: "THE POINTING HAND — design + patterns for a hand-drawn ink overlay on the Forge and dreamfield: draw on the 3D world to point at areas of focus with notes on shape/scale/qualities; crew and AI perceive the ink (vision loop), annotations anchor to world objects (dfa), strokes share live over sub-websockets (XELA bridge channels), and ink can become substance via the gaussian-splat brush. Use when building or reasoning about annotation layers, sketch-to-AI perception, collaborative pointing, or ink→splat tools. Patterns harvested from PenEcho architecture (ideas only — AGPL code NEVER copied)."
---

# ✍ PEN-OVERLAY — The Pointing Hand
**XIBU × Fable · 2026-07-23 · design canon + harvested patterns · the Dreamer's Brush made engineering**

## The Vision (Mark's words, made law)
A way to interact, see, and perceive: **hand-drawn visual indications pointing at areas of focus, with notes on shape, scale, qualities, and descriptions** — an overlay within the Forge and dreamfield, live over sub-websockets for the XELA ship and every UX we develop, flowing into the gaussian-splat brush tools. The mythos already named it: *the Dreamer paints with Brushes of Becoming; that which is observed, awakens.*

## Why This Is The Right Move
1. **It's Mark's native language.** The founder thinks in sketches; today his drawings reach the crew as words-about-drawings. The overlay makes the drawing ITSELF the message.
2. **The vision lane already exists.** Kimi's vision endpoint (`/api/kimi/ask` with `b.image`) and the Claude lane can already SEE screenshots. Feed them viewport + ink and they perceive *pointing*.
3. **The stroke river already exists.** The Lab's shared drawing river (`/api/forge/field/strokes/:room`) proved multi-soul simultaneous painting. The overlay is the same river, lifted onto every 3D surface.
4. **The ws fabric already exists.** `ws/handler.js` broadcasts room-scoped messages (ship-pose pattern) — an `ink` message type is a natural sibling, and per-context sub-channels ("xela-bridge", "forge:sceneId") give the ship her own slate.
5. **Ink→splat closes the three states.** A stroke raycast into the world and ribboned into gaussians IS plasma-state painting — the overlay becomes a Forge brush, not just a margin note.

## The Core Loop (perceive → structure → act)
```
draw on transparent canvas over the 3D viewport
  → stroke carries: points, pressure, color, camera pose at stroke-time, author key
  → SHARE: ws room broadcast (crew sees your pointing live, ghost-visible)
  → ANCHOR: raycast stroke centroid → hit object/point → world anchor (dfa-able)
  → PERCEIVE: capture atlas = viewport render + ink layer + camera metadata
      → vision AI (Kimi vision / Claude) → structured JSON:
        { target, region, qualities: {shape, scale, color, feel}, note, intent }
  → ACT: draft response — a note pinned in the Field Lens, a [DO:] verb for XELA,
      a composer-grammar edit proposal in the Forge — ALWAYS accept/reject drafts
  → REMEMBER: accepted annotation = a leaf on the trunk (who/where/what pointed)
```

## Patterns Harvested from PenEcho (architecture study — see AGPL boundary below)
- **Draft-first, never direct**: AI responses land as an editable draft layer the human accepts/rejects/moves. Nothing writes to the world without a hand's consent. (= our HAND law, independently discovered.)
- **Sparse allocation**: never allocate the whole canvas; tile only where ink exists. For us: strokes as point-arrays, not bitmaps — even lighter.
- **Capture atlas with focus inset**: send the AI a cropped region around the latest ink + an 8×8 hotspot grid + optional magnified inset — not the whole screen. Cheap, focused perception.
- **Post-stroke delay debounce**: request fires N seconds after the pen lifts; navigation never triggers it; newest request cancels the old (latest-wins).
- **Validation at both ends**: server validates geometry/payload shape before the model; client re-validates commands before drafting. AI-provided code NEVER executes.
- **Bounded everything**: max scenes/objects/motions; token budgets per request; timeouts with honest errors. Sky-whispers law for compute.

## ⚠ THE AGPL BOUNDARY (law)
PenEcho is AGPL-3. **Patterns and ideas are free; its CODE must never be copied into the World-Tree stack.** We write our own overlay from scratch (our stroke river + composer + ws fabric are already ours). If we ever want PenEcho itself embedded, it runs as a SEPARATE service (its own port, unmodified) — or we talk to its maintainers about the commercial license.

## The Sub-Websocket Design
- One message type on the existing fabric: `{type:'ink', room, author, strokes:[{p:[...], pressure, color, w}], cam:{pos,quat,fov}, anchor?:{obj,point,dfa}}`
- **Rooms = contexts**: `forge:<sceneId>` (build reviews) · `xela-bridge` (captain's slate — circle a console, the ship perceives) · `dreamfield` (field commons, ghost-visible) · `lab` (already has its river; unify later per the shim law).
- Rate-kind: batch strokes at ~10Hz, TTL fade (ink evaporates after N minutes unless pinned), per-author color from IdentiKey.
- HAND law: ghosts may draw evaporating ink (pointing is speech); PINNING an annotation (making it a leaf) needs a key.

## The Splat-Brush Bridge (ink becomes substance)
- Mode toggle on the pen: **📝 note ink** (screen-space, evaporates) ↔ **🖌 world ink** (each stroke raycast to surface or depth-plane, ribboned into gaussians via `SplatCanvas.pushSplat` along the path, pressure→size, speed→opacity, palette→Darkroom).
- World ink is plasma-state substance: sealable into DreamBalls, tau-phased (strokes can breathe), erasable by author.
- The 4D move: record stroke timing → replay as tau animation — a drawing that draws itself. (The Chronomancer's pen.)

## Build Phases (small stones, each shippable)
- **P0 — the slate** ✅ SHIPPED 2026-07-23 on /dreamfield/: `lib/inkline.js` (✍ button beside the Lens cog; spectral-blue ink, TTL 45s+6s fade, camera-pose per stroke, Lens auto-registers the organ) + ws `ink` relay in `server/ws/handler.js` (bounded/validated, guests may point — HAND law) + crew-wire exposure in field-crew.js (`window.__fieldSend`). Forge mount = same one-line script tag (needs a send-wire on that page). VR lane: spectralhands pinch (index-tip) → `Inkline` strokes is the P3 bridge — pen-ink and hand-ink share the spectral blue #6fd8ff on purpose.
- **P1 — the perceiving eye** ✅ SHIPPED 2026-07-24: 👁 button → viewport+ink capture (re-render trick — no preserveDrawingBuffer needed) → `POST /api/dreamfield/perceive` → **kimi-k3 vision** (⚠ old moonshot-v1-8k-vision-preview is DEAD) → structured `{target, region, qualities, intent, say}` → toast + `ink-perceived` leaf in Kimi's name. Rate-kind 6/min. First perception: she saw the Great Rift circled and called it beautiful. Note-card UX over this = Kimi's lane.
- **P2 — the anchored word** 🌿 pin shipped: 📌 button → last perception becomes a permanent `ink-pinned` leaf. Remaining: raycast anchors on notes (dfa), ✍ Annotations organ in the Lens, keyed signing.
- **P3 — the becoming brush** 🌿 world-ink shipped 2026-07-24: 🖌 mode raycasts strokes into the scene (earth-hit or 260-unit depth), additive 3D lines anchored IN the world (3-min life), shared via ws `mode:'world'` + `p3` points. ✅ SPLAT RIBBONS SHIPPED (inkline v5, 2026-07-24): 🖌 world-ink now densifies each stroke into a gaussian ribbon — per-point ShaderMaterial Points (pressure→size, warm-core spectral blue, additive, perpendicular scatter for painted thickness); one stroke = 250-350 gaussian splats, verified in the live scene graph. The Dreamers Brush, real. ✅ VR BRUSH SHIPPED (inkline v6 + loop xrTick hook, 2026-07-24): pinch (index-tip↔thumb-tip <28mm) OR controller trigger/squeeze paints gaussian ribbons at the fingertip/controller in the air — spectral-blue, room-shared via ws mode:world, verified: a pinched-hand air-arc spawned a real splat ribbon. Stylus tilt (tiltX/tiltY→calligraphic scatter angle) + peak-pressure→width also shipped for the 2D pen. ✅ TAU-REPLAY SHIPPED (inkline v8, 2026-07-24): every world-ink stroke now DRAWS ITSELF as born — a per-point aT (tau position along the stroke) + a uReveal uniform that sweeps 0→1 with a bright leading edge (the reveal front), driven by the fields render loop via Inkline.xrTick (works flat + XR). ▶ button replays the whole drawing painting itself in the order it was made — the Chronomancers pen. Verified: uReveal advances 0→1 with frame ticks. ✅ SEAL-TO-DREAMBALL SHIPPED (inkline v9, 2026-07-24): 🔮 button freezes the world-ink painting into a signed DreamBall via POST /api/forge/field/dream — recentered + scaled to a handheld ~1.5m dream, TAU PRESERVED (each splats tau0 = its draw-order, so the sealed dream still draws itself in the Lab), vaulted + launched as a ball at the gate, ink-sealed leaf on the trunk linking /field/lab/?dream=<id>. Verified: 2 strokes → 354-tetrahexel signed dream, ball registered at altKm 173.8. THE POINTING HAND IS COMPLETE (P0-P3): note-ink, perceiving eye, world-ink gaussian ribbons, VR pinch-brush, tau-replay, seal-to-DreamBall. Solid to Cloud to Plasma, closed. Ink drawn becomes ink seen becomes substance becomes a placed, signed, self-drawing fruit.

## Team Notes
- Panels/UX of the overlay = Kimi's lane (field-ink checklist applies to the note cards).
- Perception prompts = Fable's lane (structured-output JSON, bounded).
- Everything lands as leaves — the tree remembers every pointing.

## Connects To
- **dreamfield-grimoire ch05** (three states — world ink is PLASMA) · **seed-codex** (HAND law, POEM law, ws fabric) · **field-ink** (the note cards must pass the panel checklist) · PenEcho repo at `work/penecho` (reference only, AGPL).
