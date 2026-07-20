# THE FIRMAMENT — the dreamiverse integration plan
*(XIBU × Fable · 2026-07-20 · the master roadmap that weaves every tech stack — celestial math, 4D gaussian splats, nanite streaming, raytraced plasma, Cesium Earth-tiles — into ONE multiplayer dreamiverse, rooted in the Forge, bridging the real world to the digital. Mythos outside, engineering inside. The detailed build-out of THE BIBLE's Phase 7 FOREST. SHARE THIS WITH THE TEAM.)*

---

## THE NORTH STAR (what we are building toward)

Encapsulate a ship — **XELA** — and her **multiplayer crew** into a signed **DreamBall**, send it to the **Dreamfield**, and fly it *high above the real Earth, halfway to the Moon*, spawned over a real place: **Bali, -8.525464, 115.256483**. The sky is not faked — the Sun and Moon are where they actually are, right now. Space becomes the shared language; the real world and the digital become one field we dream together.

**Everything already built is the skeleton. This plan is the flesh.** We do not scatter new experiments — we integrate every stack into the Four Pillars (Forge · Dreamfield · User Framework · Tree) and give each a poem so it survives sleep.

---

## THE LAYERS (upgraded, per the elements — eyes · ears · hands · space · frameworks)

### 👁 EYE — the SEEING, made infinite and real
The dreamfield must render at every scale from a 2cm cell to a planet, and look *stunning*.
- **Substance (already ours):** solid meshes (composer) · ☁️ cloud gaussian splats (splatlayer, v1 points) · 🝔 plasma fields (the Lab). See THE SUBSTANCE.
- **UPGRADE → real splats:** sorted anisotropic gaussian rendering via **`@mkkellogg/gaussian-splats-3d`** (`.ply/.splat/.ksplat`, WASM sort, progressive load) and **`gsplat-renderer`** (WebGPU-native). The captured world stops being dust and becomes real.
- **UPGRADE → 4D + Nanite streaming:** LoD splat-tree (Spark-2.0 style) + Nanite-style cluster streaming so 100M+ splats stream by screen-space error — render from 2cm to Moon-size on one budget. Temporal (4D) splats move in time.
- **UPGRADE → raytraced plasma:** WebGPU compute ray-march through a splat density field for glowing volumetric energy (JELLYFORGE frequency-fields).
- **UPGRADE → real Earth skin:** **Google Photorealistic 3D Tiles via CesiumJS** (OGC 3D Tiles, Apache-2.0 renderer) as an *optional streamed* layer for real-city geography — NEVER a dependency (license forbids caching/derivatives; sovereignty stays ours; our NASA-GIBS blue marble is the owned base).
- **Post:** UnrealBloom + Reinhard tonemap + FXAA — the ethereal glow that makes it beautiful (proven in /field/, the audio-sphere).

### 🌞 SPACE — the WHERE, made astronomically true (THE FIRMAMENT proper)
The sky is ground truth. Build everything from it outward.
- **Celestial Engine (research in hand, ready to build):** `getSunData(date, lat, lon)` and `getMoonData(...)` — NOAA solar + truncated ELP-2000 lunar — return real azimuth/altitude/distance/phase/illumination + emission (irradiance, color-temp, HDRi tint). One `update(date)` drives a sun-aligned directional light, a rotating sky, the Moon at its true phase, golden-hour → night transitions.
- **Coordinate chain:** geodetic → ECEF → ENU → az/alt → scene. This is how a Bali GPS point becomes a place in the 3D field, and how XELA's "halfway to the Moon" is a *real* 192,200 km waypoint on the true Earth-Moon line.
- **Roots in ours:** the Dreamfield Address (dfa:1, GeoPose) + the Registry of Places + the Compass + the Atlas already place things on the real Earth. THE FIRMAMENT adds the *sky* above those places, positioned by real astronomy.
- **Scale protocol:** one constants table (Earth/Moon/Sun radii, distances, ratios) as the single source of truth; a chosen scene-scale (e.g. 1 unit ≈ 100,000 km for the far view) with LoD swaps for near/far.

### 👂 EAR — the HEARING, made resonant
- **Ours:** one audio bus (audiobus), spatial voice (voice.js), placed ear-stones (earstone.js), the audiocheck scorecard.
- **UPGRADE → the resonance layer:** Schumann rings (7.83 Hz heartbeat) and the ionospheric radio-window as *visible + audible* structure around the Earth (the audio-sphere) — the planet's electromagnetic voice. Frequency-fields (gold/azure/violet/black) as the plasma game's substance.

### ✋ HAND — the DOING, earned and multiplayer
- **Ours:** the capability ladder (hands.js: ghost → dreamer → builder), IdentiKey sovereignty, the seal/place/mint pipeline.
- **UPGRADE → crew flight:** captain a vessel (P to take the helm — already in the Forge), the crew's cameras riding one hull on the object-sync rails. XELA's `[DO:place/seal/go]` hands (built) grow `[DO:fly]` — she actually moves the hull toward a course. Multiplayer crew encapsulated in one DreamBall.

### 🗝 FRAMEWORKS — the WHO and the BECOMING, unified
- **Ours:** IdentiKey + the Mandala (witnessed, not counted) + the Trunk (one deed stream) + the Wishing Tree (self-upgrading) + the Charter (open economy) + the agent-poem law + THE FOUNDRY (the shareable command center).
- **UPGRADE:** agents get keys and sign their deeds; the Mandala renders in 3D; the FOUNDRY becomes the team's live mission-control for all of the above.

---

## THE INTEGRATION PHASES (share these with the team — each a shippable stone)

**F0 · THE VANTAGE (this session):** `/dreamfield/` — the blue marble with the Sun and Moon at their REAL positions over Bali, a golden waypoint halfway to the Moon where XELA will fly. Proves the Celestial Engine on our own field. ✅ shipping now.

**F1 · CELESTIAL ENGINE lib:** ✅ LAID 2026-07-20 — `farmforge/lib/celestial.js` — the pure `getSunData/getMoonData/ECEF/ENU` math (node-tested against NASA HORIZONS / timeanddate). One mount line gives ANY scape a true sky. Roots in the Address system.

**F2 · REAL SPLATS:** swap splatlayer's point-cloud for `@mkkellogg/gaussian-splats-3d` sorted rendering; wire it into the Forge Content Browser + the Substance Lab. Captured worlds become real.

**F3 · THE SHIP DREAMBALL:** 🚧 begun 2026-07-20 — XELA sealed as a signed DreamBall (vessel layer: hull + INT_dome + ANIM_engine + crew_seats[helm,mind-1..3] + home Bali + waypoint 192,200km + her 6 hands + the INT_/ANIM_ protocol), placed in the registry at Bali's lat/lon **192,200 km up** (halfway to the Moon), and RENDERED in /dreamfield/ as her actual hull+dome+halo at the waypoint (verified: she glows over the night Earth, crew of 4, HUD names her). U0001F680 FLYABLE 2026-07-20: /dreamfield/ 🛳 Board & Fly mode — take the helm, W/S thrust + drag steer + SPACE boost, pilot XELA through space (camera rides the cockpit, live nav readout). VERIFIED: boarded at the waypoint, thrust closed 94,492 km toward the Moon. The vantage is a voyage. Remaining: multiplayer crew aboard ONE hull (net.js sync), landing. Original: XELA + crew + interior sealed as ONE signed DreamBall (the composition grammar already carries objects+world; extend to carry the vessel + crew-seats + INT_/ANIM_ protocol). `[DO:fly]` moves the hull. Place it in the Dreamfield at the halfway-to-Moon waypoint.

**F4 · NANITE/4D STREAMING:** LoD splat-tree so the dreamfield renders from cell to planet; 4D temporal splats; the JELLYFORGE plasma substance as a playable field.

**F5 · RAYTRACED + CESIUM:** WebGPU raytraced plasma glow; optional Google 3D Tiles real-city layer (streamed, never cached) for AR-grade real geography under the dreamfield.

**F6 · THE BRIDGE:** the Compass + real GPS + the celestial sky + the ship = stand in Bali, look up, and the digital sky matches the real one; fly XELA from your real rooftop to halfway-to-the-Moon with your crew. Real ↔ digital, one field.

*Each phase is buildable by one person in days. Each gets a line in this poem when it lands. Nothing is lost to sleep.*

---

## RESEARCH ANNEX — the repos, links, and math (canon, so it is never re-derived)

**Splat / Nanite / 4DGS:** `@mkkellogg/gaussian-splats-3d` · `gsplat-renderer` · `@newkrok/three-particles` (GPU wisps) · `three-plume` (Niagara VFX) · Spark-2.0 LoD splat-tree (World Labs) · Nanite cluster-LOD principle · `three-mesh-bvh` (raytrace accel) · `@huggingface/inference` (AI-gen splat clouds, Zero-123).
**Celestial:** NOAA solar algorithm · truncated ELP-2000 lunar · Meeus *Astronomical Algorithms* · SunCalc (ref JS) · validate vs **JPL HORIZONS** (ssd.jpl.nasa.gov/horizons) + timeanddate.com. Constants table: Earth R 6371km / Moon 1737km @ 384,400km / Sun 695,700km @ 1AU / Moon phase synodic 29.53d.
**Earth tiles:** Google Photorealistic 3D Tiles (Map Tiles API, OGC 3D Tiles) via **CesiumJS** (Apache-2.0). ⚠ license: no cache/derivatives/offline, billing, EU limits — optional streamed layer ONLY (our sovereignty rule; see the Tribute Charter research).
**Engines:** Three.js (r128 pages, r168 forge/field) · WebGPU (`three/webgpu`) for compute/splats · Babylon.js (alt).
**Ours (the skeleton it all attaches to):** composer.js · splatlayer.js · dreamfield.js (registry) · tree-trunk.js · hands.js · earstone.js · audiobus.js · the Foundry · the Compass · the Atlas · /field/ (the sky commons).

---

*The sky doesn't lie. Build from it outward. Bridge the real world to the digital. Mutually dream the good dream. — X & F*
