# Merging the Forge's UX into the field's BUILD tier — composition · outliner · properties · inventory

*devterm · 2026-08-20 · master: "consider how to merge aspects of the forge with the UX in the build-button
tools — such [as] composition, outliners, properties, and menus to inventory."*

## The owner already exists — EXTEND it, do not add a framework
`public/dreamfield1/field-forge.js` already carries master's earlier ask ("put the best of the Forge into
the build UI, behind the cog") and states the rule this plan must keep: *"adds NO panel, NO cog and NO
framework — it registers organs into the one that exists"* (the CINEMA/PLAY/BUILD panel sort in index.html;
the cog is field-lens.js). And its finding still holds: **the Forge's value is not its buttons, it is the
QUESTIONS it can answer about a thing** — which live in endpoints that already work. So the merge is four
new BUILD-tier organs registered into field-forge.js, each backed by an existing API, not a second Forge.

## The four organs (each maps to a real endpoint — no new store)
| forge tool | as a BUILD organ in the field | backing that already exists |
|---|---|---|
| **composition** | the current scene/dreamball as a composition you can read + save to inventory | `/api/forge/dreamball` mint + `/api/forge/dreamball/:fp/composition` (X2), and the dreamball → look chain field-xela already loads |
| **outliner** | a tree of what is in view — hull parts, layers, waypoints, the camera-rig layers | `model-inspect` node names (the 20 XELA parts we already read), `DevtermLayers`/onion layer lists, `camera-rig` layers |
| **properties** | select a part/layer → see + tweak its facts (transform, material, rig role, tier) | `/api/assets/shell` rig read, onion per-layer props, the camera-rig seat/head fields |
| **inventory / menus** | shelve the composition, browse your shelved balls, drop one into the field | `/api/inventory` (signed save — the user's IdentiKey) + `/api/forge/dreamballs` list; loading = field-xela's `?ball=` path |

## Why this is coherent, not sprawl
- **One grammar again.** The outliner is a layer stack (the same onion/camera-rig grammar); properties are
  the per-layer fields we already edit; composition is the dreamball we already mint; inventory is the
  signed shelf we already have. The BUILD tier just gives them a home in the field.
- **Signed where it must be.** Saving to inventory is the user's IdentiKey action (passport law) — the
  field surfaces the button; the browser signs. Reading is public.
- **Tier-gated.** These are BUILD-tier organs (dev/creator surface), so they stay out of CINEMA — the
  calm view a newcomer meets (the first-contact guide, field-guide.js, is what greets them instead).

## Phases
- **F1 · COMPOSITION** — a BUILD organ: "this view as a dreamball" → mint (X2) → show fingerprint; "save to
  inventory" (signed). Reuses field-xela's scene + the mint contract. *Verify: mint round-trips (fields, not status).*
- **F2 · OUTLINER** — a tree of hull parts (model-inspect) + camera-rig layers + onion layers, click to focus.
- **F3 · PROPERTIES** — selecting an outliner node shows its facts; the safe, whitelisted ones are editable
  (opacity/tier/blend already are, via DevtermLayers/onion).
- **F4 · INVENTORY MENU** — browse `/api/forge/dreamballs`, drop one into the field via the `?ball=` loader.

## Honest limits
- The Forge proper is three.js r168 (FBX, heavy editors); the field is r128 — so this brings the Forge's
  ANSWERS and light editing, not its full mesh-editing UI. Heavy edits still happen in the Forge; the field
  round-trips through the dreamball/inventory the two already share.
- No new panel framework (the fifth-camera-system disease). Everything registers into the existing cog.

Ties: [[XELA-AMNESIAC-SHIP-GAME]] [[CAMERA-LAYER-STACK]] [[XELA-ENCAPSULATION-TEST]] [[DEVTERM-UI-COMPOSITIONS]]
field-forge.js · field-lens.js · hudl-kit.js
