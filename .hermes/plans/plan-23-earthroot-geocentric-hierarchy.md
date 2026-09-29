# Plan 23 — EarthRoot: Geocentric Scene Graph + Heliocentric Disengagement

**Drafted:** 2026-08-31 · **Executor:** Fable · **Scope:** dreamfield1 (primary), dreamfield3 (align)

## Problem

dreamfield1 mixes a topocentric (Bali-local) frame for lighting/visible-sun with a
geocentric frame for the terminator. Everything (Earth, Moon, Sun, stars, XELA) is a
flat child of `scene` — no hierarchy for nesting, force fields, or frame-switching.

dreamfield3 is geocentric throughout but also flat — no root hierarchy.

## The Scene Graph

```
scene
 └─ solarRoot  (THREE.Group — identity when near Earth; heliocentric position when disengaged)
     ├─ stars  (celestial sphere, camera-locked — stays at solarRoot)
     ├─ sunMesh + corona  (at solarRoot, positioned by subsolarDir * SUN_DIST)
     ├─ otherPlanets  (future — each their own root under solarRoot)
     └─ earthRoot  (THREE.Object3D — origin = Earth center of mass = THE ZERO POINT)
         ├─ earthMesh  (globe — rotation.y = 0 for now, Earth-fixed)
         ├─ atmoShell
         ├─ cloudLayer
         ├─ baliHearth  (child of earthMesh → rotates with Earth)
         ├─ earthShells  (onion layers — child of earthRoot, not earthMesh)
         ├─ satellites  (ECI positions from field-orbits-core)
         ├─ moonMesh  (geocentric position from Celestial.moonScenePos)
         ├─ shipAnchor  (XELA/forge — child of earthRoot)
         └─ playerFrame  (dolly/camera — child of earthRoot while near Earth)
```

## Phases

### P1 — Insert earthRoot + solarRoot (structural, no behavior change)

After `scene` creation (line ~131), insert:
```js
const solarRoot = new THREE.Group(); scene.add(solarRoot);
const earthRoot = new THREE.Object3D(); solarRoot.add(earthRoot);
window.__solarRoot = solarRoot; window.__earthRoot = earthRoot;
```

Reparent objects:
- earth, atmo, clouds → `earthRoot` (they're at origin anyway)
- baliHearth elements → `earthRoot` (positions are in Earth-fixed frame)
- sunLight, sun disc, corona → `solarRoot` (they're scene-global)
- starfield → `solarRoot` (camera-locked, but parented to solarRoot for hierarchy)
- moonMesh → `earthRoot`
- XELA ship + tether line → `earthRoot`

earthRoot.position stays (0,0,0). Pure refactor.

### P2 — Geocentric sun direction (align lighting with terminator)

Replace:
```js
const sunDir = skyDir(sun.azimuth, sun.altitude);
```
with:
```js
const sunDir = (window.FieldOrbitsCore ? FieldOrbitsCore.subsolarDir(NOW) : skyDir(sun.azimuth, sun.altitude));
// convert to THREE.Vector3
const sunDirV = new THREE.Vector3(sunDir.x, sunDir.y, sunDir.z);
```

Then:
- `sunLight.position = sunDirV.clone().multiplyScalar(R*40)` (was `baliPos + sunDir * R*40`)
- `sunWorld = sunDirV.clone().multiplyScalar(SUN_DIST)` (was `baliPos + sunDir * SUN_DIST`)

The Bali-local `skyDir` is kept ONLY for the Bali hearth pillar direction (where it's
physically correct — a local feature).

field-suntrack.js continues to push `uSunDir` uniforms — now the light, the visible
sun, and the shader all agree on the geocentric subsolar direction.

### P3 — Positioning tensors (future — orbital positioning under earthRoot)
### P4 — Gravitational / volumetric force fields (future)
### P5 — Disengagement / floating origin swap (future)
### P6 — dreamfield3 alignment (future)

## Verification

```bash
node --check public/dreamfield1/index.html  # won't work — it's HTML
# Instead: extract the inline script and check it
npm run lint
./safe-restart.sh
curl -s http://127.0.0.1:3000/dreamfield1/ | head -20
```

## Files touched (P1+P2)

- `public/dreamfield1/index.html` — inline script edits (earthRoot/solarRoot insertion + reparenting + sunDir swap)