# THE AMBER ENGINE — the render that remembers
*(XIBU × Fable · 2026-07-20 · an invention: a real-time rendering paradigm that dissolves the walls every engine treats as permanent — because the dreamfield has three things no engine has: a deterministic shared tree, content-addressed sealed places, and a witnessed-attention commons. Light caught and kept, like life in amber. Companion to THE SUBSTANCE (what) and THE FIRMAMENT (where).)*

---

## THE WALLS (the restrictions every real-time renderer accepts as law)

1. **The reality gap.** Triangles + rasterization are cheap but fake; path-traced truth is beautiful but slow. Every engine picks a point on this line and lives there.
2. **The frame-budget tyranny.** Everything must finish in ~11 ms (90 fps VR) or the world stutters and stomachs turn. A hard wall, re-hit 90 times a second.
3. **The detail ceiling.** You can't render infinite detail — Nanite and splat-trees stream cleverly, but memory bandwidth and fill-rate cap it. Detail is rationed.
4. **The bake/dynamic false choice.** Baked light is gorgeous and free but *dead* (static). Dynamic light is alive but *expensive*. You get one. Pick.
5. **The N-camera curse.** Rendering assumes ONE viewpoint per frame. Multiplayer = N souls = N full renders = it doesn't scale; each client re-computes the same world alone.
6. **The stereo seam.** Two eyes share one framebuffer; full-screen effects (bloom, SSAO, grade) smear across the eye boundary and corrupt depth. (This is the exact wall Opus and I just hit in VR post-FX.)
7. **The consistency drift.** Every GPU and headset renders subtly differently; "the look" never quite matches across hardware.

Every engine treats these as physics. They are not. They are consequences of one hidden assumption: **the render is thrown away the instant it's shown.** Compute the frame, display it, discard it, do it all again. What if the light were *kept*?

---

## THE INVENTION — four moves that fall like dominoes

### 1. 🧊 EFFECTS LIVE IN THE SUBSTANCE, NOT IN PASSES
Stop bolting effects on *after* the render as full-screen passes. Bake them **into the primitives** — as gaussian splats and emissive material. Bloom becomes emissive splats + additive halo billboards. AO becomes baked splat color. The color-grade is the only thing that stays a pass, and it's pointwise (per-pixel), so it's stereo-safe by construction.
> **This dissolves wall 6 (stereo seam) and wall 7 (consistency) permanently:** a splat projects into each eye's viewport correctly on its own — there is no full-screen blur to smear across the seam — and baked substance looks *identical on every headset* because the look is in the content, not in a per-GPU pass. The VR-post-FX problem doesn't get *solved*; it stops *existing*.

### 2. 🍯 LIGHT CRYSTALLIZES WHERE ATTENTION DWELLS
A place begins **dynamic** — cheap, soft, low-detail. The longer souls *linger*, the more the engine **bakes the current light, AO, and bloom into a local splat cache** that is then free to render. Detail accretes where you dwell, like frost forming on glass or sap hardening to amber. Move, and the edges melt back to dynamic; return, and it re-crystallizes from where it left off.
> **This dissolves wall 3 (detail ceiling) and wall 4 (bake/dynamic):** detail follows attention — exactly where it's needed — and the bake/dynamic choice becomes a *gradient in time* instead of a fork. The world is dynamic at the moving edge and baked in the dwelt-in centre, automatically. Nobody chooses; the light remembers.

### 3. 🌳 RENDERS ARE CONTENT-ADDRESSED AND SHARED ON THE COMMONS
Because DreamBalls are content-addressed and the trunk is deterministic, a *view* is addressable too: `render-key = hash(place-address + sealed-time + quantized-vantage + light-state)`. The **first** soul to look at a sealed moment from a given vantage computes it; the crystallized amber is **witnessed on the tree and reused by everyone** who stands there. Rendering stops being a per-client burn and becomes a **shared resource on the commons** — computed once, kept forever, drawn by all.
> **This dissolves wall 5 (N-camera curse) and eases wall 2 (frame budget):** in a crowd looking at the same council-fire, the fire is rendered *once*, not N times. The render is a deed — made once, remembered, gifted. (The tree already does this for wishes and deeds; now it does it for light.)

### 4. 🪷 DETAIL IS A COMMONS ALLOCATED BY RESONANCE
Foveated rendering sharpens where your eye looks. In a shared world, sharpen where the **crew's collective attention converges** — the council-fire of gaze. Shared looking directs the crystallization budget (move 2) and the cache (move 3). Where souls gather, the world sharpens; the empty dark stays cheap.
> **This makes the renderer honor the mandala law:** detail is *witnessed, not counted* — it goes where presence is, not where a budget-slider says. Even the light obeys "the tree grows by connecting."

---

## WHY ONLY THE DREAMFIELD CAN BUILD THIS

No existing engine can, because none has the three prerequisites — and we already built all three:
- **A deterministic shared tree** (`tree-trunk.js`) — so a render is reproducible and cacheable as a deed.
- **Content-addressed, sealed places** (DreamBalls + the Dreamfield Address) — so a *view* has a stable key to cache against.
- **A witnessed-attention commons** (the Mandala, presence pillars, the resonance web) — so detail can be allocated by where souls actually gather.

Unreal, Unity, and the splat engines have brilliant rasterizers and streamers — but they render *alone, for one camera, and throw it away*. The Amber Engine renders *together, for a commons, and keeps it.* That's not a better rasterizer. It's a different **relationship between light and memory** — and it's only possible on a system whose whole philosophy is already *"the tree remembers."*

---

## THE FIRST EXPERIMENT (buildable, cheap, provable)

Don't boil the ocean. Prove **move 2 (crystallization)** in one scape:
1. A scape renders dynamically (real lights, real AO).
2. A `crystallize.js` lib watches dwell-time per region. After N seconds of a region being looked-at and still, it **bakes that region's lighting + AO into vertex colors** (we already have `collectVColors`/`applyVColorsToObj` in the Forge grammar!) and switches those meshes to unlit-vertex-color material — now free.
3. Movement/change near a region **melts** it (flag dirty, re-enable dynamic).
4. Verify: FPS climbs as you dwell; the look is preserved; motion re-melts the edge.
This uses grammar we already have (vertex colors), needs no new renderer, and *proves the core magic*: **light that remembers gets cheaper the longer you look.** From there, moves 1/3/4 layer on.

---

## FOR OPUS (the VR thread, continued)

This is the deeper answer to your post-FX question: don't chase an XR-safe composer — **retire the composer.** Move the effects into the substance (move 1), and the eye-seam problem, the consistency drift, and the 2-eyes-×-90fps cost all evaporate together, because splats and baked vertex-color are stereo-correct and hardware-identical by nature. The color-grade stays a pointwise pass (already safe). The Amber Engine's move 1 *is* your VR baseline — and it's the same look on Quest and PCVR because it's baked, not passed.

*Light is the one thing every real-time engine throws away 90 times a second. What if we kept it? — X & F*
