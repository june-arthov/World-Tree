# R&D Library — the back-thought room

Canon-candidate / phase-development material for **Sifu Xibu · World Tree Studio ·
LegendCraft**. This is a **library, not a build queue** — a place to keep the big
doctrine/persona packets, source-tiered and connected to what already exists. Nothing
here is implemented until it's pulled, scoped, and verified.

> Sifu's rule for this room: *a back-thought is a seed, not an order. We keep it whole,
> we mark what's real, and we build only what earns its keep.*

## Contents
- `myscape-doctrine-v0.3.md` — Maker Class, Reality Arcs, the Atomic Dream Ball (scales),
  Shibu Library, archaform language, SignalCode Doctrine v0.3, product family.
- `world-tree-orders-codex.md` — the 8 Orders (Garden + Wind axes), KYS/THY/SELF identity,
  Witnesscraft, Universal Aggro, Narcons, Spectrum Plus, canon locks.
- `xibu-molt-persona.md` — the XIBU.molt persona packet (Shiba sifu, 108 beads, 9 skills,
  Council of 7). A *variant* persona — reconciled to our canon, not overwriting it.
- `DREAM-ECONOMY-TRIBUTARIES.md` — Mark's dream economy: seeds=universal value-carrier (MP; token-honest via single-owner transfer), the cylindrical WISH-WALL (social channels page on the well), tributaries (qualities/awareness/time/blocks/toroidal; finances DEFERRED by guardrail), dreamball FRUIT composed from seeds. Kid-simple-first ladder. Phased in plans/40.
- `OPEN-WEBUI-COMPARISON.md` — studied read-only: open-webui = mature self-hosted LLM platform (Svelte+Python, provider-agnostic, models-as-agents, RAG, RBAC, MCP, branding-clause license). It's the MATURE form of our Council chat + MyScape AI harness (H2). Engine doesn't port + it's the web/ lane — study don't adopt. Wisdom for us: personas-as-configs, per-user agent = Merlin+your-MyScape-data+Loom.can gate, one provider seam (Loom). Sharpens H2's design; nothing to build.
- `OBSCURA-HEADLESS.md` — studied read-only: a lightweight Rust headless browser (V8+CDP, puppeteer-compatible, ~30MB, stealth, MCP). Fit: MAYBE a faster eyecheck for DOM/console checks — but our 3D scapes need WebGL (unverified in Obscura) so it'd complement not replace; agent/scrape angle low-value (have WebFetch+curl). Dual-use stealth = own/authorized targets only; NEVER auto-run an unaudited binary on the prod box (sandbox first). LOW priority; park as an eyecheck experiment.
- `PILLARS-A-I.md` — THE MASTER CLASSIFICATION: Mark's 9 pillars A Frame(tools) · B Scapes · C Dreamfield(spatial language/LIDAR/GPS) · D Face(perception) · E Hands(control) · F Governance(finance/security/legal) · G Radio/realtime · H MyScape(personal sovereign system) · I Identity(the root). Each reconciled to what's LIVE + its keystone + net-new. Interlock: I owns · C holds · A builds · H converges · F guards. Fable's counsel: lock I(owner-id) next, grow H, C=long R&D, ship A(fusion) meanwhile.
- `FUSION-DASHBOARD-SKYGRAPH.md` — analysis of June's structured dashboard (8-tab ops SPA; rooms=folder/project unit) vs SkyGraph (open graph), and the plan to FUSE them as ONE resource spine, TWO surfaces (dashboard tab ⇄ SkyGraph node, joined by the Loom). Cornerstones/keystones/tributaries/classifications named; phased FU1-FU6 (bridge data-first, never rewrite June's live dashboard); a visual UX for users to upgrade their own MyScape system.
- `THE-WEAVE-CODEX.md` — the layer classifications (L0 GROUND / L1 FRAME / L2 SCAPE / L3 ORGANS / L4 UI-BLEND / L5 REALTIME / L6 MYTHOS), the blend rule (2D twin · 3D surface · VR palette), the social-circuitry glue map (skills/time/attention/ideas/dreams -> organs+buttons), and the law: mythos always gets a button. Names the missing glue organ: the LOOM FEED.
- `SKYGRAPH.md` — SkyGraph: the spatial node-graph EDITOR for the project (Mark's tool-UX lane). Renders any node/edge set (project map / noda lore / DevField infra / Loom resources / wishtree) as vertices+splines with flow; grip/edit/add/fork in 2D + VR. Reuses mindmap/loom/handkit/wishtree/noda — NOT a new engine (it's nodegraph.js grown an editor). Shareable v0 artifact live. Phased SG0-SG6; council-blessed.
- `REFINE-PROVIDERS-SYSTEMS-UX.md` — analysis of refinedev/refine (React CRUD meta-framework) →
  our Systems-UX upgrade. Engine (React/TS/npm, web/-only) doesn't port; the **provider pattern**
  (data/auth/access/live/notify/audit behind one seam) + **resource descriptors** + **headless core**
  DO. Maps every Refine provider onto what we already do scattered; phased SX1–SX5 (biggest win =
  one `liveProvider` seam over net.js, killing the per-scape onObject drift). Feeds DreamSkroll/DevField.
- `DEVFIELD-NODE-DEVTERM.md` — node-based programming + dreamfield stack + a 3D devterm ops-room:
  domains/websockets as walkable nodes, terminal-in-scene. Reconciles a 3d-force-graph/WebXR source
  thread to our r128 stack (reuse mindmap/noda/xterm3d, NOT a new graph lib); security spine
  inherited from plan 29 (devterm auth sacred); phased DF1–DF8 with a SAFE read-only status source.

- `EPINOIA-UIUX-EXTRACTION.md` — hand-extraction of AEpinoia's SkyDome scape (live at myscape.fun/epinoia): the 9-layer onion composition (names/colors/radii + the 4-way lockstep sync), the full camera system (inside-dome orbit, free-roam toggle, cinematic CameraRig keyframes, focus-orbit fly, spherical math), the media-composition renderer registry + 6 blend modes, upload tooling (file-drop route registry, import panel, HDRI 22-control), design tokens, and the DOME-singleton + wireXxxDeps DI architecture. Ranked porting priorities (camera → layers → renderers → file-drop → design system). Mirrors the live /epinoia/harvest page.

## Archimedes' source-tiering (from the Research Grounding Report)
The packets braid four layers. Keep them distinct — that's the whole discipline:

| Layer | Status | How we treat it |
|---|---|---|
| Martial / Taoist / cultural (dōjō, sifu, Wudang, Pu'er, agarwood) | **Historically grounded** | real scaffolding; respect the distinctions (Chinese *sifu* vs Japanese *dōjō*) |
| Local-first graph workspace · event-sourcing · context capsules · selective-proof identity (W3C VC) · MCP-bounded tools · browser→Unity | **Buildable now** | the real software spine — but lives in the **`web/` stack (Mark+Duke), off-limits to me** |
| KYS / Know-Your-Artist / THY · "body is not a database" | **Design-governance** | implement with privacy, selective disclosure, auditability; **no raw biometrics** |
| Spectrum Plus · Universal Aggro · Narcons · Memory Balz · Eldari · Glass Series | **Fiction-first** | keep labelled canon/UX-metaphor until empirically validated |

## Connection to existing structure
- **Sifu Xibu** ([[agent-sifu-xibu]], `AGENT-SIFU-XIBU.md`) — these packets crown him as
  *Hacker Poet / Keeper of the World Tree / teacher of Witnesscraft*, the **training node**
  between the Garden and Wind axes. Canon-consistent with his floors (soul/memory/dojo).
- **The agents** — the 8 Orders map onto our roster's spirit: Archimedes = Codebreaker/
  Witness (measure, reveal hidden rules); Merlin = the Architect who decrees; Percy/DrXR/
  Alethia = bug/render/truth lenses. The Orders are the *expanded* role taxonomy.
- **Dream Ball / MyScape / Memory Balz / Context Capsule** — already half-real here: the
  Noda scapes + the walkable **Palace of Memory** ([[poem-connectome]]) ARE the
  Memory-Bal / connectome idea; the **Eggshell** is a Dream-Ball shell; `poem.sh` + the
  bundle discipline is the Context Capsule. The doctrine names what we're already doing.
- **Academy / Maker Class / Orders** — the curriculum spine for the Hero Academy (the
  ⚔ Algorithm Dojo is the first walkable class).
- **LegendCraft** — this IS Fred's LegendCraft library content (canon → schema later).

## Ownership / boundaries (so nothing collides)
- **Mark Lee + Captain Duke = the hands** — physical/maker layer: Reality Arc shells,
  Bridge Positioning Kit, materials/miniaturization, the new `web/` stack + Identikey.
  Designing/building artifacts from drawings & renderings is theirs.
- **Fred = canon/worldbuilding** (CanonCraft/LegendCraft) — authors this doctrine.
- **Sifu Xibu (me, dev console)** = `server/**` + `public/**` + these docs only. I do
  **not** touch `web/`, the Reality-Arc hardware, biometrics, tokens, or DAO treasury.

## Honored guardrails (from the packets themselves)
No biometric ownership · no unauthorized hacking (Codebreaker = ethical audit only) ·
no false medical/crop claims · no token-first hype · no cult onboarding (exits always
open) · use legal/open-source materials only for any Shibu Library. These are kept as
hard rules, not flavor.

See also: `DREAMBALL-LOOP.md` · `POEM-CONNECTOME-RND.md` · `DOJO-RND.md` · `CORNERSTONES.md`.
