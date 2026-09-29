# Cheatsheet — the Dreamfield's judgment, on one page

## Decision rules
- **Need a volumetric form?** → author with SDF booleans in JS (`sdfToSplats`), because sovereignty beats dependencies. Never native OpenVDB in-browser.
- **Need real physics (fire/fluid/smoke)?** → bake elsewhere, import `.vdb`, sample channels. *Import and render, don't simulate.*
- **Need it on phones?** → additive splats, faint-by-design; raymarched FBM only for a desktop tier.
- **New substance idea?** → route to ONE home: format (splatlayer.js) / brush (Lab) / grammar field (composer.js). No home = not finished.
- **Shipped something real?** → write its poem NOW, or it will be lost to sleep.
- **Animating matter?** → per-splat tau phase for ambient life (breathe/twinkle); per-frame tau slices for sequences.
- **Scaling splat counts?** → cluster DAG + awareness-biased LOD (detail follows attention, not distance).
- **Rendering an element?** → it's just channels: pick the channel set, pick the transfer function.

## Element → channel → look (the periodic table)
| Element | Channels | Look |
|---|---|---|
| Clouds/smoke | density + scattering | soft additive, MEDIUM=oilcloud |
| Water | density + velocity | advected splats + SDF skin |
| Fire | density + temperature | blackbody colour, EMISSIVE, rises |
| Aether | low density, luminous | iridescent between-glow |
| Plasma | charge + temperature + EM | emissive filaments, glint |
| Lightning | charge over tau | animated 4D charge advection |

## SDF boolean set
Union = `min(a,b)` · Subtract = `max(a,−b)` · Intersect = `max(a,b)` · Smooth = `smoothUnion`

## Constants & thresholds the canon commits to
| Thing | Value |
|---|---|
| Sky-organ alpha | 0.05–0.11 (ghost-faint) |
| Lab stroke river | post 400ms / drink 1.2s |
| Airglow shells | green 557.7nm @ ~90km · red 630nm @ ~150km |
| Aurora oval | 67° maglat (Kp0) → ~58° (Kp6); curtains 100–320km |
| Kordylewski | L4/L5 = Moon dist ±60°; librate ~89 days; ~6° across |
| Scene scale | R=100 = 6371 km |
| Tetrahexel | 4 channels (Aether/Umbra/Nexus/Tau), 6 connections |
| Splat parsers | PLY (rgb u8 / f_dc) · .splat (32-byte) · .ksplat → Phase B |

## Tells & smells
- A demo scene with no home in Forge/Lab/composer → **orphan; will scatter**
- Simulating physics live in-browser → **wrong doctrine; bake and ingest**
- A "transient" object with no tau phase → **dead matter; give it breath**
- Splat renderer claims without checking Phase B → **v1 draws points, not ellipses — be honest**
- Bright, loud sky organs → **wrong; the sky whispers (faint + additive + null-guarded)**
