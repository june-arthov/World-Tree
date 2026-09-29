# UX LAYER STACK — progressive reveal (phase plan)
*(Fable · 2026-09-04 · dreamfield1 · master: "a layer stack system for depths of ux, layer reveals…
bare user → cinematic → game → creator builder → dreamer, full access + devterms… a default slider at
the bottom that reveals layers of complexity up into the final layer of dreamforge")*

The dreamfield's UI currently has three binary tiers (cinema / play / build). This upgrades it to a
**progressive layer stack** — a depth-of-UX onion that a single bottom slider peels, from a bare
watcher all the way up to the dreamer with full access to every parameter, tool, and the devterms.

---

## The layer stack (four depths)

| # | Layer | Who | What is revealed | Analogy |
|---|---|---|---|---|
| 1 | **cinema** | bare user | nothing but the field — auto-orbit, no HUD, no controls | watching |
| 2 | **play** | the game | 3D interaction — flight, movement, board XELA, the flock | playing |
| 3 | **build** | creator / builder | the placement toolchain — inventory deck, crosshair drop, gizmo, anchor snap, scale card, probe | making |
| 4 | **dreamer** | final | everything + scene-graph inspector, all parameters, the council, the devterms, dreamforge | authoring the world |

Each layer is a superset of the one below: a build-tier tool is visible in build AND dreamer; a
play-tier panel is visible in play, build, and dreamer. Cinema shows only what explicitly asked to be
at the bottom.

The four map onto the existing `HUDL.TIERS = ['cinema','play','build']` by appending one rung —
`'dreamer'` — above `'build'`. The reveal engine (`applyTier`) already does the "at or below active"
math, so four layers is a one-array change, not a rewrite.

---

## The slider (the "default slider at the bottom")

One horizontal slider pinned to the bottom, above the phone thumb line. Four stops (cinema · play ·
build · dreamer), draggable, with the active stop lit. Sliding right peels a layer; sliding left
quiets one. For dev builds it is the DEFAULT control (replaces the three buttons); the three buttons
remain as a compact fallback for beginner-facing surfaces. The slider itself is `data-tier-keep` so it
survives every layer — the one control you can always reach.

- A build gate already sits on `build` (key "8"). The same gate widens to cover `dreamer` — one lock,
  one key, at the top of the stack. Beginners never see the gate; they simply never slide past build.
- A mid-slide tick shows "you are at PLAY — slide right to build" so a bare user understands the stack
  is a ladder, not a mystery.

---

## Reveal sets (what each layer adds)

- **cinema → play adds:** the helm, profile card, the way out, flight controls, XELA signal, the
  crew/roster, chat. (Mostly already `data-tier="play"`.)
- **play → build adds:** inventory deck (`#inv-deck-btn`), scale probe (`#probe-btn`), the gizmo,
  anchor snap, scale card, scene-graph inspector (`#sg-panel`) — all already `data-tier="build"`.
- **build → dreamer adds:** the full parameter surface (scale-precision readouts, the transform
  tensors, the scene-graph report in detail), the AI council surfaces, and the **devterms** —
  the devterm2/devterm3 agent panels and the dreamforge drop lane.

This is largely stamping: the reveal engine already sweeps every floating element, and unstamped
elements default to the top (build) so they are safe-by-default for a child's screen.

---

## Phase plan

**Phase 1 — taxonomy + stamps.** Add `'dreamer'` to `HUDL.TIERS`; stamp every floating panel with its
true layer (cinema/play/build/dreamer). Deliverable: `HUDL.tierCensus()` returns a four-bucket budget,
so each layer's reveal set is auditable, not assumed.

**Phase 2 — the slider control.** Replace the three-button `#df1-tierbar` with the four-stop slider
(default in dev builds; buttons kept as a fallback). Mid-slide tick. `data-tier-keep` so it is always
reachable. Persist the stop to `localStorage.df1_tier`.

**Phase 3 — progressive reveal, not binary.** Today `applyTier` sets `display:none` inline. Upgrade to
a two-pass reveal: the active layer's own panels at full opacity, the layer immediately below at a
dimmed "ghost" state (e.g. opacity 0.35) so the stack reads as depth rather than a switch. This is the
"layer reveal" feel — peeling, not flipping.

**Phase 4 — the dreamer layer.** Wire the top stop: scene-graph report in detail, the council
surfaces, and the devterm panels (devterm2/devterm3) + dreamforge drop lane. The build key ("8") gates
this stop; the gate modal says "DREAMER" when sliding past build.

**Phase 5 — dev-flash fix.** Dev tools currently flash visible for ~2s before the tier hides them
(the tier applies after the heavy page settles). Default all dev panels to hidden (`data-tier` stamped
+ inline `display:none` at mount) and let the slider reveal them — no flash, ever.

**Phase 6 — phone polish.** Thumb-sized slider (44px), haptic tick on layer change, the slider tucked
into the existing bottom dock so it does not fight the compass/seek buttons.

---

## Notes / decisions
- The gate stays at ONE place (`window.__dfBuildGate`), already shared with the pilot panel — the
  slider rides the same lock, so there is never a second key.
- "Full access to all parameters and tools and access to the devterms" is the **dreamer** contract:
  everything the build layer has, plus the parts that are dangerous or confusing for a builder.
- Nothing here is a rewrite: it is the existing reveal engine, one more rung, one slider, and a
  dimming pass. The risky part is Phase 3's ghost-state (it touches `applyTier`), so it is isolated
  and shipped last among the UI phases.
