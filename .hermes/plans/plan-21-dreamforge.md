# Plan 21 — THE DREAMFORGE: one entry point, one account, one memory, two surfaces

**Drafted:** 2026-08-26 · **Executor:** Fable · **Directive:** "an entry point for various users + their
memory system/account for a forge — Dreamforge. How to bring the forge into dreamfield3, or put
dreamfield3 into forge, for full-stack multiplayer."

---

## The fork, answered

Master posed it as "bring the forge into dreamfield3, OR put dreamfield3 into forge." The honest
answer is **neither** — and the reason is already measured in the codebase:

- The Forge is a **workshop** — a desktop tool, metre-scale, its own camera, a 7,980-line editor.
- Dreamfield3 is a **world** — a VR/3D globe, 63.71 km units, a fly-camera.

`server/index.js:66` already warns why they can't share a room: *"field = the dreamfield's OWN room
(its units are 63.71 km — mixing with metre-scale walkers put peers inside the Earth)."*

So merging the two renderers is the wrong move. The right move is a **shared entry point** that
unifies identity + memory + inventory, and lets a user enter EITHER surface with the SAME account.
The forge stays where you MAKE things; dreamfield3 stays where you PLACE and EXPERIENCE them. The
bridge is the asset/inventory union — which `rnd/DREAMFORGE-LAYERS-X10.md` already scoped.

This is exactly the doc's one-line test: *"Does this let a thing keep its own identity while moving
between surfaces?"* A ball made in the forge, held in the inventory, placed in dreamfield3, must be
the same ball the whole way.

---

## What already exists (this is NOT greenfield)

| Concern | Already built | Where |
|---------|--------------|-------|
| **Account / identity** | IdentiKey (Ed25519, portable key) | `farmforge/lib/identikey.js` |
| | Hypersigil (Ren/Bija/Tonal/Telos classification) | `server/services/hypersigil.js` |
| | Passport (dojo hero card, signed) | `farmforge/lib/passport.js` |
| | Harness (profile + inventory + social + prefs) | `server/services/dreamfield-harness.js` |
| **Memory** | Semantic recall (TF-IDF, per-agent) | `server/services/agent-memory.js` |
| | Corpus recall (POEM + rnd + plans) | `server/services/recall.js` |
| | Markdown vault (wikilinks + backlinks) | `server/services/vault.js` |
| **Forge** | Workshop editor + content browser | `public/forge/index.html` |
| | Multiplayer transform relay | `server/services/forge-relay.js` |
| **Dreamfield3** | R&D world (globe, sun, moon, streams) | `public/dreamfield3/` |
| **Entry points** | Staging lobby | `public/lobby/` |
| | "make your account" skroll | `/my-skroll` |

The pieces exist. What's missing is the **front door that ties them together** and the **asset
bridge** that lets a thing travel forge → inventory → dreamfield3.

---

## Phases

### P1 — The Dreamforge entry point (the front door)
A single landing page `/dreamforge/` that:
1. Mints or restores the IdentiKey (the account — one key, all surfaces).
2. Loads the harness (profile, inventory, prefs, social) — the account's state.
3. Surfaces the memory (agent-memory recall + vault) — the account's history.
4. Two doors: **"Enter the Forge"** (workshop) and **"Enter the Field"** (dreamfield3 world).

Mostly wiring existing pieces, not new code. This is the "entry point for various users."

### P2 — One account, one memory
- The entry point is the single place a user mints/restores their key, so the SAME identity rides
  into forge, dreamfield3, and every other scape.
- The memory (agent-memory + vault + recall) is surfaced under one roof, keyed to the account.

### P3 — The asset bridge (forge → dreamfield3)
- Forge "Save as ball" → inventory (already P5 in DREAMFORGE-LAYERS-X10).
- Dreamfield3 places any inventory ball (already P4 in that doc).
- This is the "thing keeps its identity across surfaces" test, made real.

### P4 — Full-stack multiplayer (unified presence)
- Both surfaces are already multiplayer, but in different rooms (`world-tree-forge` vs
  `world-tree-field`) at different scales.
- Add a **unified roster** that shows "who's in the forge" and "who's in the field" in one list,
  even though they're in different rooms. Presence, not co-location — you can't stand next to
  someone across a scale boundary, but you can see they're here and warp to their surface.

---

## What I am deliberately NOT doing

- **Merging the two renderers.** Different camera models, different scales. The forge is a tool,
  dreamfield3 is a world. They share an account, not a scene graph.
- **A new memory system.** Three already exist (agent-memory, recall, vault) and `vault.js` already
  documents the "three stores that look like one" failure. The entry point *surfaces* them; it does
  not add a fourth.
- **A new identity system.** IdentiKey + Hypersigil + Passport + harness already cover it.

---

## The one-line test

> A ball made in the forge, held in the inventory, placed in dreamfield3, and handed to a friend
> must be the same ball the whole way — same hash, same classification, same story.
