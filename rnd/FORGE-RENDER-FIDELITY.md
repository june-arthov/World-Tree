# Forge Render Fidelity — Blender ↔ Three.js (2026-07-10)

Two Percy wishes: *"Compare ACESFilmic tone mapping curves between Blender and Three.js"* and
*"Calibrate shadow bias values between Blender EEVEE and Three.js PCFSoftShadowMap."* Both are about
the forge being a true **mirror** of Blender — an object placed here should look like it does there.
This documents the differences and what the forge now does about each.

## 1. Tone mapping (view transform)

Blender and Three.js both apply a *view transform* — the curve that maps unbounded linear HDR light
to the 0–1 the display shows. They are **not the same curve**, so identical materials/lights read
differently across the two apps unless you match the transform.

| Blender view transform | Nearest Three.js `toneMapping` | Notes |
|---|---|---|
| **AgX** (Blender 4.x DEFAULT) | `AgXToneMapping` | Desaturates highlights gracefully, no hue-shift blowout. This is what a modern Blender scene looks like. |
| **Filmic** (Blender 2.8–3.x default) | `ACESFilmicToneMapping` | Not identical (Filmic ≠ ACES) but the closest built-in; punchy, slightly warm, crushes highlights harder than AgX. |
| **Standard** | `LinearToneMapping` | Straight sRGB, no filmic shoulder — clips hard. |
| **Khronos PBR Neutral** | `NeutralToneMapping` | The glTF-viewer standard; preserves material albedo best (least tint). Good for asset review. |
| Raw / None | `NoToneMapping` | Debug only. |

**Key takeaway for the crew:** if a scene authored in Blender 4.x looks washed-out or over-punchy
when it lands in the forge/`/worlds`, it's the transform mismatch — Blender is on **AgX**, our
default was **ACESFilmic**. Pick **AgX** in the World tab to match. (ACES stays the forge default
because it flatters the procedural-studio IBL; AgX is one click away.)

Exposure: Blender's "Exposure" (stops) and our `toneMappingExposure` (linear multiplier) are the same
knob in different units — `multiplier = 2^stops`. The World-tab Exposure slider is the linear form.

**Shipped:** World tab → *Tone map (Blender view-transform)* selector — ACES / AgX / Neutral /
Reinhard / Cineon / Standard / Raw. Switching recompiles scene materials (`needsUpdate`) and is saved
in the scene's world-state (round-trips through Save-to-Forge). `window.__setTone(name)` for the
Copilot/MCP.

## 2. Shadow bias (EEVEE ↔ PCFSoftShadowMap)

Shadow maps sample depth from the light's view; finite resolution + projection skew cause two classic
artifacts, and the levers differ between engines:

- **Shadow acne** — a surface shadowing itself (moiré/dots on lit faces). Fixed by biasing the depth
  comparison *away* from the surface.
- **Peter-panning** — the shadow detaches from the caster's contact point (object looks like it
  floats). Caused by *too much* constant bias.

| EEVEE lever | Three.js lever | What we set |
|---|---|---|
| Light → Shadow → **Bias** (normal-offset, world units) | `light.shadow.normalBias` | **0.02** — the primary acne killer; offsets the sample along the surface normal, so it scales with geometry and doesn't peter-pan flat faces. |
| (implicit constant bias) | `light.shadow.bias` | **−0.0004** — a tiny constant trim for residual acne on faces near-parallel to the light. Kept small to avoid detachment. |
| EEVEE **Soft Shadows** / filter | `light.shadow.radius` (with `PCFSoftShadowMap`) | **3** — widens the PCF penumbra toward EEVEE's soft look. |
| Shadow **Cube/Cascade Size** | `light.shadow.mapSize` | 2048² (was already set). |

`normalBias` is the modern, geometry-aware lever and does the heavy lifting — a large constant
`bias` is the old way and is what causes peter-panning, so we lean on `normalBias` and keep `bias`
near zero. Tuned for the forge's ~1m primitive scale and the sun frustum (±15 units).

**Shipped:** `sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02; sun.shadow.radius = 3;` in the
forge sun setup. Verified headless (values live, no console errors).

## Verified
`__setTone` cycles ACES→AgX→Neutral→ACES (distinct enums); shadow bias/normalBias/radius read back
−0.0004 / 0.02 / 3; 7-option selector present; zero console errors. Both wishes marked done.

## Open follow-ups (not blocking)
- A side-by-side capture (Blender `capture_viewport` vs our `eyecheck`) of the same asset under each
  transform — the render-diff loop from the BLEEVR bridge R&D. Needs the desktop Blender connected.
- Per-light shadow-bias exposure in the N-panel if artists hit acne on unusual scales.
