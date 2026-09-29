# Chapter 5: The Substance — What the Dreamfield Is Made Of
*Source: `rnd/SUBSTANCE.md` (2026-07-20) — the codex of the material layer. Part of the EYE element; companion to THE SEED (elements) and THE BIBLE (phases).*

## Core Idea
Substance is what a dreamfield thing is *made of* — the visible stuff below the grammar (`forgeobj`) and below the address (`dfa`). It comes in **three states that are ONE material flowing**, and the law of the project applies to matter: **everything that is made gets a poem, or it will be lost.**

## Frameworks Introduced
- **The Three States of Substance**:
  1. 🧊 **SOLID — meshes** (glTF/GLB, FBX, OBJ, USDZ): the Forge's native substance — primitives, imported models, the composer grammar. Sharp, cheap, one-draw-call. Ships (VESSEL), items, avatars. United in `composer.js`.
  2. ☁️ **CLOUD — gaussian splats** (reality, captured): phone-scan a real room (Scaniverse/Polycam/Luma) → `.ply`/`.splat` → walkable backdrop. **Genesis-from-reality**: substance torn from the physical Earth into the dreamfield. Lib: `lib/splatlayer.js` — pure parsers (PLY binary_little_endian with rgb u8 OR f_dc SH-DC floats; `.splat` antimatter15 32-byte records) → `THREE.Points`. Node-tested; `.ksplat` routes to the future anisotropic renderer. Captures carry `userData.genesis` (a capture remembers where it came from); Alethia's taste-gate flags suspect scans.
  3. 🝔 **PLASMA — the tetrahexel field** (substance, painted): the Lab (`/field/lab/`, "Tetrahexel v0.2 — True Splats") — paint a living field with awareness: drop media, brush light, stack dreams in layers. Saved as a **dream** (`POST /api/forge/field/dream`), launched into the sky commons as a dreamball. Substance as pure imagination — not captured, not modeled, *dreamed*. Shared river: `/api/forge/field/strokes/:room` (400ms post / 1.2s drink); launched dreams appear in `/field/` via `/api/forge/field/balls`.

- **The Unification Law** (the cure for scattering): *One material, three states, ONE workshop.* The Forge is the anvil for all three; the Field is where all three live. **No new one-off scene ever again** — a new substance experiment is either:
  - a new **format** the parsers learn (extend `splatlayer.js`), or
  - a new **brush/tool** in the Lab, or
  - a new **grammar field** in `composer.js`.
  If it can't find one of those three homes, it isn't finished — it's an orphan waiting for one.

## Anti-patterns
- **One-off scenes**: every scattered demo is future lost context. Route into the three homes.
- **v1 dishonesty**: the splat renderer currently draws POINT clouds (position+colour), not blended ellipses — say so. Real sorted-splat rendering is Phase B.
- **Building without the poem**: the substance work was real and beautiful and had no poem, so every session rebuilt or re-scattered it. The doc *is* the cure.

## The Roadmap (from game-engine research, so it isn't re-derived)
- **Phase B splats** — real sorted anisotropic gaussian rendering (WebGPU): ellipses, not points; `.ksplat` waits for this
- **Splat + mesh in one scene** — captured room (cloud) + forged objects (solid) sharing one depth buffer: reality and dream in the same frame
- **Splat 4D** — the Dreamfield/Ralph holoformic direction: gaussians that move in time
- **Nanite-in-browser / infinite detail** — the Euclideon/GPU-driven ambition (rnd: GPU-DRIVEN-ADAPTIVE-RENDER, EUCLIDEON-UNLIMITED-DETAIL)
- **The brush grows** — vertex paint (Forge, now), splat paint (Lab), one day sculpting captured clouds directly

## Key Takeaways
1. Solid → Cloud → Plasma is one material at three stages, all reachable from the Forge's anvil (🌳 Tree menu → Lab bridge, 2026-07-20).
2. Every new substance idea gets routed to one of exactly three homes — format, brush, or grammar field.
3. Captured reality keeps its provenance (`userData.genesis`).
4. Write the poem or lose the work.

## Connects To
- **Ch 1**: PLASMA state = the elemental fields rendered as splats
- **Ch 4**: the Lab is the tetrahexel codex made touchable
- **THE SEED / THE BIBLE**: sibling canon — elements and phases
