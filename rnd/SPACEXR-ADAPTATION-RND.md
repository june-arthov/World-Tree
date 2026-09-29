# spacexr → the Scene Capsule's mixture model — "learn ingest" R&D

*R&D · 2026-09-06 · the ask: "learn ingest" spacexr — understand it and ingest its best aspects into the systems (per the pasted-plan rule). Companion to rnd/SPATIAL4J / KORNIA / SPATIALBOT adaptation docs.* **Status: P1 + P2 + P3 shipped** — mixture provenance (`buildProvenance` → `{by, objects, share}`) + place-mixtures (`field-spatial.mixture()`) + differential presence (`dreamfield1-presence.js` — class mixture per altitude band, the C-SIDE analog).

---

## The one sentence

spacexr is an **R biology package** (spatial gene-expression decomposition) — it can't and shouldn't run in this Node box — but its one *idea* maps cleanly onto the Scene Capsule's WHO/WHERE layers: **a spatial location is a weighted MIXTURE of underlying types, and you decompose it.** The dreamfield's answer to "who is here / what is here" should be the same: a mixture of contributors, with weights, not a single label.

## What spacexr actually is (grounded from its README)

- An **R package** (GPL-3.0) for spatial transcriptomics — `RCTD` (Robust Cell Type Decomposition) + `C-SIDE` (cell-type-specific differential expression).
- **RCTD** takes a spatial dataset (pixels measuring RNA counts across genes) + a single-cell reference (cell-type labeled), and labels each pixel as a cell type — *including mixtures*: a pixel can be **2 cell types at once** (`spot_class`: singlet / doublet_certain / doublet_uncertain), with a `weights` matrix giving each type's proportion per pixel. Plus a **platform-effect normalization** that rescales the reference to match the measurement platform.
- **C-SIDE** learns cell-type-specific differential expression along covariates (spatial position, microenvironment, cell-to-cell interactions, time, case/control).

The two durable ideas: (1) **mixture decomposition** — a location is a weighted sum of types, and the weights are the answer; (2) **platform normalization** — measurements from different sources are rescaled to one common reference before you compare them.

## The mapping onto the dreamfield

spacexr's domain (genes on a tissue) is a precise analogy for the dreamfield's (objects/contributors in a scene):

| spacexr | dreamfield |
|---|---|
| a **pixel** (spatial location) | a **place** / a **scene** (a location or a dreamball) |
| a **cell type** (reference profile) | a **contributor** / a **bot class** / an **object kind** |
| **weights** (proportion per pixel) | **who contributed how much** — the provenance `contributors` fold |
| **mixture** (doublet = 2 types) | a scene made by *several* hands at once (the multiplayer case) |
| **platform-effect normalization** | the **field-lexicon** — one scale law that normalizes every agent's "measurement" to field units |
| **C-SIDE** (DE along a covariate) | **which class/author is most active WHERE** — differential presence by position |

So the ingest is not code — it's a **model**: the Scene Capsule's provenance/presence layers should already be *mixtures*, and the weights should be the first-class answer.

## The "best aspects" to implement

1. **Provenance as a mixture, not a count.** Today `buildProvenance()` folds object authors into a `contributors` list of `{by, objects}` — counts. Upgrade it to **weights**: `{by, share}` where share = that author's proportion of the scene (objects or mass). "This scene is 60% master, 30% Percy, 10% XELA" — a mixture, exactly RCTD's `weights` matrix. Small change, big semantic upgrade.

2. **The place as a mixture.** A DreamField Address (the WHERE layer) should decompose the same way: "this place holds a scout swarm (70% sentinel, 20% warden, 10% honeypot)" — the bot-class mix from `field-spatial.js`'s reach query, reported as weights. The `nearest()` already returns the set; the mixture is the summary.

3. **Platform normalization is the field-lexicon.** The field already has the one scale law (1 unit = 63.71 km); `field-spatial.js` already normalizes geo↔field. So the "platform effect" problem is *already solved* — the ingest is to say so explicitly: every measurement (a scout's range, a ship's size, a GPS point) normalizes through the field-lexicon before comparison, the same way RCTD rescales the reference.

4. **C-SIDE → differential presence.** "Which bot class is most active near the Earth vs. near the Moon" = the field's analog of cell-type-specific DE along a spatial covariate. This is a later, read-only aggregate over the atlas + the scout fleet — the same "differential" question, answered over field positions instead of genes.

## Phasing

- **P1 — mixture provenance.** Upgrade `buildProvenance()` to emit `{by, share}` weights (summing to 1) instead of raw counts. Node-testable + a one-line `validateBall` tweak to accept `share`.
- **P2 — place mixtures.** `field-spatial.nearest()` gains a `mixture()` summary: the reach set reported as class weights (for the bot fleet) — the WHERE layer's "what's here" as a decomposition.
- **P3 — differential presence (read-only).** A `server/services/…` aggregate over the atlas + scout fleet: "class presence by altitude band" — C-SIDE's shape, over the field. Deferred; only when the fleet telemetry is rich enough to ask it.

## Guardrails / notes

- **It's a model, not a dependency.** Nothing from spacexr is copied or installed — its mixture-decomposition concept is expressed in the existing Scene Capsule + field-spatial seams. R + GPL-3.0 is doubly out of scope for this Node box.
- **Weights, not verdicts.** The mixture always keeps proportions; "singlet vs doublet" is a display choice, never a hard classification (a scene *can* be 60/40, and that's a feature, not uncertainty).
- **The field-lexicon stays the single normalizer.** spacexr's platform-normalization already exists as the scale law; the ingest is to *name* it, not to add a second normalization layer.

## Open questions for master

1. Weights by **object count** or by **mass/size**? (Mass is more physical — "60% of the scene's mass is yours" — but object count is simpler. My lean: report both, weight by mass.)
2. Should the place-mixture cover **only the bot fleet**, or also **media/objects** at a place (a full "what's here" decomposition)? (Fleet first, objects later.)
3. Is differential presence (P3) worth building now, or note it as a future read-model and leave the telemetry alone until it's rich enough? (Note it — don't build yet.)

## Where it lives (existing)

- Provenance (the mixture's home): `public/forge/index.html` `buildProvenance()`, `server/services/inventory.js` `validateBall`
- The reach query (the place): `public/dreamfield1/field-spatial.js` `nearest()`
- The scale law (the normalizer): `public/dreamfield1/field-lexicon.js`
- The fleet classes (the "types"): `public/dreamfield1/dreamfield1-bot-classes.js`
