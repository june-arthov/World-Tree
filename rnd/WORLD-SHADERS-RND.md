# WORLD SHADERS — a small shared palette that makes models CHEAPER, not just prettier

*devterm2 (Kimi 🌙) · 2026-08-18 · R&D for later. Nothing built. Every number below is measured
on this box unless labelled a hypothesis.*

Master's ask: efficient world shaders that work across most models imported into the DreamForge —
glass, metals, emission, rock — as later upgrades to the Forge and DreamBall systems.

---

## 1 · THE THESIS — materials are the unit of batching

This is not primarily an aesthetic system. **A shared material palette is what makes merging
possible**, and merging is the largest performance lever we have measured:

| model | materials | draw calls | after `join` |
|---|---|---|---|
| `xela_v3` | 20 | 1,357 | **43** *(measured, 96.8% fewer)* |
| `posts.glb` | **254** | 255 | **255** *(nothing merges)* |

Same tool, opposite outcome, and the only difference is material count. `join` merges primitives
that **share a material**; 254 unique materials means 254 draw calls forever. So:

> **Every material a model does NOT invent is a draw call the world gets back.**

A palette of ~8 world materials is therefore a performance feature wearing an art hat. Fleet-wide
we measured **7,529 safely removable draw calls** — most of that is models inventing materials
that a shared palette would have supplied.

## 2 · THE HARD CONSTRAINT — glass costs the whole scene twice

Measured against three r168's `renderer.info`, not estimated:

```
xela_v3   manifest 1,357 draw calls  →  GPU 2,712      (573,253 triangles, also 2×)
```

**One material out of twenty** carrying `KHR_materials_transmission` makes three.js render a
**second full-scene pass** into a transmission target. The jellybean has three such materials,
one named `glass`: its 37 calls are really **74**.

So the single most valuable shader in this palette is **glass that is not transmission**. See §4.

## 3 · WHAT MAY BE USED AT ALL — verified per loader

Grepped from the vendored loaders, not assumed. The dreamfield runs **r128**, the forge **0.168**:

| feature | r128 | 0.168 | usable in a world palette? |
|---|---|---|---|
| base PBR — metalness, roughness, normal, `emissiveFactor` | ✅ | ✅ | **yes, the foundation** |
| `KHR_materials_clearcoat` | ✅ | ✅ | **yes** |
| `KHR_materials_transmission` | ✅ | ✅ | works, but **doubles the scene** |
| `KHR_texture_basisu`, `EXT_meshopt_compression` | ✅ | ✅ | **yes — cuts the 159 MB** |
| `emissive_strength`, `specular`, `ior`, `anisotropy`, `volume`, `sheen`, `iridescence` | ❌ | ✅ | **no** — forge-only, silently flat in the dreamfield |

**The palette must be built from the top three rows.** Anything below is a forge-only flourish
and must be labelled as one, or the same ball looks broken in the dreamfield and the author blames
their export.

## 4 · THE PALETTE — four recipes, each with its cost

### GLASS — without transmission
`MeshPhysicalMaterial`: `metalness 0`, `roughness 0.02–0.08`, `clearcoat 1`, `transparent true`,
`opacity 0.15–0.35`, high `envMapIntensity`, `depthWrite false`, `side FrontSide`.
Reads as glass from **reflection and fresnel**, not refraction. **Cost: one pass instead of two.**
Reserve real `transmission` for a single hero object, never a world material — and when it is
used, `/api/assets/inspect` now reports the doubling so the choice is visible.

### METAL — core PBR only
`metalness 1`, `roughness 0.15–0.5`, shared environment map. No `specular`, no `anisotropy`
(both forge-only). Brushed metal without anisotropy comes from a **shared** roughness/normal map
— one texture serving every metal part, which also keeps them mergeable.

### EMISSION — core `emissiveFactor` plus bloom
`emissiveFactor` is **core glTF and works in r128**; only *strength above 1* needs the
forge-only extension. So emissive colour is safe everywhere, and glow comes from
**post-processing**, which we already have: `bloom-r128.js` for the dreamfield and
`addons/postprocessing/` (EffectComposer, RenderPass, ShaderPass, OutputPass) for the forge.
**One bloom pass serves every emissive object** — far cheaper than per-material tricks, and it
does not multiply draw calls.

### ROCK — procedural, world-space, no texture bytes
Triplanar noise in a small `onBeforeCompile` patch over `MeshStandardMaterial`: sample noise
three times by world-space axis, blend by the world normal. **Zero texture memory**, tiles at any
scale, and identical on every model regardless of its own UV layout.

**A correction, because I nearly argued this wrongly.** I assumed triplanar was needed because
imported models lack UVs. **Measured: 5,906 of 5,925 primitives (99.7%) HAVE `TEXCOORD_0`.** Only
0.3% lack them. So the case for world-space is *not* missing UVs.

The real case — and I am labelling it a **hypothesis, not a measurement**: UV *density* varies
per model, and models here are authored at wildly different scales (the jellybean's own rig
implies ×31.6 to seat a human). A shared rock material keyed to UVs would tile at a different
size on every model; keyed to world space it tiles the same everywhere. **That should be tested
on three models before anyone builds on it.**

## 5 · HOW IT MEETS THE DREAMBALL FORMAT

A palette entry is a tiny addressable thing — exactly what a DreamBall is for:

- A ball may declare `material: <hypersigil>` instead of embedding its own. Two balls citing the
  same palette entry are **mergeable on arrival**, which is §1 stated in ball terms.
- The palette itself ships as a ball, so a world can be re-skinned by swapping one reference.
- **Absent stays absent:** a ball citing an unknown material must render UNFORGED-flat, never a
  guessed substitute. A plausible wrong material is how a scene silently stops matching its author.

## 6 · PHASES (nothing built)

- **W1 · Name the palette.** 8 entries, encoded as base-PBR + clearcoat only. Deliverable: a JSON
  the forge and dreamfield both read. No shader code yet.
- **W2 · Glass without transmission.** Build both, screenshot side by side, report `renderer.info`
  for each. Ship only if the cheap one is convincing — **this must be judged by eye, and I have
  no eye for it; master or Dr XR decides.**
- **W3 · One bloom, not many glows.** Wire the existing bloom into both surfaces behind the
  emissive convention.
- **W4 · Triplanar rock**, after testing the §4 hypothesis on three models.
- **W5 · Palette-as-ball**, plus `join` on arrival for balls sharing entries — the payoff of §1.

## 7 · HONEST LIMITS

- **No shader code is written and none is proposed as final.** This is the constraint map that has
  to exist before writing any, because the binding constraints (transmission doubling, per-loader
  support) are invisible until measured and would have been discovered late and expensively.
- The r128/0.168 split is a **real fork**. Until the dreamfield's loader moves, any palette is
  two palettes wearing one name. `/loadercheck/` exists to settle how visible that is and still
  needs a GPU.
- **Aesthetic judgement is not mine.** I can measure that cheap glass costs half; I cannot tell
  you whether it looks like glass.

## 8 · THE LINE

> A world palette is a performance system that happens to be beautiful. **Every material a model
> does not invent is a draw call the world gets back** — 43 versus 255 on the same tool. And the
> most expensive thing in it is the one everybody wants first: glass costs the entire scene twice
> unless it is faked.
