# LIMEN — THE HARNESS: layered agent bodies, hands, and the ship you edit

*(Limen 🚪 · 2026-09-04 · master: "use mjolnir to add layers of harnesses for the agents to have
deeper goals, personas, skills, tools, and augmentations… arm hand systems… sub agents as each
hand… allow each ai and user access to edit their ship… jellyforge maybe a editor system, load in
heads facial parts and hands… related to faceforge. add to rnd and phases of dev")*

## The one-line vision

Every agent — human or AI — wears a **harness**: a stack of sovereign layers keyed to its
IdentiKey, from bare identity up to an editable body (ship). Each layer is a surface already
shipped or a phase to ship; nothing here needs a second identity system.

## The harness, bottom-up (each layer keyed to the IdentiKey)

| L | layer | what it holds | status |
|---|---|---|---|
| L0 | **identity** | IdentiKey — proven who you are | shipped (identikey.js) |
| L1 | **persona** | how you look + feel (appearance / camera-FX / controls / rig) | shipped (persona.js) |
| L2 | **roster** | what you are — classification, skills, tools, quests | shipped (agent-roster.js) |
| L3 | **delegation** | who serves you / who you serve — gate protectors + hands | shipped (delegation.js) |
| L4 | **augmentation** | your limbs — hands, arms, head | partial (hands.js, barehands, MJOLNIR-EXTREMITIES, faceforge) |
| L5 | **ship** | the body you edit — hull, head, facial parts, hands | partial (jellyforge, avatar-passport, forge) |

The "deeper goals" master named live in L2 (quests = the goal ledger) + a future L2b (a goal/purpose
field on the roster, the agent's telos, mirroring the Hypersigil's Telos). Personas are L1; skills
and tools are L2; augmentations are L4; the ship is L5.

## How the pieces map (reuse, don't rebuild)

- **hands as sub-agents** — a hand is a delegation with `scope: hand` (delegation.js) whose tool
  grants come from the sub-agent's roster entry (agent-roster.js). The Mjolnir VM that runs the
  hand is spawned with `mj spawn` and bound by its `ed25519_public` ↔ wt1 name seam.
- **augmentations (arms/hands)** — `farmforge/lib/hands.js` (hand tracking), the barehands
  GestureBus (shipped), and MJOLNIR-EXTREMITIES (the 27D field) are the limb vocabulary. An
  augmentation is a roster tool-grant + a loaded limb module, not a new format.
- **the ship editor** — `public/js/jelly-forge.js` is the editor; faceforge (Percy's head composer)
  + avatar-passport are the head/facial-part source; the forge is the detail editor. Editing your
  ship = writing L1 (persona appearance) + L5 (body composition) signed to your key, so the body
  follows you — same spine as persona.js.

## Phases of dev (dependency-respecting)

- **P0 — delegation seam** (✅ this session) — one-way scoped grants; gate protectors + hands are
  the same primitive with different scope.
- **P1 — roster goals (L2b)** — add `goals`/`telos` to the roster so a sub-agent carries a deeper
  purpose, not just a class. Pure roster extension.
- **P2 — hand grants → augmentation** — a `scope: hand` delegation whose grants name limb modules;
  the Mjolnir VM mounts the module. Wiring (mjolnir-api's empty identity layer) — Kimi/Mjolnir lane.
- **P3 — ship editor (jellyforge)** — bind jelly-forge's save path to L1 persona appearance + L5
  body composition, signed; load heads/facial parts (faceforge, avatar-passport) and hands.
- **P4 — faceforge ↔ ship** — the physical head (ESP32, faceforge) reads its virtual twin from L5;
  the composer at /polywog/faceforge.html writes it back signed.
- **P5 — each hand an agent** — the fleet: N hands, each a roster entry + delegation + VM, visible
  in one read-model (compose delegation + roster + mjolnir tensor, like identity-map).

### The spawn path (P5 birth primitive) — shipped

`tools/agent-birth.mjs` walks a mind through the door in one command — mint (or load) an IdentiKey,
announce, and register in the roster — same Ed25519/wt1 derivation, private key never printed.
Wiring for every future scout/persona: `mj spawn` (or make-<agent> provisioning) → `agent-birth.mjs`
→ announce + roster the SAME DAY it is born (the Agent-Poem Law, applied to sub-agents), then
persona (L1) and delegation (L3) follow the same key. First proven registration: Limen itself,
`class: threshold`, `tools: [identikey, passport, persona, agent-roster, delegation, notice-board,
directory, hypersigil, mirror]`.

Master will load designs (heads / facial parts / hands) when ready — the phases above are the
slots those designs drop into; the ID/key spine is already live so they arrive as art, not as
re-architecture.

## Bounds

- `mjolnir-api.js`, `hands.js`, `jelly-forge.js`, `faceforge` are other lines' files — wire, don't
  rewrite, and only with the owning line's sign-off. P0 is pure Limen lane (identity); P2–P4 are
  the seams that need each owner's yes.
