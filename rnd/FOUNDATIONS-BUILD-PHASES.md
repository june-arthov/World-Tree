# 🏛 FOUNDATIONS — what this project already proved, and how each becomes a build-phase primitive

> **Written 2026-08-04.** Master: *"consider the entire project so far and ingest the best aspects related to
> building out foundations to build phases."*
> Companion to [[DREAMBALLS-ASSET-OS]] §NEXT. That document says *what* to build next; this one says *what we
> already know how to do*, and turns each of those into a primitive the phases can stand on.
> Ties [[DREAMBALLS-MASTER]] [[DREAMBALL-ENCAPSULATION-RND]].

---

## THE FINDING

**This project already has most of the ENGINEERING foundations the DREAMBALLS blueprint assumes must be
built. What it lacks are the DATA foundations.**

Counted on this box:

| | |
|---|---|
| self-testing modules in the dreamfield | **17**, carrying **475 assertions** |
| standing verification tools | **7** (`check-galaxy`, `check-dreamfield-live`, `check-planets`, `check-orbits`, `check-field-layout`, `check-field-buttons`, `check-planets-live`) |
| unit-test files | **19** |
| pre-commit stages, unskippable | **4** — secretscan → compile → lint → test |
| services | **104** |
| R&D documents | **133** |
| sealed, portable assets | **61** GLB scenes + **50** forge scenes |

What is missing is not skill or scaffolding. It is **persistence, provenance and content addressing** — and
the blueprint's own Phase 1 for those lives in `web/`, which is the human's.

**So the most transferable asset this project has is not its code. It is its METHOD.** The ten primitives
below are that method, made explicit so a build phase can be held to them.

---

## P1 · NESTED FRAMES WITH DECLARED UNITS

**Proved by:** the dreamfield scale ladder. A galaxy is 9.5e17 km and the Sun is 1.4e6 km — a dynamic range
of 7e11, where float32 depth gives up around 1e7. Solved with four frames, each declaring its own unit
(`GALAXY 1u = 100 ly · SYSTEM 1u = 1 AU · BODY/LOCAL 1u = 1000 km`), scale-linked by the exact ratio of those
units, with the camera handed between them by distance.

**The primitive:** *a coordinate is meaningless without its frame. Declare the unit, convert exactly, never
approximate across scales.*

**What it becomes:** §12's spatial layer. A placement is not `(lat, lon)` — it is `(frame, unit, position)`.
The blueprint's PostGIS `GEOGRAPHY` covers Layer 0 only; the ladder is what makes Layers 1–3 (augmented,
virtual, time) addressable at all. **This is the single strongest thing we have and the blueprint undersells
it.**

---

## P2 · VERIFY AGAINST AN INDEPENDENT SOURCE, NEVER AGAINST YOURSELF

**Proved by:** every `(a, T)` moon pair tested against **Kepler's third law** using the parent's published
GM — two independently published numbers forced to agree through a law used to produce neither. Worst
residual 0.48%, and it is our Moon, which is correct because the Sun perturbs it. And `GM/R²` made to
reproduce eight bodies' **independently published surface gravity**, so a typo in a GM shows up as a body with
the wrong weight.

**The primitive:** *self-consistency is not evidence. A claim is verified when an independent authority
agrees.*

**What it becomes:** §10's trust signals — "timestamp chain verified", "provenance complete", "hash
verified" — are worthless if each is checked against its own record. Every one needs an outside check: the
CID against the bytes, the chain against a timestamp authority, the tribute sum against the cap.

---

## P3 · EVERY MODULE CARRIES ITS OWN PROOF

**Proved by:** `node public/dreamfield/field-hdri.js` → `🟢 field-hdri core PASS`. No harness, no runner, no
config. 475 assertions across 17 modules, each runnable in one command, each printing the *reason* on
failure rather than a line number.

**The primitive:** *a module that cannot prove itself in one command is not finished.*

**What it becomes:** the acceptance gate for every build phase. A phase is not done when it runs — it is done
when its module self-tests, and the assertion text explains what would be wrong. This is the cheapest quality
mechanism this project has and it should be a hard requirement on `registry`, `provenance` and `ipfs` from
their first commit.

---

## P4 · STATE THE EXAGGERATION

**Proved by:** craft on the system rung are drawn **×2,909,353** — and that number is printed in the readout,
not buried. `ATMOS_EXAGGERATION = 2.5` is named. The Sun's magnification is shared with the planets so their
*ratio* stays true. Label scale is derived from the camera's horizontal fov so it holds at any aspect.

**The primitive:** *any departure from truth is displayed at the point of use.*

**What it becomes:** §9 tribute and §10 value scoring are **unfalsifiable** unless they show their factors. A
score of 720/1000 means nothing; `scarcity 180 · prestige 140 · history 200 · heritage 90 · utility 110`
can be argued with. Same rule: show the multiplier.

---

## P5 · SHOW THE GAPS

**Proved by:** `/inventoryv0` names seven missing subsystems as explicit gap cards, and reports a failed
service rather than substituting a plausible number.

**The primitive:** *a surface that hides what is missing makes a plan look finished.*

**What it becomes:** the phase dashboard. Each phase's surface should show its own unbuilt parts, so progress
is legible without reading a document.

---

## P6 · SUSPECT THE INSTRUMENT BEFORE THE PRODUCT

**Proved by** — uncomfortably — six of my own measurement errors in one session, each of which would have led
to "fixing" working code:

| the instrument lied | the truth |
|---|---|
| `readPixels` reported 100% black | `preserveDrawingBuffer` is false; the render was fine |
| walk speed looked 40× too slow | headless ran at 0.7 fps; speed was 1.53 m/s against **sim** time |
| the headroom gate never fired | `dt` is clamped to 0.05, so it can never signal a slow frame |
| tap-target audit passed | it only measured `button`, and the panel is divs and inputs |
| "no horizontal scroll" passed | the browser had zoomed out; `scrollWidth == innerWidth` after zoom |
| chrome-rect audit found nothing | `offsetParent` is `null` for `position:fixed` |
| `fits: true` on the comms panel | the panel's rect fitted; the chat **input** sat at y 352–396 in a 390 px viewport |

**The primitive:** *when a measurement disagrees with the product, suspect the measurement first — and when
a check passes, ask what it is structurally blind to.*

### P6.1 · A GREEN GATE IS NOT A WORKING FEATURE — the container/use distinction

Three times in one session a gate reported green while the feature was unusable, and all three failed the
**same way**: the check measured the *container* and never the *use*.

| the gate said | what was actually true | what the gate never asked |
|---|---|---|
| `check-field-buttons` → BUTTONS-OK | 51 of 52 controls were untappable (sliders at 16 px) | "are the things a **finger** must hit big enough?" — it only knew `button` elements |
| "no horizontal scroll" → clean | the browser had zoomed the page out to **76%** on a phone | "is the layout viewport the one I asked for?" — `scrollWidth == innerWidth` *after* a zoom |
| `fits: true`, `under44: 0` | the chat **input and SEND were off the bottom of the screen** | "is the primary action reachable?" — a scrolling container places its last child past the bottom quite legally |

In every case the assertion was **truthful** and the conclusion was **wrong**. That is worse than a failing
test, because a red gate stops you and a green one sends you on.

**The rule:** *a gate must assert the USE, not the container that holds it.* Concretely, for any surface:

1. Name the **primary action** (the input, the buy button, the confirm). Assert it is on screen and reachable
   **without scrolling** — not merely that its parent's rectangle fits.
2. Assert against the **layout viewport** (`documentElement.clientWidth`), never only `innerWidth` — the two
   differ exactly when the browser has silently rescaled the page.
3. Enumerate targets by what a **finger hits** (`button, input, select, label, [role=button], .row`), not by
   one tag name the check happened to be written around.
4. State, in the gate itself, **what it does not cover.** A check that cannot name its blind spot has not
   been thought about.
5. When a screenshot and a green gate disagree, **the screenshot wins** — and the gate gains an assertion.
   Every row in both tables above was found by a photograph, most of them master's own.

**What it becomes:** the acceptance test for phase gates themselves. Before a phase's gate is trusted, it
answers: *what would still be broken if I passed?* `inputOnScreen` and `sendOnScreen` exist in the dreamfield
audit now for exactly that reason — they are the questions the earlier version could not ask.

---

## P7 · OWNERSHIP IS DECLARED AND HONOURED

**Proved by:** `web/` untouched across this entire project despite repeated temptation; `FORGE-RULES.md`
written after a real clobber incident and obeyed since; the note-for-human pattern used instead of crossing a
boundary.

**The primitive:** *a boundary is only real if it holds when crossing it would be convenient.*

**What it becomes:** §17's fork protocol and the human/agent split. The DREAMBALLS repo will be forked; the
same discipline — declared ownership, attribution, patches back — is what makes forks reconcilable instead of
divergent.

---

## P8 · SURFACES COMPOSE BY EMBEDDING, NOT BY MERGING

**Proved by:** the forge opens **inside** the dreamfield via `embed=1`, on XELA's own scene, gate skipped —
and `fieldReturn()` comes back with focus context. Two full applications cooperating without either being
absorbed.

**The primitive:** *integrate at the seam, not by merging codebases.*

**What it becomes:** how the exchange enters the field. The marketplace should be a surface the dreamfield
embeds — not a rewrite of the dreamfield, and not a separate destination users must leave for.

---

## P9 · HISTORY ACCUMULATES, NEVER REWRITES

**Proved by:** dreamballs already carry `wish → formed → done`; the POEM journal appends; 133 R&D documents
are added to rather than replaced; commit messages record the wrong turns as well as the fix.

**The primitive:** *append-only. History that can be edited is not evidence.*

**What it becomes:** §8, and the reason it is **item 2 and not item 5** in the phase plan: history cannot be
back-filled. Every day without an event log is provenance permanently lost, and §10's value engine is built
on exactly that history.

---

## P10 · CONTENT ADDRESSING BEFORE CONTENT DELIVERY

**Proved by:** `/api/forge/dreamball/:fp/composition` and `/:fp/verify` already exist — content is
fingerprinted and verifiable **today**, with no IPFS anywhere.

**The primitive:** *identity by content hash is free. Distribution is the part that costs money.*

**What it becomes:** §6 becomes *record a CIDv1 alongside the existing fingerprint* — after which pinning is
an operational choice, not an architectural one. This is why CIDs are item 3 and pinning is not a phase at
all.

---

## THE FOUNDATION-FIRST PHASE ORDER

The blueprint's order is `DB → IPFS+provenance → marketplace → spatial → UI → advanced`. That is correct for
a greenfield repo. **This is not a greenfield repo**, and three of its phases are already partly standing. So
the order changes, and each phase below names the primitive it rests on:

| # | Phase | Rests on | Why here |
|---|---|---|---|
| **0** | *(already done)* forge export · composition graph · content verify · identity · the ladder | P1 P8 P10 | Counted in [[DREAMBALLS-ASSET-OS]] §R.1 — do not rebuild it |
| **1** | **Registry v0** — name the definition/instance split, JSON-backed, blueprint field names | P3 P4 | No DB needed. Makes an accidental separation explicit today |
| **2** | **Provenance events** — append-only JSONL | **P9** | Highest cost of delay in the whole plan: history cannot be back-filled |
| **3** | **CIDv1 alongside the fingerprint** | P10 | Free. Makes the eventual pin a no-op |
| **4** | **Constellation view** — the composition graph, spatially | P1 P5 P8 | `public/**` only; the graph is already served |
| **5** | **Postgres — with the human, in `web/`** | P7 | Everything above stops scaling here; nothing above needs it first |
| **6** | Spatial persistence (placements, proximity) | P1 + phase 5 | The ladder already solves addressing; only persistence is missing |
| **7** | Value perception | P2 P4 + phase 2 | Needs the history phase 2 creates, and must show its factors |
| **8** | Exchange surface, embedded in the field | P8 | Money is last on purpose — see below |

**Not a phase, deliberately:**
- **Marketplace money.** §11 levels 2–4 are regulated financial activity. That needs legal sign-off, not code.
- **Blockchain.** The blueprint itself says optional, `NoopAdapter` default. Nothing in `server/**` may ever
  require a chain to function.
- **Pinning.** An operational decision once P10 is honoured, not an architectural phase.

---

## THE ONE-LINE TEST FOR ANY FUTURE PHASE

Before a phase is called done, it answers all six:

1. Can its module prove itself in one command? *(P3)*
2. Is every claim checked against something that did not produce it? *(P2)*
3. Is every exaggeration, magnification and approximation displayed? *(P4)*
4. Does its surface show what is still missing? *(P5)*
5. Does its gate assert the USE — the primary action, reachable — and state what it is blind to? *(P6, P6.1)*
6. Is its history append-only? *(P9)*

A phase that cannot answer these is not finished; it is merely running.
