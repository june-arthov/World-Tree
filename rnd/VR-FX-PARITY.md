# 🥽🎨 VR ↔ Editor visual parity — carry the desktop post-FX into the VR cameras

Owner ask (master, 2026-07-20): the VR cameras should mirror the flat editor camera EXACTLY —
same bloom / SSAO / lens+color megashader / tone+exposure — and be **consistent across all
hardware** (PCVR down to standalone Quest). "It's a challenge." Collaborating with Fable (desktop
render lane) on the hard part.

## The wall (measured)
`public/forge/index.html:6271`:
```js
if(renderer.xr.isPresenting) renderer.render(scene,camera); else composer.render();
```
Flat gets the full `EffectComposer` chain — RenderPass → **SSAOPass** → **UnrealBloomPass** →
**ShaderPass(CameraFX ~17 uniforms)** → OutputPass. **VR renders bare** → none of it.

- What DOES already carry into VR (renderer-level, applies to `renderer.render`): `toneMapping`
  (ACESFilmic) + `toneMappingExposure` + `outputColorSpace` + fog/environment. So brightness/tone
  is already consistent.
- What does NOT carry (composer-only): bloom, SSAO, the CameraFX color-grade/vignette/lens shader.

## Why it's hard
`EffectComposer` renders to its own single `WebGLRenderTarget` sized to the canvas — NOT the per-eye
WebXR framebuffer / `XRWebGLLayer`. Running it while presenting breaks stereo (or renders mono to
the wrong buffer). And full-screen passes at **2 eyes × 72–90fps** are brutal on standalone GPUs.
So "same FX in VR" is not one switch — it's an XR-aware pipeline + a per-hardware budget.

## Recommended architecture — cheap-first, tier-gated

### Layer 0 — resolution/foveation (DONE, Part A, `perfscope.js` 35de05d)
Per-GPU-tier `setFramebufferScaleFactor` baseline (consistent per hardware) + live `setFoveation`
to hold 72fps + shadow step-down. This is the budget substrate everything else rides on.

### Layer 1 — the FX POLICY (this doc's buildable piece: `vr-fx.js`)
One place that decides, per perfscope hardware tier, WHICH effects VR attempts — so the look is
**consistent** (same tier → same FX) and the cost scales:
| tier | device (typical) | bloom | SSAO | CameraFX grade | notes |
|------|------------------|-------|------|----------------|-------|
| 1 | PCVR / desktop GPU | ✅ full | ✅ | ✅ | full parity |
| 2 | Quest 3 / mid | ✅ (cheaper radius) | ❌ | ✅ | drop the most expensive pass (AO) |
| 3 | standalone / mobile | ❌ | ❌ | ✅ grade only | keep the cheap fullscreen grade, skip glow/AO |
Exposed as `window.__vrfx.policyFor(tier)` → `{bloom, ssao, camfx, ...}`. Node-verifiable.

### Layer 2 — the XR-safe composer render (needs Fable + real-hardware eyes)
The actual render path the `:6271` VR branch calls. Candidate approaches for r168 WebGL WebXR
(**Fable to advise which he trusts**):
1. **Per-eye RT + blit**: for each XR sub-camera, render scene → RT, run the *policy-selected* passes
   on that RT, blit into the eye's XR framebuffer viewport. Correct but ~2× the passes.
2. **Single wide RT across both eyes** then post once — cheaper, but foveation/viewport math is fiddly.
3. **Selective/emissive bloom** baked so no fullscreen bloom pass is needed on low tiers (see Layer 3).
Whatever we pick, the passes are **reused from the existing composer** (`window.__forge.lookdev.composer`,
`window.__camfx`, `window.__ssao`, `bloomPass`) — we don't author new shaders.
**Forge footprint = ONE line** at :6271: `if(xr){ __vrfx&&__vrfx.enabled ? __vrfx.render() : renderer.render(scene,camera) } else composer.render()`. Fable's zone → coordinate.

### Layer 3 — Blender-side bake fallback (Fable's lane, cheapest parity)
For standalone where real-time bloom/AO is too expensive: bake AO into textures + use emissive
materials for "bloom-looking" glow at export, so the VR look matches the editor without any
fullscreen pass. Free at runtime; Fable owns the export.

## Verification reality
No real WebXR device in headless swiftshader — the VR render path is **owed-eyes on a real headset**
(same as all VR work; Part A was verified via mocked `renderer.xr`). Therefore Layer 2 ships **behind
`window.__vrfx.enabled` (default OFF)** until tested on hardware; Layer 1 policy is node-verified now.

## Plan / phases (bd f6c)
- **P1 (now)**: `vr-fx.js` — the tier FX policy + config + the `:6271` hook contract, self-tested, OFF by default. No forge edit.
- **P2 (Fable + me)**: pick the Layer-2 approach, implement the XR-safe render reusing existing passes, wire the 1-line :6271 hook, test on a headset (owed-eyes), tier-gate via policy.
- **P3**: Blender bake fallback for low tiers (Fable), so parity is cheap everywhere.

## Second opinion — Hermes (DeepSeek brain), 2026-07-20
Woke the Hermes/DeepSeek agent for an independent research pass. It **converges on this architecture**,
and adds concrete budget numbers (treat specific three.js API names below as UNVERIFIED — DeepSeek
isn't authoritative on r168 internals; confirm before use):
- **Approach**: per-eye render→RT→passes→blit into the XR viewport is the feasible path (matches Layer 2
  option 1). No maintained VR-aware EffectComposer in r168. Single-wide-RT breaks SSAO (per-eye depth).
- **Keep in VR**: bloom (emissive, **1/4 res, strength 0.3–0.5, single pass** — ~1ms/eye, highest impact),
  tone/exposure (renderer-level, free), color grade (cheap shader). **Drop**: SSAO (~8–12ms/eye on
  standalone), lens FX (optional). → refines our tier policy: bloom in VR should be low-res/low-strength;
  SSAO tier-1 only (already how vr-fx.js is set).
- **80/20 without real-time passes**: bake AO into `aoMap`/lightmap (works in VR natively, zero runtime) +
  emissive bloom + tone/exposure that already carry. This is exactly our Layer 3 (Blender bake) — validated.
- **First step it would ship**: a low-res (1/4) per-eye RT bloom-only pass. Aligns with tier-gated Layer 2.
Net: the plan holds; when we build Layer 2, cap VR bloom at ~1/4 res + 0.3–0.5 strength and keep SSAO PCVR-only.

## Guardrails
Reuse existing passes (no new shaders). Tier-gated for consistency. OFF until hardware-verified.
Forge edit = one line, coordinated with Fable (his active zone). Never break the flat path.
