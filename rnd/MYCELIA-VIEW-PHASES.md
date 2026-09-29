# MYCELIA VIEW — the golden thread, made visible

*R&D · 2026-09-06 · the ask: "visualise it with special view settings — spline hair systems with raytrace cast, direction vectors / distance / angles / reflections; upgrade the perceptional mycelia — curve nodes, tributaries, channels, circuits between items/bots/players/places — friends, quests, crisis, emergencies, doors, portals, SOS, avoidance, finances, comms."*

---

## The one sentence

The golden-thread graph (`{nodes, edges}`) already holds every relationship — this is the layer that makes it **visible and readable**: relationships rendered as curved spline strands (the "hair"), each carrying direction vector + distance + angle (the "raytrace cast"), colour/weight by relationship type — the field's mycelium, the network you can actually see.

## The relationship taxonomy (the edge types)

Each relationship is an edge with a colour + weight + glyph, so one glance distinguishes a friend from a crisis:

| type | glyph | colour | weight | meaning |
|---|---|---|---|---|
| friend | 🤝 | blue | 2 | a standing bond |
| quest | ⚔ | amber | 2 | an active goal |
| crisis | ⚠ | red | 3 | something breaking |
| emergency | 🆘 | hot red | 4 | act now |
| door | 🚪 | cyan | 2 | a passage |
| portal | 🌀 | violet | 3 | a long jump |
| sos | 📡 | orange | 4 | calling for help |
| avoidance | ↔ | slate | 1 | repulsion / keep-away (dashed) |
| finance | 💰 | gold | 2 | value flowing |
| comms | 💬 | teal | 2 | a message channel |

Weight = strand thickness; colour = strand tint; glyph = the readout label.

## The geometry (spline hair + raytrace cast)

- **Strand** = a quadratic-bezier arc between two nodes (a gentle bow, so overlapping relationships don't stack into one line). Each strand carries its `points` (the sampled curve) and its `metrics` (direction vector, distance, angle-from-up).
- **Raytrace cast** = a Three.js Raycaster hits a strand → the strand's metrics answer "what direction, how far, at what angle" — the relationship read as a measurement, not just a label.
- **Tributaries / channels / circuits** = three aggregation modes over the same strands: tributaries (one node's outgoing branches), channels (bundled parallel strands), circuits (closed loops). A later phase, drawn from the same data.

## Phasing

- **P1 — the pure core.** ✅ **SHIPPED** — `field-mycelia.js`: the edge taxonomy, `splinePoints(a,b)`, `strandMetrics(a,b)`, `myceliaGraph(nodes,edges)`. Node-tested.
- **P2 — the spline renderer.** ✅ **SHIPPED** — `field-mycelia-render.js`: `mount(THREE, scene)` draws the strands (CatmullRomCurve3→Line, colour/weight by type) into a 'mycelia' group, with `toggle()` + `setVisible(types)`. Degrades to a Group per strand on a thin THREE. Node-tested.
- **P3 — the raytrace cast.** ✅ **SHIPPED** — `field-mycelia-render.js`: `pick(raycaster,camera,pointer)` raycasts the strands → the hit's `{type,metrics,glyph}`; `readout(hit)` renders "🤝 friend · 40 u · 12° up · dir(0.30, 0.10, -0.90)". Reflections = browser polish (a strand mirroring its pair).
- **P4 — tributaries / channels / circuits.** ✅ **SHIPPED (pure core)** — `field-mycelia.js`: `tributaries(nodeId, edges)` (one node's branches), `channels(edges)` (bundled parallel strands → count + types), `circuits(nodes, edges)` (closed loops, DFS). The visual aggregation + the settings panel = browser polish.

## What it unlocks

- **The field reads as a body.** Bots, players, places, items become nodes in a living network — you SEE who's questing, who's in crisis, where the doors and portals are, who's calling SOS.
- **Relationships are measurable.** Every strand answers direction/distance/angle, so "how far is my friend, which way" is one raycast away — the golden-thread contracts (ADDRESS + GRAPH) given a face.

## Where it lives

- The data: `{nodes, edges}` from `/api/inventory/places` (place-graph), `/api/doors/graph` (doors), `/api/foldergraph` (containment), `field-spatial` (nearest/mixture), presence.
- The core (P1): `public/dreamfield1/field-mycelia.js`.
- The renderer (P2+): dreamfield1's scene (Three.js), the graticule/cockpit for the HUD readout.
