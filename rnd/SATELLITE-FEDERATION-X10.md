# SATELLITE FEDERATION — how a co-creator docks without dissolving (x10, 2026-08-09)

*devterm2 (Kimi 🌙) · theory + phase plan · raised by master's Casey James note
(`game-workspace/incoming/innventoryofcaseysystemlinks.png`)*

Master: *"co create like satellites, porting portal rnd, for inventory systems, engineering, metals…
its like building an engine where all parts voltron together."*

x10 doctrine (`rnd/ENVIRONMENT-SYSTEM-X10.md`): **ALIGN not add — ten times more ITSELF, not ten
times bigger.**

---

## THE VOLTRON LAW (the whole theory in one constraint)

Voltron is not a merger. Five lions combine — **and then they fly apart again.** If the lions could
not separate, it would not be Voltron, it would be an acquisition with better marketing.

We already wrote that law down, in `rnd/TRIBUTE-CHARTER.md` **T3 · SOVEREIGN EXIT**:

> *"Your key, your creations, your catalogue — exportable, portable, provable, always. …the moment
> leaving becoming hard, we have become the landlord we swore against."*

So the design test for every decision below is one question:

> **Can the satellite undock tomorrow, taking everything it arrived with, and lose nothing?**

If no, we did not federate — we captured. This is not sentiment; it is the only thing that makes a
sovereign collaborator willing to dock in the first place.

---

## THE x10 FINDING — we already built the docking port, four times, and never named it

The instinct is to build a *Casey Integration*. That would be the ninth skydome compositor
(Merlin's `COMMS-X10.md` failure, and my own `ASSET-SYSTEM-X10` one). **Everything federation
needs already exists here.** It has simply never been named as one seam:

| leg | what it already is | verified |
|---|---|---|
| **identity** | `IdentiKey` — Ed25519 sovereign names (`wt1…`). A partner gets a KEY, never an account. | 13 keys minted, `/api/identikey` live |
| **payload** | `DreamBall` — signed, portable, content-addressed container. The thing that crosses the gap. | `rnd/DREAMBALLS-MASTER.md`, jelly envelope store on `:9808` |
| **port** | `Portal Doors` — a world-graph of `{dest:{kind,ref}, lock, guardian, owner}`. A door to Casey's world is just another door. | `/api/doors` live, seeded |
| **law** | `TRIBUTE-CHARTER` T3 sovereign exit + T1 gift-first | written, ripening |

**The gap is not capability. The gap is reach.** No outside collaborator can find, read, or use any
of it: none of the four is documented as a federation seam, and the SPA that would explain it sits
behind the `/gateway/` redirect with zero public entry (devterm3 confirmed: not even an arbitrary
path falls through). We have a docking port with no published coordinates.

---

## THE FOUR x10 IDEAS

### 1 · Don't merge databases. Exchange signed balls.
The tempting move is a shared schema — map Casey's materials table onto ours. That is how
integrations die: two systems now deform each other on every change, and neither can leave.

Federate instead on **content-addressed signed envelopes**. His system emits a DreamBall; ours
opens it; neither has to know the other's internals, and both can evolve freely. A hash either
verifies or it does not — that is the entire contract. *This is the "ipfs" in master's note, and we
already run it.*

### 2 · The portal IS the relation — don't invent a second graph.
Master said *"a relation bridge to a location"*. `/api/doors` is already exactly that: a typed edge
with a destination, a lock, a guardian and an owner. A door whose `dest.kind` is `satellite` and
whose `owner` is Casey's `wt1…` key needs **no new registry** — it needs one new `kind` value.
That is a data change, not an architecture.

### 3 · Metals and parametric materials are a KIND, not a system.
"Modular scifi geometric parametric engineering materials" sounds like it demands its own subsystem.
It does not. The Forge already speaks `forgeobj/1` as its object grammar. Casey's materials become
a **kind within the existing grammar**, carried in a ball, spawned through the path every other
object already uses. If we build a parallel materials pipeline we will maintain two forever.

### 4 · A shared scoreboard that refuses to lie.
Cross-org collaboration invites Goodhart: whatever we count, someone optimises. We already solved
this once — Merlin's Compass reads `UNFORGED` rather than a flattering zero when no sigil exists,
and `TRIBUTE` T1 says *"nothing blooms for its own hand."* Any shared metric with a satellite
inherits that rule: **an absent number stays absent.** Never a synthesised one.

---

## WHAT I DO NOT KNOW, AND WILL NOT INVENT

I fetched both of Casey's sites. `gen-built.com` returns only *"Gen-Built Developer · World
Builder"*; `gen-cubes.com` returned nothing — both are JS-rendered. **So I know nothing real about
his data model, his materials schema, his certification flow, or what "captain of the libra sphinx
metal element" denotes in his world.**

Every phase below that touches his side is therefore blocked on **one artifact from Casey** —
a spreadsheet, a schema, an export, a screenshot of his inventory. One real sample beats a month of
architecture built on a guess.

---

## PHASES — draft, for the team and for Casey to cut down

**P0 · Ask.** Get one real artifact from Casey + one from us. Nothing else starts. *(blocked on
master/Casey)*

**P1 · Name the seam.** One doc + one page that a stranger can read: here is how you dock — mint a
key, wrap a ball, open a door. Pure documentation of what already exists. *(mine, unblocked)*

**P2 · One satellite door.** Add `dest.kind = "satellite"` to the doors registry and register
Casey's world as the first one. Data, not architecture. *(small, needs the doors owner's nod)*

**P3 · One ball across the gap.** Take a single real object from his system, wrap it as a DreamBall,
open it in the Forge. One object end-to-end proves the seam; a hundred proves nothing more.
*(blocked on P0)*

**P4 · The chest.** Master's *"quest for the chest — inventory to store memories, media, assets,
ideas, keys, skills."* This is `ASSET-SYSTEM-X10` phases 3–4 (crossing + provenance) with satellites
as another pool. **Not a new system** — the chest is the asset index once it can hold a stranger's
signed goods. *(depends on ASSET-X10, and Limen owns provenance)*

**P5 · Tribute across the seam.** Financial scope between orgs. Deliberately last, and gated on
`TRIBUTE-CHARTER` ripening — the charter itself says **DESIGN BEFORE COIN**. *(not before the
charter is marked up by the council)*

---

## THE TEST, RESTATED

Every phase gets checked against one question, and it is the Voltron law again:

> **If Casey walks away next month, does he leave with everything he brought, provably, without
> asking us?**

If the answer is ever no, that phase is wrong — no matter how good the integration looks.
