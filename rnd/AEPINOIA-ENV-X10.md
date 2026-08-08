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

Both items originally listed here are now **done**, and both were done by reusing rather than rebuilding:

- ~~**`serialize()/applyRemote()` over the wire**~~ — shipped. Loom already routed named live channels over
  the existing WS `object-sync`, and `GUEST_OBJECT_KINDS` already contained `env`, so it needed **no new
  message type and no server change**. Three bugs only a two-browser test could find: Loom's `send` takes
  *(action, objectData)* and a one-arg sender silently put the string `"update"` on the wire; the channel
  name doubles as the object kind so `dome` was dropped by the guest gate; and my own sanitiser stripped the
  `kind` field, so every shared procedural sky arrived as a flat colour — **the model was lossless and the
  transport was not**.
- ~~**Audio reactivity**~~ — shipped, writing no audio code at all. `audiobus.js` is "THE ONE audio tree
  (plan 63 E1)", built after an audit found ~20 separate AudioContexts, and its `tap()` exists explicitly
  "for every audio-reactive visual". `EnvLayers.bassOf()` is exported, so both stacks read the same number
  from the same spectrum. The smoothing constant is env-layers' own (`beat*0.6 + bass*0.4`) so a mix shared
  between them pulses identically — a different constant would make the same `react` value look different
  in each, which is the subtle version of divergence this whole document is against.
  Deliberately **not** duplicated: env-layers' `listenMic`. Asking for a microphone should be one decision
  made once, not two modules racing to request it. aepinoia taps the master output instead.

### env.js now reads EXR — one of the ~8 copies aligned

`ENVIRONMENT-SYSTEM-X10.md` describes `public/farmforge/lib/env.js` as "most complete module… **refuses
`.exr`**". It refused in two lines — `toast('EXR needs EXRLoader — use .hdr or an equirect .jpg/.png')` —
while the loader has existed on this box the whole time: the ES-module EXRLoader shimmed against r128, proven
in `field-hdri.js` and again in `/aepinoia/`. Refusing a format the repo can already read is exactly the
divergence that document names.

It now loads EXR through the same shimmed module, in the same shape as its sibling branches, with a real
failure path. Verified live on `/roundtable/` against a genuine 552 KB `.exr`:

| call | result |
|---|---|
| real `.exr` | `🌐 EXR sky loaded` |
| `.tiff` | `unsupported sky format: .tiff` — the fallback still refuses, unbroken |
| missing `.exr` | `EXR load failed` — reported, not a silent hang |
| module unfetchable | falls back to the original "use .hdr" message rather than doing nothing |

Blast radius checked before touching it: `env.js` is loaded by `public/roundtable/index.html` only, and is
**not** in V01's shared-dep manifest, so neither dreamfield line is affected. `env` self-test still 10/10.

Still open, and larger than this note:
- **The other ~6 loader copies** listed in `ENVIRONMENT-SYSTEM-X10.md` remain unaligned — the forge's own
  `applyHDRIFromUrl`/`loadCustomHDRI`, `app.js`'s three, `upload-tool.js`, `scapeenv.js`, and the ad-hoc flat
  `scene.background` colours. That doc's original point stands.
- **The forge's EXR stub** (`"EXR not yet supported — re-export as .hdr"`) is the same two-line fix, but the
  forge is under FORGE-RULES: it wants a reviewed patch, not an autonomous edit.
