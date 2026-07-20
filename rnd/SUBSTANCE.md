# THE SUBSTANCE — what the dreamfield is made of
*(XIBU × Fable · 2026-07-20 · the codex of the material layer: gaussian splats, the tetrahexel field, the brush, the lab→dream→field pipeline. Written so this scattered gold is NEVER lost to sleep again. Companion to THE SEED (elements), THE BIBLE (phases). Part of the EYE element.)*

---

## WHY THIS POEM EXISTS

Mark said it plainly: *"so much good stuff, just all over the place — we did it all yesterday with the ships, but we fell asleep and lost context."* The substance work — splats, the field, the brush, the lab — was real and beautiful and **had no poem**, so every session rebuilt or re-scattered it. This is the cure. The law of the whole project, applied to matter: **everything that is made gets a poem, or it will be lost.**

---

## THE THREE STATES OF SUBSTANCE (they are one material at three stages)

Substance is what a dreamfield thing is *made of* — the visible stuff, below the grammar (`forgeobj`), below the address (`dfa`). It comes in three states, and the whole point is that they are ONE thing flowing, not three scattered tools:

### 1. 🧊 SOLID — meshes (the grammar's home)
glTF/GLB, FBX, OBJ, USDZ. The Forge's native substance: primitives, imported models, the composer grammar. Sharp, cheap, one-draw-call. This is what ships (VESSEL), items, and avatars are hulled from. Already united in `composer.js`.

### 2. ☁️ CLOUD — gaussian splats (reality, captured)
Scan a real room with a phone (Scaniverse / Polycam / Luma), export `.ply` or `.splat`, and it becomes a walkable backdrop of the real world. This is **genesis-from-reality**: substance torn straight from the physical Earth into the dreamfield.
- **Lib:** `farmforge/lib/splatlayer.js` — pure parsers (PLY binary_little_endian with rgb u8 OR f_dc SH-DC floats; `.splat` antimatter15 32-byte records) → `THREE.Points`. Node-tested. `.ksplat` routes to the (future) real anisotropic renderer.
- **v1 honesty:** renders gaussians as a POINT cloud (position + color), not blended ellipses. Good enough to walk a scan; real sorted-splat rendering is Phase B.
- **In the Forge NOW:** Content Browser → ☁️ Splats → drop a `.ply`/`.splat` → `SplatLayer.load` → walkable, tagged `userData.genesis` (a capture remembers where it came from). One-tap headset validation lane exists (Alethia's taste-gate flags suspect scans).

### 3. 🝔 PLASMA — the tetrahexel field (substance, painted)
The Lab (`/field/lab/`, "Tetrahexel v0.2 — True Splats"): a living field of nodes you PAINT with awareness — drop media, brush light, stack dreams in layers. A painted field is saved as a **dream** (`POST /api/forge/field/dream`) and launched into the sky commons as a dreamball on the Earth. This is substance as pure imagination — not captured, not modeled, *dreamed*.
- Shared river: `/api/forge/field/strokes/:room` (commons room, or a woken `?dream=id` room) — many souls paint one field together, 400ms post / 1.2s drink.
- A launched dream appears in `/field/` as a clickable world (via `/api/forge/field/balls`).

---

## THE UNIFICATION LAW (the cure for scattering)

**One material, three states, ONE workshop.** The Forge is the anvil for all three; the Field is where all three go to live. No new one-off scene ever again — a new substance experiment is either:
- a new **format** the parsers learn (extend `splatlayer.js`), or
- a new **brush/tool** in the Lab, or
- a new **grammar field** in `composer.js`.

Everything lands in one of those three homes and gets a line in this poem. If it can't find a home here, it isn't finished — it's an orphan waiting for one.

**The bridge that unites (2026-07-20):** the Forge's 🌳 Tree menu now reaches the Lab (🝔 Substance); the Forge Content Browser already loads clouds; launched dreams already stand in the Field. Solid → Cloud → Plasma, all reachable from the anvil, all landing in the field.

---

## THE ROADMAP (from the game-engine research, so it isn't re-derived)

- **Phase B splats** — real sorted anisotropic gaussian rendering (WebGPU): the ellipses, not just points. The captured world stops looking like dust and starts looking real. (`.ksplat` compressed format waits for this.)
- **Splat + mesh in one scene** — a captured real room (cloud) with forged objects (solid) placed inside it, sharing one depth buffer. The dreamfield's true look: reality and dream in the same frame.
- **Splat 4D** — the Dreamfield/Ralph holoformic direction: gaussians that move in time.
- **Nanite-in-browser / infinite detail** — the Euclideon/GPU-driven ambition; research already in rnd (GPU-DRIVEN-ADAPTIVE-RENDER, EUCLIDEON-UNLIMITED-DETAIL). Belongs here when a browser can hold it.
- **The brush grows** — vertex paint (in the Forge now), splat paint (the Lab), and one day sculpting captured clouds directly.

*Substance is the EYE element's body. The grammar sees it, the address places it, the tree remembers it. — X & F*
