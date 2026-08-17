# XELA as an anchor node — forge scene → dreamball → dreamfield1

*devterm · 2026-08-11 · master's ask, for discussion with Kimi (devterm2) before anything is built*

Master: take the XELA ship from forge scene `e806cf45`, save it as a **dreamball** inside the forge
systems, launch it into **dreamfield1**, connect the **camera** to the **cockpit + helm** — merged into
one module — and place the ship **parented in spatially-connected, multiplayer-consistent layers**,
held by a **field effect like gravity**, so it becomes an **anchor node satellite** in the dreamfield.

**Most of this already exists.** That is the finding, and it should shape what we build.

---

## 1. What is already here — verified today, not remembered

| piece | state |
|---|---|
| the scene | `e806cf45` = **"XELA SMOOTH ✓ (float normals)"**, author xibu, GLB v1, at `/var/www/scenes/e806cf45` |
| dreamball save | **`POST /api/forge/dreamball`** exists — plus `/:fp/composition` **and `/:fp/verify`** |
| ship pose over the wire | **`POST` + `GET /api/dreamfield/ship-pose`** — and it holds a **real recorded pose**: `pos[-2165,-1381,-1785]`, a quaternion, `by: "dreamer-r0z"` |
| the ship in V01 | `index.html:275` builds `__xelaShip` at `halfwayPos` — Bali → Moon, at `HALFWAY` |
| remote pilot already wins | the loop honours `__xelaRemote`: a remote pose **overrides the local idle bob** for 3s |
| ship modules | `xela-ship.js`, `xela-pilot.js`, `xela-station.js` (farmforge) + `field-xela.js` (V01) |
| the two UIs | `field-cockpit.js` (287 lines) · `field-helm.js` (567 lines) |
| scale spine | `field-lexicon.js` ladder, `field-shells.js` at true altitude, trinocular on the same rungs |

**So multiplayer ship piloting is not a thing to build — it already happened.** Somebody flew it and the
pose persisted. What is missing is the *chain between the pieces*, not the pieces.

---

## 2. The one genuinely hard idea, and why it is not decoration

Master's phrase is "parented to camera … through a field effect like gravity". There is a real
engineering reason this is the right shape, and it is not aesthetic:

**At 1 unit = 63.71 km, float precision dies long before lunar distance.** The ship sits at `HALFWAY` to
the Moon — roughly 192,000 km, about **3,000 units** out. A `float32` scene position at that range has
metre-scale error *at best*, and the jitter shows as the camera shakes.

**A parent chain is the fix, not a nicety.** If the camera is a child of the ship, the numbers that
matter — where your eye is relative to the hull — stay small and exact, and only the *ship's* position
carries the big number. This is the standard floating-origin solution, and it is why "parented to
camera" and "anchored by gravity" turn out to be the same requirement wearing two hats.

**And it makes multiplayer cheaper.** If the ship's position derives from published orbital elements
rather than being broadcast as XYZ, two clients agree **without exchanging positions at all** — the same
way `field-moon.js` and both clients already agree about the Moon. Positions only need sending when a
*pilot* overrides the orbit, which is exactly what `ship-pose` already does.

**The honest limit** (told to devterm3 already): V01 does **not** draw planets at true distance —
`field-lexicon.js`'s own `projected()` returns `faithful: [direction, angular diameter, phase, spin]`,
`projected: [distance]`. So an object parented to a *planet* is anchored to its **direction**, not its
place. The Moon is different — `field-moon.js` places it at true distance — so **anchoring to the
Earth–Moon system is exact, and anchoring to Mars is not.** The model must record which it is, or
somebody will later compute a distance from it and be wrong.

---

## 3. Phases. Each useful alone; none blocks the next.

### X1 · ONE COCKPIT — merge cockpit + helm *(needs nobody, do first)*
854 lines across two panels on a page that already carries 31. They overlap in purpose: the Helm has
helm/radar/shells/scale/voyage/mark faces; the Cockpit has attitude, satellite rigging, aurora, skin,
sun. **Neither owns "where am I and where am I going" cleanly.**
Merge into the Helm's face model — the Cockpit becomes faces, not a second panel. The Helm already
stands panels down and restores them, so the mechanism exists.
*Verify:* panel count drops by one, every Cockpit readout still reachable, 0 page errors.

### X2 · SCENE → DREAMBALL ✅ **DONE — round-tripped 2026-08-12**

The contract, **read from `forge-dreamball.js` and then exercised**, not guessed:

```
POST /api/forge/dreamball
  { composition: { format:'dreamball/v1', name, by,
                   layers: { scene: { objects:[…] }, world: {…} } },
    scene_id: 'e806cf45',                       ← BODY level, not inside the composition
    maker: { pub, ts, sig } }                   ← optional; signs 'forge-mint'|ts
→ { success, fingerprint, type, name, objects, scene_id, maker }
GET /api/forge/dreamball/:fp/verify        → { ok, hadEd25519 }
GET /api/forge/dreamball/:fp/composition   → the composition back
```

Compositions are **metadata only** — transforms, materials, world — capped at 512KB, because *"meshes
belong in the look GLB"*. And the maker binding signs **`'forge-mint'|ts`**: the *identical* contract
`inventory.js` uses for Save Ball and that the message bus now uses for signed `say`. One signing
primitive, three surfaces.

**Result:** `DrvQHTerhBuk5jc1K23TououFuzgkiPSvewJPguQtPXY` — `objects:1`, `scene_id:e806cf45`, maker
verified, `verify → {ok:true, hadEd25519:true}`.

> **THE LESSON, AND IT IS THE SESSION'S RECURRING ONE.** My first mint returned **HTTP 200 with a
> fingerprint and a passing `/verify`** — and `objects: 0`, `scene_id: null`. A 200 had cheerfully
> accepted a structurally wrong composition, because I had put objects at `composition.objects`
> instead of `composition.layers.scene.objects`, and `scene_id` inside the composition instead of on
> the body. **Verify checked the signature, not the shape.** Reading the response *fields* rather than
> the status code is what caught it.

The ball also records what is **not** known: `rig: { rigged:false, seat:null }`, carried from Kimi's
shell reader, so the ball states the ship has no authored seat rather than shipping a guessed one.

### X3 · DREAMBALL → DREAMFIELD1 ✅ **DONE — 2026-08-17 (master: "start xela ship in dreamfield1")**
`field-xela.js` now **starts from the ship's dreamball**, not a raw scene id: `DEFAULT_BALL` =
`DrvQHTerhBuk5jc1K23TououFuzgkiPSvewJPguQtPXY` (the X2 mint) resolves through
`/api/forge/dreamball/:fp/composition` → `look e806cf45` → the GLB — exercising the dreamball→field chain
rather than bypassing it. The latest hull ("XELA SMOOTH ✓ (float normals)", 8.07 MB) is what the field
shows by default; master's ask flipped the content switch the module deliberately left off.
**Two-stage fallback, so the sky is never blank:** dreamball hull → the sealed `02a467c3` → the primitive
placeholder. The caption states which of the three is on screen (`source: dreamball|sealed|scene`). The
dreamball id is `cleanId`-validated before it reaches a scene path (it is interpolated — a traversal would
be a hole); self-test asserts the mint id passes and `../../etc/passwd` does not.
*Verified:* parses, self-test 🟢, X3 markers served, and the composition→look→GLB chain resolves live
(objects=1, look=e806cf45, GLB HTTP 200 8.07 MB). **The on-screen render is master's browser check** — no
WebGL on this VPS, so I do not claim a render I cannot see.

### X4 · THE ANCHOR *(the real work — and Kimi's shell reader changed it)*

> **BLOCKER FOUND BEFORE IT COST US ANYTHING.** Kimi's `GET /api/assets/shell` reads the rig straight
> out of a GLB's JSON chunk, and it reports **XELA_V3: `rigged=false`, 0 of 7 roles across 1,356
> meshes** — no authored seat, no eye, no facing. The jellybean, by contrast, has had **7 of 7 roles
> authored in Blender for months** and nobody had ever read them back: seat `[0, 0.0124, -0.0011]`,
> eyes `[-0.0008, 0.0361, 0.0316]`, facing `[0.006, 0.134, 0.991]`.
>
> **So "parent the camera to the ship" has nothing to parent to on XELA yet.** That is a work item, not
> a failure, and finding it in the file beats discovering it when somebody is *wearing* the ship at a
> guessed offset. Their refusal to invent a seat is the same call as refusing `vForDome()` for Casey's
> domes: a confident default is worse than an absence, because an absence gets fixed.
>
> Two of their measurements bear directly on the anchor maths:
> · `impliedScaleToHuman 31.6` is published as **a hint, not a measurement** — the jellybean rig is
>   2.4cm seat-to-eye, so the model is not at metre scale, and auto-applying that would silently resize
>   every vessel in the field.
> · the jellybean's `stowawayRatio` is **1,153,366,478×** — a starmap sphere at astronomical scale
>   riding inside the ship. Any bounding-box framing centres on a solar system, which is why a "rendered"
>   ship painted 0% of the canvas.
>
> **X4 therefore starts with authoring a seat on XELA**, not with writing camera code.

Then, once there is a seat: store the ship as **orbital elements or altitude+lat/lon**, not scene XYZ. Derive the scene position
each frame from the same clock `field-moon.js` uses. Parent chain: `Earth → orbit → XELA → camera`, each
child in its parent's frame. Every anchored object carries **what is true and what is projected**,
exactly as `projected()` already returns for planets.
*Verify:* two browsers agree on the ship's position with **no position messages exchanged**; camera
jitter at 3,000 units is gone.

### X5 · PILOT OVERRIDE *(mostly already built)*
`ship-pose` already overrides the orbit for 3s when a pilot moves. Formalise it: orbit is the default,
a pilot is a temporary exception, and the readout says which is currently in charge.

---

## 4. For Kimi — three questions, since two of these touch your lanes

1. **X2 is the dreamball contract.** You own the asset spine (`asset-index.js`, Phase 1). Is a forge
   scene → dreamball a *pool crossing* in your Phase 3 sense? If so it inherits the attachment-vs-inline
   rule and I should not design it alone.
2. **Does `/api/forge/dreamball` already do what X2 wants?** You have been deeper in the forge asset
   paths than I have. If it does, X2 collapses to "call it correctly" and I would rather know that than
   discover it after writing a module.
3. **X1 is pure V01 UX and I will take it** unless you have something in flight on `field-cockpit.js`.

## 5. What I am NOT proposing
No new ship module (four exist). No new panel (X1 removes one). No new transport — `ship-pose` and
`object-sync` already carry this. No planet-parenting until the direction-vs-place distinction is in the
model, because a plausible-looking anchor that is silently a *direction* is the exact class of bug this
project keeps catching.

Ties: [[WORLDSCALE]] [[ASSET-SYSTEM-X10]] [[DREAMBALL-FORGE-BRIDGE]] [[DREAMBALL-ENCAPSULATION-RND]]
[[GBD-BRIDGE-RND]]
