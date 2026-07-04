# DESIGN.md — Xibudojo / World-Tree brand contract

The ONE visual contract. Both AIs (Forge/Loom), every scape, and every module read this **before adding
UI**. It DESCRIBES what `public/js/theme-override.js` + the shared libs already do and sets the rules
that stop the sprawl. Tokens live in `public/farmforge/lib/design-tokens.css` (`var(--…)`) — reference
tokens, never hardcode. (Pattern ingested from `nexu-io/open-design`; see `rnd/OPEN-DESIGN-INGEST.md`.)

## Two surfaces, one language
- **FRAME** — the dashboard / devterm / command console (pillar A). Tight, structured, Inter, violet accent.
- **SCAPE** — the walkable 3D worlds + scenes (pillars B/C). Dark mythos, cyan/gold, larger type, glow.
They share spacing, the z-index ladder, motion, and the semantic colors (success/warn/danger).

## 1. Color tokens
**Frame** (from theme-override.js): `--bg` #0f1115 · `--bg-2` #16181d · `--text` #f7f8f8 ·
`--text-dim` #6b7280 · `--text-mute` #4a505c · `--accent` #7170ff · `--border` rgba(255,255,255,.06).
**Scape** (mythos): `--scape-bg` #05060a · `--ink` #dfe8f5 · `--cyan` #5ac8ff · `--cyan-lit` #9fe6ff ·
`--gold` #ff9a3c · `--violet` #c08bff.
**Semantic (shared):** `--ok` #37e06a · `--warn` #ffb84d · `--danger` #f85149.
Rule: CTA/emphasis = accent (frame) or cyan/gold (scape); body copy on `--text`/`--ink`; status uses semantic only.

## 2. Typography
Families: `--font-sans` Inter/system-ui · `--font-mono` JetBrains Mono. Scale (px): 9 / 10 / 11 / 13 /
15 / 18 / 24. Frame runs small (9–13); scape HUD runs 12–15. Weights 400/600/700/800/900.

## 3. Spacing & radius
Spacing rhythm: 4 / 8 / 12 / 16 / 24 / 32. Radius: `--r-sm` 4 · `--r-md` 6/9 · `--r-lg` 12/14 (pills).
Align to the rhythm; no ad-hoc offsets.

## 4. Z-INDEX TIER LADDER  ← the headline fix (kills the 99999 war)
Census found 33 modules at `z:99999`, a scramble up to `100010`, and MAX-INT values `2147483646`.
That's the #1 sprawl bug. Use these NAMED tiers only — `z-index: var(--z-panel)` — never a raw number:

| token | value | for |
|---|---|---|
| `--z-ground` | 0 | the 3D canvas / scene |
| `--z-scene` | 5 | in-scene 2D overlays (labels, sigils) |
| `--z-hud` | 40 | HUD chrome — status, buttons, roster, dock |
| `--z-panel` | 200 | floating panels (bridge, layers, wishwell folders) |
| `--z-overlay` | 1000 | modals, name gates, fades |
| `--z-toast` | 4000 | toasts / transient alerts |
| `--z-summon` | 9000 | must-see-now (rare) — above all normal UI |

Nothing goes above `--z-summon`. MAX-INT is banned. Migration is forward-going: new UI uses the ladder;
the census chaos gets migrated opportunistically. This is enforced by convention + code review (Archimedes).

## 5. Components (the idioms our shared libs already converge on — match them)
- **Round HUD button:** 34–44px circle/rounded-square, 2px accent/cyan/gold border, soft glow, `:active`
  translateY(1px). (guidebutton 🧙, wishbutton 🌠, bleevr 🌉, wishwell.) Corner-stack, don't pile at one spot.
- **Floating panel:** dark translucent bg, 1px accent border, `--r-lg`, `--z-panel`, a header row with an ✕.
- **Grabbable module:** the `draggable.js` grip (⠿) + gold-dash hover outline; persists position.
- **Status dot:** 9–11px circle, `--ok`/`--warn`/`--danger`, `0 0 6px currentColor` glow.
- **Room/scape UI gate:** anything fixed to body must hide outside a room (`body:not(.room-open)`),
  or live in `#room-hud-overlay` / carry `.scape-ui`. (CLAUDE.md rule — don't leak onto landing.)

## 6. Motion
Language: chime on action, glow-pulse on summon/live, 0.15–0.3s ease on hover/toggle, a gold ring on a
wake-word/summon. Tone-mapping ACESFilmic + IBL for scapes (scapeenv). Keep motion purposeful, not decorative.

## How agents use this
Before adding any UI: pick the surface (frame/scape), reference `design-tokens.css` vars (never hardcode
color/z), match a §5 component idiom, gate scape UI to the room. New floating panel → `--z-panel` + add
its id to the room gate. That's the contract — the rest is decoration.
