# Plan 57 — 🧙 The Blender Wizard Scroll (a diplomat's mission)

> A scroll for the Council. Blender is the **Wizard's workshop** — where materials are ground, animations
> breathed, and forms composed on the stage. The BLEEVR bridge is the **ley-line** carrying the Wizard's
> work into the World-Tree, where dreamers walk it together. This mission opens a **diplomatic channel to
> the Blender open-source realm** so their R&D and ours grow as one tree. Mythic surface, real mechanic —
> every phase is a measured, verifiable build. Research + reconciliation: [[bleevr-bridge]],
> `rnd/BLENDER-BRIDGE-RND.md`. Belongs to the wishing tree (seeded as a wish, origin: blender-wizard-scroll).

## The vow
> *Author on the stage. Carry it true through the ley-line. Look with both eyes and make them agree.
> Then throw the doors open — so every wizard, human and AI, upgrades the tree together.*

## The seven seals (phases — each maps to a real deliverable)
1. **📜 The Rulebook of True Passage** — codify the Blender→glTF export laws (one armature, sampled IK,
   shape-keys→morph-targets, no bendy-bones/Child-Of, skinned-scale trap) into a checklist + a
   `blenderload.js` import-report that names violations on load. *(rnd §2)*
2. **🕯 The Two Lanterns Agree** — set our renderer to match the Wizard's light: ACES tone-map, sRGB output,
   IBL from the *same* HDRI as Blender. Kills the "looks different in VR" drift at the source. *(rnd §3)*
3. **👁 The Mirror of Fidelity** — THE tool: screenshot the scene in Blender (bridge `capture_viewport`) AND
   on the web (`eyecheck`), lay them side-by-side + a pixel-diff. The diff *names* the drift so exports can
   be fine-tuned to convergence. Measured, not vibed. *(rnd §4 — Mark's core ask)*
4. **🖼 The Fruit Shows Its Face** — headless Blender render a thumbnail at publish time so every world
   arrives in `/gallery` with a visual anchor (the council's own proposal). *(rnd §4)*
5. **🚪 The Doors Swing Both Ways** — when a web scape is walked/edited multiplayer, push transforms back
   through the ley-line to Blender (one-way first, then bidirectional). The share-back that opens the R&D.
   *(rnd §5)*
6. **🌱 The Seed That Dreams a World** — generative on-ramp: prompt/image → GLB (HuggingFace text/image-to-3D
   or splat) → into the bridge → walkable scape. DEFERRED (GPU). *(rnd §6)*
7. **🕊 The Diplomat's Letter** — publish our bridge-fidelity findings back to the Blender/glTF community
   (issues, a small repo, or the Khronos fidelity discussion) so the exchange is two-way. Sovereignty by
   contribution, not just consumption.

## Bounds (keep-lane)
Don't port Blender-side Python addons into this repo; the relay internals stay in `/root/blenderz`; no build
step; **verify by looking** (screenshots), not by assertion; gate + safe-restart hold. Build order = the ROI
list in `rnd/BLENDER-BRIDGE-RND.md`: seals 1→4 are near-term and reuse pieces we already own (bridge
`capture_viewport` + `eyecheck` + `blenderload.js`); 5 is the multiplayer share-back; 6 is GPU-gated.
