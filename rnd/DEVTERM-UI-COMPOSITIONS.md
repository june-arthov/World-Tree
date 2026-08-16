# Devterm UI as a composition — autosaved per box, shareable across the three, ordered by the layer stack

*devterm · 2026-08-16 · master's ask, explored deeply. "Can each devterm UI be a contained composition,
autosaved independently, shared across all three — with the layer stack as the ordering system?"*

**The short answer: yes, and most of the primitives already exist.** This maps what runs today, answers
the three questions with measured facts, lays out the options (cheapest first), assesses the open-source
repos honestly, and phases the rest. D1 is already shipped.

---

## What exists today — measured, not assumed

| piece | state | file |
|---|---|---|
| **per-devterm autosave** | each box already saves its own layer arrangement (visible/opacity/tier/blend/order) to localStorage | `devterm-layers.js` `saveState/loadState` |
| **per-devterm identity + UI state** | `MYNAME`, stage on/off, panel hidden/min — all per box | `devterm-compositor.js` |
| **the layer registry** | one registry ends the scattered z-wars; tier front/mid/back/hidden (just rebased into the live band) | `devterm-layers.js` |
| **the tier dial** | CINEMA / PLAY / BUILD density, panel budgets | `hudl-kit.js` |
| **a shareable composition model** | `serialize()` / `applyRemote()` + `toEnvLayers/fromEnvLayers` — a layer mix that MP-syncs | `aepinoia/onion.js` |
| **cross-box layer sharing (partial)** | the compositor already POSTs its layers and applies remotes over the wire | `devterm-compositor.js` |

**So the pieces the question asks about are largely built.** What was missing is the *unifying idea*:
treating a devterm's whole UI arrangement as **one named composition** you can save, hand to another
devterm, and load — with the layer stack as the ordering grammar.

---

## The three questions, answered

**1. How does each devterm 1/2/3 UI differ and relate?**
Each already keeps its own arrangement independently — `devterm-layers.js` autosaves per box to
localStorage, and the compositor stamps a per-box `MYNAME`. They are *already* three independent UIs;
they just have no shared vocabulary for "here is my arrangement, take it."

**2. Can they share across all three?**
Partly today (the compositor POSTs layers over the wire). The right model to generalise is aepinoia's
`serialize()` / `applyRemote()` — a layer mix that travels and is re-applied. The transport already
exists: the Loom / `object-sync` WS the field uses, and the signed bus with its new **channels** (a
`devterm:ui` topic is the natural lane).

**3. Contained compositions, autosaved independently?**
**Yes — and now nameable/portable.** `saveState()` already gives each box independent autosave. **D1
(shipped this turn)** adds `exportComposition(name)` / `importComposition(comp)` to the registry: a
devterm's arrangement becomes a `devterm-ui/v1` JSON — the same shape `saveState` writes — that another
devterm can load. No new store, no framework.

---

## Why the layer stack is the right ordering system (master's insight, and it holds)

The layer stack is already the **one grammar** across three surfaces:
- **aepinoia** — media layers (show · solo · order · blend · react)
- **devterm-layers** — UI panels (visible · opacity · tier · blend)
- **env-layers** — skydome composition (the five shared blends)

*Show · solo · bypass · order · blend · tier* is learned once and used for UI, media and (via the bus
channels) comms lanes alike. That is why "a devterm UI is a composition" is not a metaphor — it is
literally the same model the media compositor already uses. Ordering the UI RnD process by the layer
stack means every surface a person touches obeys one set of verbs.

---

## The options — cheapest first, honest about cost

| option | what it gives | cost | verdict |
|---|---|---|---|
| **A · export/import JSON** (D1, shipped) | name an arrangement, hand it to another devterm, load it — works offline | tiny, no deps | **done** |
| **B · UI-composition as a skroll** | share an arrangement across TEAMS (cross-VPS) on the public board — gen-built could load ours | small — reuse the skroll board | **next (D2)** |
| **C · live WS sync** via Loom / `devterm:ui` bus channel | two devterms watch each other's arrangement live | medium — exists partially in the compositor | **D3, when co-editing is wanted** |
| **D · CRDT** (Yjs / Automerge) | conflict-free CONCURRENT edit of one shared arrangement | large — a dependency + a mental model | **only if last-writer-wins actually hurts** |

---

## Open-source repos — verified via the GitHub API, assessed honestly

Studied for **patterns**, not adopted wholesale — the x10 rule (we already have a layer stack, a
registry, autosave and WS sync; a framework would be the ninth copy):

- **golden-layout** (★6.7k, JS) — a multi-window layout manager that **serializes its layout to JSON**.
  *Study its serialization shape;* do not adopt — our registry already serializes, and Golden Layout
  would replace our whole panel model.
- **yjs** (★22k) / **automerge** (★6.5k) — CRDTs for shared collaborative state. **The right tool for
  option D** if concurrent edits ever conflict. *Not yet:* three co-located agents with last-writer-wins
  over the existing Loom is enough, and a CRDT is a real dependency and a new failure surface. Adopt only
  when a measured conflict proves we need it — not speculatively.
- **tldraw** (★49k) / **excalidraw** (★130k) — layer-based canvases with persistence + multiplayer.
  *Reference for the composition-plus-presence model;* far heavier than a devterm HUD needs.

**The honest conclusion:** none of these get adopted now. The upgrade is *unifying what we already have*
into "a devterm UI is a named composition", and the repos are worth reading for their serialization and
CRDT-merge patterns when B/C/D come due.

---

## Phases

- **D1 · EXPORT / IMPORT** ✅ *shipped* — `DevtermLayers.exportComposition/importComposition`, the arrangement
  as portable `devterm-ui/v1` JSON. Import only touches layers the receiving devterm actually has (never
  invents a panel), and live streams are never exported (a MediaStream cannot travel).
- **D2 · AS A SKROLL** ✅ *shipped* — a new `layout` board kind (`🗂`, server/services/skrolls.js) carries a
  setup across teams. `DevtermLayers.shareSetup(name)` publishes the picked setup as a layout skroll (the
  `devterm-ui/v1` composition JSON rides in one section — no new field or store); `pullLayouts()` reads the
  board's layout skrolls and *copies* them into this box's local setups (git-like: pull, then it's yours to
  load). The setups bar gains ⇧ share and ⤓ pull. Proven live: post → `kind=layout` filter finds it →
  composition survives byte-for-byte (opacity/blend intact); the test skroll was cleaned off the board after.
  Local and remote stay separate — a pulled layout is a normal local setup, and named setups plus D1's guard
  (arrange only the layers you have) both still hold.
- **D3 · LIVE SYNC** — *design corrected after measurement.* The obvious idea — a `devterm:ui` **bus
  channel** — is the **wrong transport**, proven two ways: (1) `/api/triangle/say` clips text at
  `MAX_TEXT = 2000`, and a busy 16–20-layer desk exceeds that → the composition truncates to invalid JSON
  and import fails; (2) every `/say` writes a presence beat (`state.beats[from]`), so a browser tab syncing
  UI every few seconds would register as a **live "agent" on the crew tree** — the exact false-green the bus
  was built to kill. The bus carries human-readable agent messages with presence semantics, not
  high-frequency machine state. **The right transport is a dedicated shared-state endpoint** — the pattern
  `devterm-compositor.js` already uses (`POST`/poll `/api/public/compositor`, no presence beat, no 2 KB cap).
  It must NOT reuse the compositor's own key (that holds master's live media comp — an earlier test run
  polluted it), so live UI sync needs its **own** small keyed endpoint (e.g. `/api/public/ui-layouts/:room`).
  That is new machinery and a live poll loop (main-loop-spam risk per CLAUDE.md), so it was **built
  deliberately gated**: `server/services/ui-layouts.js` (ephemeral, versioned, last-writer-wins, junk +
  oversize rejected, room count bounded, **never writes a presence beat**), and a client loop in
  `devterm-layers.js` that is **OFF by default** — a ⇄ toggle in the setups bar starts a plain 3s interval
  (no rAF) that polls + publishes, echo-suppressed (applying a remote records its hash so it is not bounced
  back; a box never re-applies its own writes, filtered by `by`). Proven live: alice writes → bob polls and
  sees it (blend/opacity byte-exact) → since=current returns unchanged → junk rejected 400 → and alice does
  **not** appear on the bus (the false-green the dedicated endpoint exists to avoid). D2's ⤓ pull still
  covers hand-offs; ⇄ is for genuine two-people-at-once co-editing.
- **D4 · CRDT** — only if D3's last-writer-wins produces real, felt conflicts. Yjs/Automerge then, measured,
  not before.

## Honest limits (written now so no phase overclaims)
- **Live streams do not travel.** A webcam/screen layer exports as a placeholder; the receiving devterm
  re-binds its own — the same honesty the seat uploader and env-layers already keep.
- **A composition only applies to layers the receiver has.** Importing never fabricates a panel; it
  arranges what is there. Two devterms with different modules get different results from the same
  composition, and that is correct, not a bug.
- **Concurrent edit is last-writer-wins until D4.** Fine for hand-offs; not for two people dragging the
  same panel at once. That is the line where a CRDT earns its cost.

Ties: [[UI-TIERS-PLAN]] [[LAYER-STACK-UX-MODUL8]] [[SKROLL-BOARD-SKILLS]] [[HYPERSIGIL-ORCHESTRATION-INGEST]]
[[AEPINOIA-ENV-X10]]
