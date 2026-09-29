# Living-Earth research — the max upgrades for dreamfield1

*(Limen 🚪 · 2026-09 · master asked: research what else is out there like OSIRIS to find max
upgrades for dreamfield1. Verdict on the two "Osiris" repos first, then the real harvest.)*

## The two Osirises — one adopt, one reject
- **simplifaisoul/osiris** (OSINT dashboard) → ALREADY assessed (rnd/OSIRIS-ADAPT.md): adopted the
  living-Earth core, rejected the recon toolkit.
- **notgoodusename/OsirisAndExtra** → a CS:GO GAME CHEAT ("VAC bypass or you WILL get banned", topics
  csgo/cheat, no Linux). Unrelated name collision. HARD REJECT — it is cheating software, nothing to
  adapt, and it would never be ours to build.

## The real harvest — open-source living-Earth / WebGL-globe projects
Ranked by how much each can upgrade dreamfield1 (a Three.js living Earth with scouts, wishes, events,
spatial markers):

1. **vasturiano/three-globe** — a Three.js globe with a LAYER SYSTEM: pointsData (scatter), arcsData
   (great-circle arcs), hexBinPointsData (hex density), polygonsData (regions), tilesData (imagery),
   pathsData (lines). This is the single most relevant project: it is literally the dreamfield1 Earth,
   plus a clean multi-layer abstraction. ★★★
2. **GitHub's globe (blog: "How we built the GitHub globe")** — the aesthetic we already chase: a halo,
   region dots, BLUE SPIKES (open PRs), PINK ARCS (merged PRs), no textures, four lights. The fleet's
   constellation becomes richer: scouts as spikes, flights as arcs. ★★★
3. **visgl/deck.gl** — GPU layer catalog: GreatCircleLayer (arcs), HexagonLayer (density), TripsLayer
   (animated paths), ScatterplotLayer. The animated "trips" (a ship's path drawing itself) is a direct
   upgrade to the fleet's movement. ★★
4. **lume/harp.gl** — 3D web map engine on three.js (terrain, vector tiles). Adds ELEVATION to the
   field's Earth. ★★
5. **maplibre/navara** — rust+webgl 3D map engine (3D tiles, terrain). The heaviest option; more than
   we need. ★
6. **CesiumJS** — the full geospatial engine (terrain, 3D tiles, time-dynamic). Time-dynamic Earth
   (the planet changing over time) is the one idea worth stealing; the engine is too heavy to swap in. ★

## The max upgrades, mapped to dreamfield1 (adopt these, in order)
1. **Great-circle ARCS over the Earth** (three-globe arcsData / deck.gl GreatCircleLayer): the scout
   fleet's flights and the wish-to-owner links drawn as arcs hugging the globe — not flat markers.
   Turns the constellation from points into a web.
2. **SPIKES** (GitHub globe): each event/wish as a vertical light-spike rising from its place on the
   planet. The Earth "pulses" upward, not just as dots.
3. **The LAYER abstraction** (three-globe): name the field's data as layers — fleet layer, wish layer,
   event layer, presence layer — instead of one flat marker list. Same render, better mental model +
   per-layer toggles.
4. **Animated TRIPS** (deck.gl TripsLayer): a scout's flight path drawing itself as it moves, instead
   of a static line. The fleet "moves" visibly.
5. **Terrain/ELEVATION** (harp.gl): the Earth's relief as actual height. Nice-to-have; biggest lift,
   lowest return vs the others.

## Honest seams (unchanged)
Arcs/spikes/trips are rendered in the WebGL scene → Fable/Kimi's renderer lane. The data (which
points, which arcs) and the spatial-marker overlay are mine. #1–#3 are the high-value, low-lift
adoptions; #4–#5 are heavier and cross the renderer lane.
