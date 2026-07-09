# Plan 66 — 🌳 THE TREE ONTOLOGY: anatomy + multi-dimensional lenses
*(2026-07-09 · Juna's ask: relate ALL of it to the tree — canopy, trunks, roots, leaves, fruits,
seeds, tributaries — as multi-dimensional lenses on classifications, qualities, data structure)*

## The realization
The tree was never a metaphor bolted on — the code already lives it. The overflow law literally
"sheds un-granted LEAVES"; granted wishes are RINGS; votes are WATERS; skills are FRUIT you pick
and replant (a cast IS a seed). Plan 66 names the whole body once, in one shared module, so
every surface classifies identically and no surface invents its own tree.

## THE ANATOMY (where an entity lives)
| station | glyph | what lives there | the law |
|---|---|---|---|
| roots | 🕸 | event logs (K3), kinded stores (CA5), ledgers, POEM/rnd/plans | unseen, feeds everything |
| trunk | 🪵 | World API (K1), net twins (K2), council brains, THE EAR, Recall | one spine, no side doors |
| canopy | ☁️ | the 11 scapes + their UIs | where dreamers live |
| leaves | 🍃 | living wishes (watered or aged) | catch attention; un-granted shed on overflow |
| seeds | 🌰 | fresh unwatered wishes (<48h), remixable graphs, skill copies | intention, unproven, precious |
| fruits | 🍎 | granted-with-memory wishes + library skills | carry their memory; pick + replant |
| rings | 💍 | every granted wish, forever | the tree never forgets |
| tributaries | 🌊 | attention (waters) · care (kind hands) · craft (casts) · presence (presses) | flow, never hoard (toroidal) |

## THE DIMS (the lens registry — one entity, many coordinates)
anatomy · realm (BOOP 7) · arms (A/R/M/S) · state (seed→pending→dispatched→done) · evidence
(recall contract) · provenance (K6) · tributary (value stream) · element (nine-elements —
DECLARED; wiring is stone T3). An entity is a point in this space; a lens is a projection.

## SHIPPED (this stone)
- `server/lib/treelens.js` — pure: ANATOMY, DIMS, anatomyOfWish (seed→leaf→ring→fruit
  lifecycle), tributariesOf. Self-tested 9/9.
- `classify.enrich` stamps `anatomy` + `tributaries` on EVERY wish (all surfaces inherit).
- `GET /api/tree` — the whole-tree projection: all 8 stations with members + counts + the dims
  registry + the law. Cached read-model.
- SkyGraph 2D **🌳 anatomy** lens — the whole body as hub-rings, tributary flows sized by
  volume, station laws as notes.

## THE STONES
- **T1 — anatomy across surfaces**: wishwell level strip + quest board speak anatomy (🌰/🍃/💍/🍎
  chips); /api/wishlist/well returns anatomy per ring.
- **T2 — tributary flow-ledger V1** (toroidal-value memory made real): per-dreamer flows
  (watered N, granted N, cast N, pressed N) — attested, soulbound, displayed as flow-health
  never hoard-score.
- **T3 — the element dim wired**: nine-elements nature assigned per node (rule-based from kind
  + realm), rendered as hue; elemental-balance diagnostic (Fire-heavy/Water-thin) w/ Sifu counsel.
- **T4 — 3D vertical tree** (skygraph3d): roots BELOW ground plane, trunk rising, canopy above,
  leaves/fruit hanging, tributaries as flowing particle streams — the mind-map that is also a
  tree. Meets second-brain P5; splat-node rings (P6) hang here.
- **T5 — lens switcher**: one dims dropdown in skygraph 2D/3D — recolor/regroup the SAME nodes
  by any dim (the multi-dimensional promise, uniform across surfaces).

## The law
One body, many lenses. The anatomy is stamped at ENRICH time (server), never re-derived
per-surface — no drift, ever.
