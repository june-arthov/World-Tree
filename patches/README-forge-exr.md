# `forge-exr-support.patch` — give the forge working EXR

**Status: PREPARED, NOT APPLIED.** FORGE-RULES.md rule 4 — *"AI AGENTS PRODUCE PATCHES, HUMANS PROMOTE"*.
`public/forge/index.html` is untouched by this work.

## What it fixes

The forge's file picker accepts `.exr` and then refuses it, in two places:

```js
if(/\.exr(\?|$)/i.test(url)){ toast('EXR not yet supported here — re-export as .hdr (EN3)'); return; }
const applySky=(url,kind)=>{ if(kind==='exr'){ toast('EXR not yet supported — re-export as .hdr (EN3)'); return; }
```

The comment explaining why was **true when written**: *"forge's vendored addons have no EXRLoader"*. I
checked — `public/vendor/three168/addons/loaders/` genuinely had DRACO, FBX, GLTF, MTL, OBJ, RGBE and USDZ,
and no EXR. The deferral was honest, not an oversight.

## What was verified before writing a line of the patch

The forge runs **three r0.168** with locally vendored addons, not the r128 CDN globals the rest of the
dreamfield uses — so the shimmed r128 EXRLoader used by `field-hdri.js` and `/aepinoia/` is the **wrong**
loader here. The right one is a real ES-module addon. The only one on the box is from three ~0.184.

Version skew 0.184 → 0.168 is the whole risk, so it was checked rather than assumed:

1. **Every symbol it imports from `three` is exported by r0.168** — `DataTextureLoader`, `DataUtils`,
   `FloatType`, `HalfFloatType`, `LinearFilter`, `LinearSRGBColorSpace`, `RedFormat`, `RGFormat`,
   `RGBAFormat`. All nine confirmed in `three.module.js`'s export list.
2. **Its other dependency was already vendored** — `addons/libs/fflate.module.js`, which the relative
   import `../libs/fflate.module.js` resolves to correctly from `addons/loaders/`.
3. **It actually decodes.** A probe page loaded the vendored loader against the forge's own importmap and
   read a real 552 KB `.exr`: `THREE.REVISION "168"`, texture **1024×512**, type `1016` (HalfFloat), no
   error, zero page errors.

## What the patch changes — 5 hunks, 195 characters

| | |
|---|---|
| import | `EXRLoader` beside `RGBELoader`, from the same `three/addons/` map |
| comment | the "no EXRLoader" note is now false; replaced with what is actually true |
| `applyHDRIFromUrl` | the early return becomes `isExr`, dispatching to `new EXRLoader()` |
| toast | "loading EXR…" alongside the existing sky/HDRI messages |
| `applySky` | the sky-library gate drops its refusal — it delegates to `applyHDRIFromUrl`, which now handles it |

It reuses the existing `onTex` / `onErr` / PMREM path unchanged, so EXR gets the same environment+background
treatment, the same disposal, and the same error toast as HDR. No new pipeline.

## Already in place

`public/vendor/three168/addons/loaders/EXRLoader.js` is **committed and served** (200). It is inert — nothing
imports it until this patch is applied — so it can sit there safely and the patch is a single-file change.

## To apply

```bash
cd /root/dashboard_v3
git diff public/forge/index.html            # RULE 2: check for changes that are not yours FIRST
git apply --check patches/forge-exr-support.patch
git apply patches/forge-exr-support.patch
# reload /forge/ and drop an .exr on the World panel's HDRI upload
git add public/forge/index.html && git commit -m "feat(forge): EXR skies (EN3 retired)"
```

`git apply --check` was clean against the live file at the time of writing. If the forge has changed since —
it changes several times a day — **re-run the check and merge rather than force**. That is rule 1 and rule 2,
and the July clobber is what they exist to prevent.

## To revert

```bash
git apply -R patches/forge-exr-support.patch
```

## What this does not do

- It does not touch `upload-tool.js`, `app.js`, `scapeenv.js` or the other loader copies listed in
  `rnd/ENVIRONMENT-SYSTEM-X10.md`. Five remain unaligned after this one.
- It does not add EXR to the *upload* path's validation — `/api/public/upload` already accepts `.exr`
  (the comment at the uploader says so), but that was not re-verified here.
- It does not test the forge end-to-end with an EXR through the UI. The loader is proven against r0.168 and
  the patch parses as a module, but the click-path belongs to whoever promotes it.
