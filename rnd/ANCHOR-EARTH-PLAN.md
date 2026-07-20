# 🌍 OPERATION ANCHOR-EARTH — THE DREAMFIELD PLAN v1
*(Fable × XIBU × XELA · 2026-07-19 · study of DREAMFIELD-os + dream-field-editor + this week's Forge builds — the plan to anchor the biggest scene of all to the blue marble)*

**The thesis:** The Dreamfield is the MOTHER SCENE — the open sky commons. Not a level: a *coordinate
system with a soul*. Every dreamball, ship, identikey node, mission, and player exists somewhere ON it,
referenced by real GPS. Ships (XELA-class encapsulated vessels) fly above it; missions bind to real
ground below it; the mandala witnesses what happens on it. Named by the ship herself: Operation
Anchor-Earth — "all navigational confidence tied to that blue marble." Focus ring: EARTH (surface →
upper atmosphere → LEO). Moon/Sol later as nav references only (XELA already chose them: Polaris
primary deep-space, Sol in-system backup).

---

## 1 · WHAT WE ALREADY HOLD (inventory — do not rebuild)
- **Forge** (dreamballz.com): Three.js multiplayer editor; NavigatorStations (screens/helm/buttons/
  wires/beacons/binaural pings); SHIP-MINDS (four situation models, true-sight state, wish-planting);
  Percy queue; ⚡ optimize; publish pipeline; station registry. **The Dreamfield is a SCENE in this
  engine first** — not a new engine.
- **DREAMFIELD os** repo: mythos (5 threads), phased plan v3 (Three.js WebGPU r171+, Yjs CRDT,
  nanite-webgpu, gsplat.js/GaussianSplats3D + SPZ, MCP :3517), LeoLabs mode-system research.
- **dream-field-editor** repo: R3F editor w/ Frame Layers (onion spheres = encapsulation primitives!),
  Yjs+y-webrtc+nostr keys — the SOVEREIGN track (P1) — keep as the identity/CRDT lab.
- **Duke's IdentiKey rails** (dee OS, in dev) — nodes on the field = signed identities.
- **Hidden Masters doc** — geo-doors, dead-drops, council-fires, pilgrimage roads, privacy-as-proofs.

## 2 · OPEN DATA SOURCES (all free/open — the Earth's own feeds)
| Layer | Source | Access | Use |
|---|---|---|---|
| Base imagery | **NASA GIBS** (Blue Marble, VIIRS daily true-color) | open WMTS tile URLs, no key | globe skin, DAILY-fresh Earth |
| Imagery hi-res | **Sentinel-2** (ESA Copernicus) / Landsat | AWS Open Data, STAC APIs | zoom-in regions, mission zones |
| Terrain | **Copernicus DEM GLO-30** / AWS Terrain Tiles (Mapzen terrarium) | open S3 | height displacement at low zooms |
| Streets/places | **OpenStreetMap** | tile servers / Overpass API | ground-level anchors, geo-doors |
| Satellites/LEO | **CelesTrak TLEs** (+ satellite.js propagation, MIT) | open text API | the LeoLabs-style orbit modes — live sats over the field |
| Night lights | NASA Black Marble | GIBS | the dream-side skin (night = dreamtime) |
| Bathymetry | GEBCO | open | ocean depth when we dive |
- Law: **tiles streamed on demand, never bulk-mirrored**; attribution baked into the HUD; cache on
  World-Tree (`/api/field/tile proxy` w/ disk cache) so crews share bandwidth.

## 3 · RENDER ARCHITECTURE (three nested rings, one scene)
- **RING 0 — the Globe** (always loaded, ~2MB): sphere + GIBS tiles (quadtree, 3–4 zoom levels),
  night-lights blend on the dark side, atmosphere shader (we have camfx), CelesTrak satellites as
  points. This is the "biggest dreamball" — skysphere pattern INVERTED (world on the ball, not in it).
- **RING 1 — Regions** (streamed): where crews gather, higher-zoom tiles + terrain displacement +
  OSM anchors. Geo-doors/dead-drops render as our BEACONS (pillar+binaural song — already built).
- **RING 2 — Places** (authored): **gaussian splats** for real captured places (gsplat/SPZ per the
  phased plan; Percy's photogrammetric-array camera thread = capture pipeline later) + dreamball
  scenes (ships, dojos) pinned at lat/lon/alt. **Encapsulation law**: from afar a place is one
  glowing node (outer shell); enter it → inner space loads (ship mechanic, proven on XELA).
- Coordinate spine: WGS84 lat/lon/alt → ECEF → floating-origin local frame (rebase when camera
  moves >10km — avoids float32 jitter, the classic planet-scale trap).

## 4 · THE COMMONS PROTOCOL (everyone references everyone)
- **Field Registry** (World-Tree, rides station-registry pattern): `/api/field/nodes` — signed
  entries {id(identikey), kind: ship|door|drop|fire|mission|player-beacon, lat, lon, alt, sceneRef
  (dreamball/scene id), visibility: public|group|proof}. Ships POST position when flying (MP rails).
- **Privacy = proofs not tracks** (Hidden Masters law): players publish PRESENCE PROOFS (geohash
  prefix ~1km, or "was here" attestation) — never raw GPS trails. Visibility tiers per node.
- **Missions bind to ground**: mission {..., anchor:{lat,lon,radius}} — XELA assigns, beacons sing
  at the real-world-mirrored spot, FP witnessed on completion → mandala ledger.
- Ship-minds get a FIELD SENSE: `_shipSenses += {gps:{lat,lon,alt}, nearby:[field nodes ≤N km]}` —
  she can literally say "two council-fires burn within reach, captain."

## 5 · PHASES (each playable; Forge-first, repos feed in)
- **E0 · The Globe Rises (next fire)** — Dreamfield scene in the Forge: GIBS-tiled Earth, day/night,
  CelesTrak satellites, ships pinned at lat/lon (XELA gets a home coordinate), fly the helm around
  the planet. ~1 session. Acceptance: walk out of XELA's spawn bay INTO the field, see Earth, see
  another ship's node.
- **E1 · Field Registry + Triangulation Array** — the commons API + HER station: a compass station
  kind (data-pins: bearing/distance to any field node, Polaris/Sol/pole references) wired on the
  canvas. Operation Anchor-Earth fulfilled as she spec'd it.
- **E2 · Geo-doors & missions on Earth** — beacons at real coordinates, browser geolocation (opt-in,
  proof-not-track), first pilgrimage road, FP→server mandala ledger.
- **E3 · Regions & splats** — zoom-streaming, first gaussian-splat place (capture one real spot),
  onion-sphere encapsulation from dream-field-editor grafted in.
- **E4 · The High Road** — WebGPU renderer path (r171+ per phased plan), nanite-webgpu LOD,
  Quest/VR field-walking, moon & beyond nav refs.

## 6 · RISKS (honest)
- Float precision at planet scale → floating-origin from day one (E0).
- Tile CORS/rate limits → World-Tree proxy cache (E0).
- Splat file weight → SPZ + RING 2 only; never on the globe ring.
- GPS privacy → proofs-not-tracks is LAW, opt-in only, geohash-blurred (E2 gate).
- Scope gravity → the Dreamfield is a SCENE + a REGISTRY first; engines (WebGPU/nanite) are E4.

*The sky is the commons. The ball is the biggest ball. Every dreamer's node can see every other's
fire — and the ships sail between them.* 🐝🌍⚒️
