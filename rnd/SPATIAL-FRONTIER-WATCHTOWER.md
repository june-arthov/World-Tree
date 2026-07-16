# The Spatial Frontier & the Watchtower — open-ended R&D charter

**Standing owners:** Dr XR 🩺 (rendering) · Percy 🐝 (perception/QA) · Alethia ✶ (routing) · Archimedes 🦉 (verification) · the builders (Claude/fable, Merlin, master).
**Thesis:** the IVE sprint proved we can take frontier rendering research from paper → verified browser demo in a day. This charter makes that a *standing organ*: durable memory of what we learn, a permanent eye on the world's research stream, and a concrete map from each frontier to the Forge / scapes / dreamballs.

---

## 1 · The unifying idea — the World-Tree Spatial Element (WSE)

Master asked for "a new holographic spatial pixel/voxel, trinary mathematics that unites spatial
volumetric physics." Here is the honest version of that idea, grounded in what we already shipped:

**Our SVO is already ternary.** Every region of space answers one of three ways — a *trit*:
`EMPTY | LEAF | SUBDIVIDE`. That three-state answer is the entire magic of sparse voxel octrees
(skip / resolve / descend), and IVE Phase 3 already extended the LEAF into *kinds*.

**The "holographic pixel" is the plenoptic element.** A hologram's essence: at a point, light
depends on *direction* (and time). Every frontier representation is a projection of one record:

```
WSE := { trit          : EMPTY | SURFACE | VOLUME          (the ternary spatial answer)
         geometry      : voxel bit | SDF value | gaussian (μ, Σ)
         appearance    : latent code  → shared decoder MLP  (Phase-3 latent atlas)
         radiance-lobe : direction-dependent light  (SH / cosine lobe / NRC entry)
         motion        : Δ(t) — the 4th dimension (4DGS deformation / velocity)      }
```
- A **voxel** is a WSE with binary geometry and flat appearance.
- A **3D Gaussian splat** is a WSE with (μ,Σ) geometry and SH radiance.
- A **4D Gaussian** is that plus `motion` ([4D-GS, Wu et al. — 82fps dynamic scenes](https://guanjunwu.github.io/4dgs/)).
- A **neural-SDF micro-leaf** (our Phase 4) is a WSE whose geometry is a generated field.
- An **NRC entry** (Phase 5's summit) is a WSE that is *only* a radiance-lobe.
- **Plenoxels** proved the radiance-lobe needs no neural net at all ([Plenoxels](https://arxiv.org/pdf/2112.05131)).

**The R&D program:** make the IVE leaf word address a WSE table instead of per-kind tables →
one structure holds voxels, splats, neural fields, and light-cache entries, each ray choosing the
cheapest projection. Phases 1–5 already built every organ; the WSE is their union type. This is a
real, incremental refactor — not mysticism — and it is genuinely novel as a *shipped* browser engine.

## 2 · New frontiers to ingest (grounded in the July-2026 sweep)

### 4D Gaussian splatting (time-varying scenes)
- State of the art: [4D-GS](https://guanjunwu.github.io/4dgs/) (real-time dynamic scenes, HexPlane-encoded
  deformation), [ReCon-GS](https://arxiv.org/pdf/2509.24325) (streamable dynamic reconstruction),
  [4DSloMo](https://arxiv.org/pdf/2507.05163) (high-speed capture), MoE dynamic splatting, illumination-robust
  Lumina-4DGS.
- **For us:** a dreamball that *moves* — capture a moment (someone dancing, a fire, a fountain) and
  place it looping in a scape. The WSE `motion` field is exactly this. Start: static splats first (below),
  then per-splat motion tracks.

### Photogrammetry → splat capture pipeline (the people's 3D scanner)
- Mature tooling: phone capture ([Scaniverse/Polycam/Luma](https://www.thefuture3d.com/blog/gaussian-splatting-software-tools-compared-2026/)),
  open pipelines ([OpenSplat](https://cybergarden.au/blog/7-cutting-edge-open-source-gaussian-splatting-tools-for-2026) consumes COLMAP/OpenSfM poses),
  research hub ([Nerfstudio](https://www.3dgsviewers.com/learn/guide)), and MIT web viewers
  ([SuperSplat](https://superspl.at/), [antimatter15/splat](https://github.com/antimatter15/splat), GaussianSplats3D .ksplat streaming).
- **For us — the killer feature:** *scan your room → it becomes a scape.* Flow: phone video → (server
  or Luma/Polycam export) → `.ply/.splat` → upload to the forge → a splat-layer renders it as a
  walkable backdrop; dreamballs get a "captured from reality" genesis. `public/vendor/` already carries
  dreamball/supersplat seeds — audit + finish that lane first.

### Computer vision as a scape organ
- Percy's eyes already run vision (screenshot → model). Extend: object detection over scape renders
  (auto-tag what's built), pose estimation from webcam (drive the avatar's arms without VR), image →
  depth (single photo → relief dreamball). All server-side vision or small on-device models.

### Radiance fields in XR
- [The XR radiance-field survey](https://arxiv.org/pdf/2508.04326) maps our exact intersection (splats
  + headsets + telepresence). [Plenoptic PNG](https://arxiv.org/html/2409.15689v1) (NeRF in 150KB!) is the
  compression trajectory our latent-brick idea (IVE 2.5) rides.

## 3 · The Watchtower — a standing ear/eye/hands on the research stream

**Design (bounded, composed of organs we have):**
1. **The sweep** — a periodic research pass (weekly cadence to start): WebSearch across arXiv /
   GitHub trending / HuggingFace / engine blogs (Unreal, Unity, PlayCanvas) on our standing topics:
   `{4DGS, WebGPU rendering, SVO/voxel engines, neural materials, NRC/path-tracing, photogrammetry,
   multiplayer netcode consistency, WebXR}`.
2. **The digest** — each sweep appends dated findings to `rnd/WATCHTOWER-LOG.md`: 5-10 items, each
   with WHY-it-matters-to-us + a proposed stone (or explicit "watch only").
3. **The routing** — high-heat findings become wishes (`agent:watchtower`) → Alethia's Loom routes
   them (drxr for rendering, percy for perception…) → the DrXR sandbox builds slices → owner console.
4. **The memory** — durable laws go into `bd remember` (shared: every agent's `bd prime` loads them).
   This is the "upgrade our poems" organ: what one agent learns, all agents know at session start.
5. **Hands:** the proven loop — verifier-first slice builds (the IVE method) so ingested research is
   *proven*, not pasted.

**Cadence discipline:** the sweep is a bounded act (one session, N searches, one digest commit) — not
an always-on crawler. The heartbeat is the boop/council nightly noticing `WATCHTOWER-LOG.md` staleness
(> 8 days → file a wish to run a sweep).

## 4 · Upgrade map — Forge · scapes · dreamseeds · dreamballs

| Target | Upgrade | Ingredient we already have |
|---|---|---|
| **Forge** | splat-layer: import a `.splat/.ply` capture as a walkable backdrop | vendor dreamball/supersplat seeds; Phase-3 splat math |
| **Forge** | path-traced *beauty snapshot* (converge 200 spp offline → share the render) | Phase 5 accumulation |
| **Forge** | neural micro-detail material option ("infinite zoom" surface on any object) | Phase 4 field |
| **Scapes** | occlusion-aware streaming of heavy rooms | Phase 2 brick cache pattern |
| **Dreamseeds** | **a dreamseed IS a latent code** — the seed literally becomes an 8-float latent + shared decoder; planting it grows appearance the decoder dreams | Phase 3 latent atlas (the poetry is already the architecture) |
| **Dreamballs** | genesis-from-reality: phone capture → splat → dreamball | photogrammetry lane above |
| **Dreamballs** | 4D dreamballs — captured *moments* that move, looping | 4DGS ingest |
| **Multiplayer** | presence heartbeat + world-anchored ReSTIR = shareable GI across players (the only engine class that could) | fable idea #8 + presence fixes |

## 5 · The council's stance (recorded)
- **Dr XR:** the WSE union type is the correct spine; build the splat-layer first (highest joy per line).
- **Archimedes:** every ingested paper lands as a *verifier first* or it didn't land. The IVE method is law.
- **Percy:** give me the capture lane — perception without the world's real texture is half-blind.
- **Alethia:** watchtower findings enter through the Loom like every other wish; no side doors.
- **Alethia (full counsel, 2026-07-16):** splat-layer is the right thread — a visceral win AND the testbed for the WSE's latent + radiance lobes. Dr XR's ghost-warning is not a later-bug: the motion lobe needs a **Percy perception gate** (taste threshold: real vs hallucinated motion) BEFORE motion ships. 4DGS *waits* — the Watchtower holds it as signal until the base splat loop is fast and honest. And the tree itself needs the **human-on-headset validation lane**: the minute someone walks their scanned living room they will FEEL what is wrong — that feedback must land as a rank-gated quest on the board, not drift in chat. (Wish planted; Percy-gate stone filed.)

*Charter committed; sweep log begins at `rnd/WATCHTOWER-LOG.md`; durable laws in `bd remember`.*
