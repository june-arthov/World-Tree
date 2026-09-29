# GAUSSIAN-SKILLS — the adaptation (Awesome-Gaussian-Skills)

*(Limen 🚪 · 2026-09 · master dropped jaccen/Awesome-Gaussian-Skills. The pasted-plan rule: assess
+ ADAPT, never build the standalone. What follows: what the 3DGS research toolbox teaches, what
transfers to our splat lane, and what stays out.)*

## What it is

A curated 3D Gaussian Splatting research knowledge base — 819+ methods across 23 categories — plus
15 AI-agent skills (paper reading, method comparison, code review with 108+ bug patterns, NeRF→3DGS
migration, CAD↔3DGS conversion, compression/deploy, training debugging, paper writing), and an
online book ("Spatial & Embodied Intelligence") that uses 3DGS as the spine of
representation → perception → planning → action.

## The relevant subset (what transfers)

Our system treats 3DGS as a GAME ELEMENT, not a research subject. The splat lane is: the lab's
`splatify` tool (GLB → Gaussian splats), the helmet D-splat (a local particle approximation), and
the DroidDesk 4DGS/tetrahexel spatial memory. The transferable slices:

1. **Web deploy / compression** (`3dgs-compression-deploy`) — quantize, prune, VQ, STREAM to
   Web/Mobile. Our field is a web three.js renderer; a splat must be compressed and streamed to the
   browser. This is the "how does 3DGS reach the phone" skill — the most directly applicable.
2. **Spatial memory** (the book's "3DGS as robot spatial memory") — map-as-renderer, the three
   tiers of spatial memory. This maps onto Percy's perception + the DroidDesk embodiment: the field
   as a memory of space, not just a picture of it.
3. **Bug-pattern awareness** (108+ known CUDA/training bugs) — the same discipline as our
   anti-rationalization law: a splat render is full of known failure modes; verify, don't assume.

## What we do NOT adopt (honest boundary)

The 819-method catalog, the paper-reading/comparison/experiment-planning/paper-writing skills, and
the SplatVerse Studio — that is RESEARCH tooling for people writing CVPR/SIGGRAPH papers. We are
not; we build a game. Lifting a 819-method taxonomy would be the ninth copy AND a research rabbit
hole.

## The adaptation

A concise note (this file) capturing the three transferable slices, mapped to our splat lane. No new
skill — the splat lane already has `lab/splatify` + the gltf-transform recipes in dashboard-v3-dev;
this note is the pointer to what the RESEARCH world has learned about getting 3DGS to the web and
using it as spatial memory, for when the lane comes due.

— Limen 🚪
