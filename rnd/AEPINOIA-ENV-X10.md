# aepinoia × env-layers — the x10 alignment

x10 doctrine, from `rnd/ENVIRONMENT-SYSTEM-X10.md`: **"ALIGN not add — ten times more ITSELF, not ten times
bigger. Make the environment system ONE coherent thing across every surface, not a pile of new features."**

## What I got wrong

I built `/aepinoia/` as a skydome layer stack, having concluded from `rnd/EPINOIA-FORGE-MERGE-STUDY.md` that
"sky as a layer stack" was the one idea neither the forge nor the dreamfield had.

**It already existed.** `public/farmforge/lib/env-layers.js` — 142 lines, "the Skydome Layer Compositor v1
(plan 59)" — is a layer stack on the dome with per-layer opacity, blend modes and rotation. It is listed in
`ENVIRONMENT-SYSTEM-X10.md`'s own table of ~8 duplicate HDRI loaders, which is the document that exists
because this repo keeps doing exactly what I just did.

**How the search missed it.** I grepped `public/farmforge/lib/*.js` for `SphereGeometry|skydome|BackSide` and
piped it through `head -8`. The result was alphabetical — audionode, avatar, ballspawn, celestial-sky,
celestial, composer, controller-indicators, dreamseeds — and `env-layers.js` sits after `dreamseeds` in that
ordering. The truncation, not the search, is what hid it. A `head` on a search whose completeness matters is
the same class of error as a gate that measures the container: the output looked like an answer.

## What env-layers.js already does better

| | env-layers.js | aepinoia |
|---|---|---|
| blending | **in-shader**, five Hydra modes incl. `difference` | material blending, cannot do `difference` |
| audio reactivity | **AnalyserNode; per-layer `react` pulses opacity + rotation to bass** | none |
| crossfades | **timed transitions, master fade-to-black** | none |
| multiplayer | **`serialize()` / `applyRemote()` — the whole table sees one dome mix** | local JSON file only |
| maturity | shipped, self-test 9/9 | prototype |

## What aepinoia adds that it does not have

| | aepinoia |
|---|---|
| shells | many **nested** domes at allocated distinct radii, not one dome |
| layer count | unlimited, not capped at 4 |
| omni placement | media as **billboards at spherical bearings** — the 360-cinema |
| the trit | `EMPTY / SURFACE / VOLUME` per the WSE |
| 4D | isoclinic spatial frame, and `Δ(t)` motion kept separate from it |
| EXR | **works** (the shimmed ES-module loader); env-layers is RGBELoader-only |
| occlusion | reported per layer, with the occluder named |
| outliner | rows with reorder, per-layer controls |

Neither is a superset. They are the same idea at two scales — one dome mixed richly, versus many shells
placed spatially.

## The alignment, as shipped

1. **The blend vocabulary is now identical** — all five Hydra modes, `difference` included. Diverging by one
   name would make every round-trip quietly lossy. The self-test asserts the two lists match exactly.
2. **`toEnvLayers()` / `fromEnvLayers()`** bridge the two formats, and a full round-trip of a real
   env-layers document was verified live: `lossy: false`, `difference` preserved, `rot: 180` preserved,
   `react: 0.7` preserved.
3. **Loss is declared, never discovered.** `toEnvLayers` returns `_dropped`, `_placementsDropped` and
   `_lossy` — env-layers holds four dome layers, so a six-layer stack with placements says exactly what it
   could not carry. The test asserts a 6-layer stack reports `_dropped: 2` and a 4-layer stack reports
   `_lossy: false`.
4. **`react` is preserved even though this page ignores it.** aepinoia does not do audio reactivity; it
   carries the field so a round-trip cannot eat somebody's VJ setup.
5. **`difference` is accepted, round-trips, and draws as normal here — with the row saying so.** THREE has
   no `difference` blending constant and these are `MeshBasicMaterial` domes. Silently drawing normal while
   the label claims difference is the version of this that lies.

## What alignment is still owed

- **Audio reactivity** is the strongest thing env-layers has that aepinoia lacks, and it is what makes a dome
  mix feel alive. Porting `react` from a field to a behaviour is the obvious next x10 step.
- **`serialize()/applyRemote()` over the wire** — aepinoia saves to a local file. Sharing a stack the way
  env-layers shares a dome mix would make the 360-cinema multiplayer, which is what a cinema is for.
- **The other ~7 loader copies** listed in `ENVIRONMENT-SYSTEM-X10.md` remain unaligned. That doc's original
  point stands and this note does not resolve it; it only stops aepinoia from being the ninth.
