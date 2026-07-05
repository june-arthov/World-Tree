# R&D — Wish Context: the origin circuitry of a wish (provenance threads)

> Exploration with Juna/Mark 2026-07-05. A wish/seed should carry the CONTEXT of where it was born — which
> UI module / scape / project, by who, why, where, how, when — so the system can route it and understand its
> place in the tree's circuitry. "Give Percy a new skill", "add a button to this module", "message this team"
> — each arrives WITH its context threads, not as a naked string. Grounds to the wish + foldergraph node.
> Ties [[nine-elements]] (channels/circuitry) [[toroidal-value]] [[skygraph-folder-vr]] [[boop-wish-curator]].

## The idea
Every wish is a seed dropped somewhere specific. That WHERE is signal: a wish raised in the devterm-voice
module about Percy hearing the room is a *different quest* than the same words typed at the Round Table. The
origin is a thread of the tree's circuitry — it tells the system which channel the wish flows on, who owns it,
and where its fruit belongs.

## The context block (captured at birth, carried for life)
A bounded string-map on the wish, projected into the foldergraph node's `context`:
```
context = { origin, module, scape, ui, why, where, by, route }
```
- **origin / module / scape / ui** — WHERE it was made (the surface + component).
- **why** — the intent in the moment (seeds the lens's WHY).
- **where / route** — where it should flow (which lane/realm/agent should receive it).
- **by** — WHO raised it.
Merged with what the wish already knows (source, agent, time, realm, stack) → the full origin circuitry.

## What it unlocks
- **Routing** — a "Percy skill" wish routes to the AI-skill lane; a "UI button" wish routes to the owning
  module; a "message the team" wish routes to the comms channel. The context IS the address.
- **Circuitry** ([[nine-elements]]) — context threads are edges: the wish connects back to the module/scape
  it came from → the graph shows provenance, and value/attention can flow along that thread.
- **Percy perceives origin** — Percy can see "most wishes are coming from devterm" = where the friction is.
- **Fruition returns home** — when a wish becomes built, its fruit flows back to its origin surface (the torus).

## Grounded (built this pass)
- `server/services/wishlist.js` — captures a bounded `context` object on submit (origin/module/scape/ui/why/
  where/by/route, each ≤160 chars), stored on the wish. Defaults `{origin: source}` when none given.
- `public/farmforge/lib/foldergraph-core.js` — `wishToNode` now projects `context` (origin threads from
  source/agent/time/realm/stack, merged with any explicit context block) onto the node. Node-tested (21/21).

## Next phases (the fuller capture)
- **W1** a client `wish()` helper that AUTO-STAMPS context from where it's called (window path + module id +
  the current scape) — so every wish-button in every module carries provenance without manual wiring.
- **W2** context-aware routing: the AI/BOOP reads `context.route`/`module` to dispatch a wish to the right
  lane/agent (e.g. AI-skill wishes → the propose lane; module wishes → that module's owner).
- **W3** provenance edges in SkyGraph: draw a thread from a wish to its origin module/scape (the circuitry,
  visible).
