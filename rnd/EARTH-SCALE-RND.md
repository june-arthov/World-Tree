# Earth scale R&D — the incoming FBX vs the dreamfield

## What the FBX actually is (parsed, not guessed)

`game-workspace/incoming/earth.fbx` — Blender FBX 7.4 binary, 108 KB, one mesh `EARTH.001`:
  * 1,778 vertices (a low-poly sphere — the arrays are zlib-compressed, FBX 7.4 encoding)
  * bounding box **−500 … +500 → a sphere of radius 500 units**
  * a material/ShadingModel entry, no heavy geometry

So the FBX Earth is a **500-unit sphere**. It is NOT the real Earth at 1:1 — the real mean
radius is 6,371 km, and at 1:1 in metres that would be a 6,371,000-unit model (which WebGL can't
hold anyway). "At scale" here means the artist's own scale, not planetary scale.

## Comparison with the dreamfield

| | dreamfield Earth | FBX Earth |
|---|---|---|
| radius | 100 units | 500 units |
| vertices | 256×256 = 65,536 | 1,778 |
| relative scale | R=100 = 6,371 km (Moon at 6,034 units, true distance) | arbitrary |
| surface | real GEBCO heightmap displacement + day/night/water/clouds/aurora shader | bare low-poly sphere |

The FBX is **5× bigger** and **37× lower-detail** than what the field already has. Its geometry
is a downgrade; its only real value is as a scale reference.

## The "planet seems small" root cause

Not a scale bug. The field is already at true relative scale (Earth R=100, Moon at ~6,034 units =
the real 384,400 km). The "few metres" feel is (a) the default camera orbiting ~213 units out
(2.1× the radius) and (b) scene units reading as abstract. The compass's "fly to Earth" already
fixes (a); the HUD already prints real km.

## Scaling options (ranked)

  1. **Scale the FBX down to R=100** (`mesh.scale.setScalar(100/500 = 0.2)` on import). Cleanest —
     matches the field's R=100 convention that every module (markers, orbits, geoToField, presence,
     terrain displacement) already assumes. This is the only option that doesn't touch existing code.
  2. **Scale the dreamfield root up ×5** — possible (500 is still tiny, no precision problem), but
     it breaks every hardcoded R=100 assumption across ~a dozen modules for zero visual gain. Not
     worth it.
  3. **Scale the players down** — wrong; players/camera are already at the correct scale relative
     to R=100.

## Recommendation

Keep the dreamfield's R=100. If you want to use the FBX's surface, import it at ×0.2 so its
radius lands on 100 — but note its 1,778-vertex sphere is far below the current 65K-vertex Earth,
so it would be a visual downgrade unless it carries a texture the current one lacks. The
"bigger Earth" you're after is a camera-distance fix (fly closer), not a scale change — the
at-scale planet is already in there, Moon distance and all.
