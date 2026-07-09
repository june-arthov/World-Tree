# 🌳🔭 FUTURE ARCHITECTURE — the far-travel keystones & the utopia path
*(2026-07-09 · Fable + the council + three deep-research scouts · for Juna)*

The question: xibudojo's systems design today, consistency across users (audio/visual/interaction),
agentic building loops — analyzed through the eyes of master engine architects (Unreal/Unity),
research-grade distributed simulation, and a 5-year projection of AI-native engines. What do we
lay down EARLY? What is the utopia path? Reconciled, as always, to OUR real stack — concepts
adopted, stacks refused.

---

## PART I — XIBUDOJO AS-IS: the organ map (measured, not imagined)

**The spine that already works** (each with a proof harness):

| Organ | What it is | Proof |
|---|---|---|
| `net.js` ⟷ `mp-protocol.mjs` | ONE wire protocol, twin parsers, drift-gated | gate test fails on drift |
| co-action (plan 65) | ownership tokens (one-writer law), FAST lane (grip on move stream, server-enforced) + SLOW lane (kinded LWW + tombstones + never-resurrect), optimistic grab + deny-wobble, never-free handoff, exclusive claims (seats/edit-locks) w/ write-gate | objectcheck 10/10 |
| THE EAR (plan 63) | ONE AudioContext, 7 buses, earsuite = one mount in 5 scapes, spatial stones/zones/walls | audiohashcheck 5/5 (CA12 state-hash convergence) |
| faces/voice | WebRTC P2P mesh, renegotiation-glare-safe, live face textures | facecheck 8/8 |
| scenestate (plan 61) | Lamport LWW + per-room seq + snapshot/event-log | kinded tests |
| council brains | per-persona LLM keys, contract grounding, journals, REMEMBER reflex; Percy wakes on presence (bounded); Alethia seals grants | live-verified voices |
| wishing tree | wish → origin circuitry → realm → quest → build → MEMORY RING (never forgotten) → bell in the song | full-cycle verified |
| verification culture | eyecheck/facecheck/objectcheck/audiohashcheck/gate/secretscan — headless, repeatable | the real crown jewel |

**Honest weaknesses (the gaps the future will press on):**
1. **No interest management.** Every client gets every room event. Fine ≤20 users/room; dies at 100.
   (animState scene-filtering is a seed of relevancy, not a system.)
2. **No clock model.** LWW uses arrival order + seq; no server-time offset (CA7 unbuilt) — remote
   lerp targets jitter under latency variance.
3. **No entity model.** Objects are ad-hoc kinds in JSON; no component model; every new kind is
   hand-wired routing (suite.onObject chains).
4. **Rendering is r128-frozen.** CDN globals, no WebGPU path, no LOD/instancing discipline;
   scapes die by draw-call count, measured but not budgeted.
5. **No creator loop for non-coders.** Builders write JS; dreamers can wish but not BUILD.
   The gap between "wish" and "build" is bridged only by us (the agent council + Juna).
6. **Camera/motion is per-scape copy-paste.** Orbit+WASD+fly re-implemented ~10×; no virtual-camera
   system, no comfort layer beyond defaults.
7. **Identity is thin.** Supabase auth + guest names; no portable identity/consent/creation-ownership
   primitives (Pillar I named this; still the softest ground).

## PART II — scouts' findings (engine lessons · AI futures · social impact)

### Scout A — MASTER ENGINE ARCHITECTS (Unreal/Unity/Overwatch + the military-sim lineage)

**The consistency lineage (SIMNET '83 → DIS IEEE 1278 → HLA IEEE 1516 → Unreal → Overwatch):**
1. **Dead reckoning + threshold sends** (SIMNET/DIS): broadcast entity state only when the
   receiver's extrapolation would exceed an error threshold + heartbeat; receivers extrapolate.
   The single biggest bandwidth/smoothness win ever standardized. → *Gate player-move on
   dead-reckoning error + ~5s heartbeat; carry velocity in the pose message.*
2. **One owning simulator per entity; everyone else predicts** (DIS core). → ***Our plan-65
   ownership token IS this, independently rediscovered by us.** Single-writer is the invariant;
   LWW only the fallback for the unowned.*
3. **Coarse interest cells beat clever region math** — HLA-4 (IEEE 1516-2025) SIMPLIFIED its
   fine-grained DDM after 25 years. → *Room-as-cell + animState filter is the CORRECT
   architecture at our scale. No spatial AOI grids until a room exceeds ~30 avatars.*
4. **Predict everything by default, opt out explicitly** (Overwatch GDC 2017): optimistic apply,
   server orders truth, rollback on conflict; ECS state/behavior separation makes rollback a
   data-copy. → *Our optimistic grab + deny-wobble is this; keep kinded state as plain data.*
5. **Two lanes: latest-wins droppable pose vs ordered reliable edits** (Tribes; Unreal
   relevancy/priority/frequency). → *Plan-65's fast/slow split = the industry convergence.
   Enforce in mp-protocol: pose lane never queued.*
6. **Interpolate remote entities from a 2-3-state buffer, rendered ~100-200ms in the past**
   (Gaffer/Snapshot Interpolation); extrapolate only on underrun. → *net.js remote path: buffer
   timestamped poses + lerp/slerp — kills the jitter/snapping bug class permanently.*
7. **Reproducibility is the netcode superpower** (Factorio: every desync reproducible from an
   input log). → *Event log + headless replay = every "saw it once on Quest" bug becomes a test.*

**What veteran teams lay down early:**
8. **Content-addressed assets** (Unity SBP, Epic Lore/BLAKE3): hash = asset id → dedup + cache
   correctness free. → *forge-ingest: sha256 as stored id.*
9. **Perf gated at submit-time, not QA-time** (Perforce validator pattern; 16.67ms discipline).
   → *Promote scapecheck's draw-call/tri readings into gate-FAILING budgets; refuse over-budget
   assets at ingest.*
10. **Iteration speed is the multiplier** (Dreams' architecture-for-iteration). → *Our
    zero-build-step static JS + versionGuard auto-refresh IS the asset. Never add a bundler.*
11. **Version every persisted record; migrate-on-read** (universal regret). → *Stamp `v` on
    kinded/scene-state records NOW, before plan-61 freezes the format.*

**Node-based creation (the creator loop):**
12. **Blueprints won via the two-lane split**: engineers harden primitives; creators wire a
    curated node vocabulary. Never eval user JS — nodes ARE the capability boundary. → *Web
    equivalent: sandboxed node types (trigger-zone, timer, on-grab, play-sound, move-object,
    raise-wish, portal) over our existing verbs; composes with the Wasmer capability-bridge lane.*
13. **Visual ≠ easy; the wins are liveness + direct manipulation + remix** (Ko & Myers' six
    barriers; Rec Room Circuits→Studio arc proves toy tier + pro tier must coexist). → *Three
    requirements: live values on wires, run-where-you-stand, copy-any-world's-graph. Pro tier =
    the same graph as editable JSON.*
14. **The graph is DATA; the runtime is an interpreter** (Dreams). → *Behavior graph = one more
    kinded object: it syncs, LWWs, persists, rides ownership tokens — ZERO new sync machinery.*

**Camera & motion:**
15. **Many cheap virtual cameras + one priority brain** (Cinemachine): N dumb vcams, highest
    priority wins, blend on switch — never a god-camera. → *camdirector.js cures our known
    4-duplicate-camera disease.*
16. **VR comfort: teleport + smooth + FOV-vignette + snap-turn, user's choice** (Nature 2025:
    unmitigated smooth sickens 40-70% in 15min). → *Add teleport + vignette shader quad + snap
    turn as persisted comfort settings; goes on the plan-64 parity checklist.*
17. **Feel is authored, not simulated** (coyote time, input buffering, 2-3× gravity). → *One
    shared walk/fly controller with forgiveness windows, reused by every scape.*

**Scout A's LAY-DOWN-EARLY three:**
- **A formal entity-state replication contract** in mp-protocol: versioned pose msg with
  sequence/tick + velocity; DR send-threshold; interp buffer. (Sequence numbers are the classic
  can't-retrofit — rollback, replay, and lag-comp all need them.)
- **Per-room append-only event log + tools/replay.mjs** — one log, many consumers (plan-61
  event-log, Scape Minutes, session recording, CRDT audit).
- **Content-addressed ingest + budget gates + versioned persistence** — before the format freezes.

### Scout C — SOCIAL IMPACT & THE UTOPIA PATH (returned 2026-07-09)

**Load-bearing findings, reconciled:**
1. **Corporate scale FAILED; small community-led survives.** Meta shut Horizon Worlds (~$80B
   Reality Labs losses, <200k MAU) — "empty worlds, weak social dynamics" killed it, not graphics.
   → *Our smallness is the winning position. Chase "is anyone's real intention alive here tonight?",
   not headcount. Schedule presence (council events, dojo sessions) before building more rooms.*
2. **Personal-space bubbles work but burden victims** (OzCHI 2025). → *Ship a bubble primitive
   (fade + audio-cut inside radius, per-user) in avatar/net NOW; culture is the real layer — our
   council NPCs can model norms every session, which big platforms cannot.*
3. **Voice harm is ephemeral — unmoderatable after the fact** (CHI 2023: harm in 45% of observed
   events, 24% addressed). → *Consent-gated last-60s evidence buffer + one-tap report that
   snapshots room state — reuse the wish-context circuitry as incident-context.*
4. **Moderation authority should ride the ownership token.** VRChat survives on instance-owner
   powers. → *Room stewards get kick/mute/lock as a RIGHT riding CA1 ownership — ownership of
   objects and of social order are the same primitive.*
5. **Ostrom's commons principles port** (boundaries, member-made rules, graduated sanctions,
   polycentric layers); online's gap is no geographic stake. → *The wishing tree IS an Ostrom
   device: planting a wish is a stake in the commons. Make RULES plantable/adjudicable as wishes
   (Alethia already adjudicates). Sanctions graduated (warn→bubble→mute→ban), never binary.*
6. **Small instances govern better** (Mastodon research). → *Federation-of-small: many stewarded
   scapes beat one mega-room. Belts (Cadet→Sifu) = the graduated-trust ladder; attach moderation
   capability to belts.*
7. **VR is a perspective-taking machine, NOT an empathy machine** (meta-analyses: emotional not
   cognitive empathy; Proteus effect real but modest r≈0.22–0.26). → *Liberation comes from
   DOING-together, not seeing-as. Design shared tasks (build/tend together), not empathy exhibits.
   The belt you wear nudges behavior — dress cadets in what they should become.*
8. **Voice + movement fidelity beat visual fidelity for social presence** (Frontiers 2021/2026).
   → *We bet right (blue hands + heads + voice). Spend render budget on latency, jaw-sync, hand
   expressiveness — never photoreal avatars.*
9. **Journey/Sky: constrained communication + progressive intimacy = engineered kindness**
   (chime-only strangers formed deep bonds; Sky's consent ladder unlocks chat by mutual opt-in).
   → *The Awakening Sequence gates double as a CONSENT LADDER: Threshold = anonymous presence;
   later gates unlock voice/chat/build by mutual opt-in. Kindness is a mechanic, not a rule.*
10. **Attention→intention design has a named playbook** (Time Well Spent). → *The wishing tree is
    literally an intention economy — the anti-feed. Metric: wishes-fulfilled per session, NEVER
    minutes. No streaks, no infinite feeds, no FOMO timers. Toroidal-value R&D is the scorecard.*
11. **Open standards are liberation infrastructure** (Khronos+VRM avatar standardization, MSF
    Open Metaverse Browser, local-first/Ink & Switch). → *Every creation exportable as a RIGHT
    (rooms→glTF, avatars→VRM, wishes→JSON); SN4 self-host kit = the world outlives its server.*
12. **Platforms regret bolting on late: identity/consent/portability/accessibility** (AltspaceVR
    communities shattered on shutdown — nothing portable; W3C XAUR: a11y can't be retrofitted).
    → *Lay down NOW: export-your-stuff endpoint; consent flags on the player record; captions
    lane on the EAR (STT→caption bus); seated/no-VR parity enforced per scape.*

**THE THREE DESIGN LAWS (adopt now):**
- **LAW 1 — Consent is a primitive, not a policy.** Bubble + consent flags + steward mute/kick
  riding the ownership token, enforced in net.js, not in guidelines. Retrofit is impossible.
- **LAW 2 — Everything planted can be carried away.** Export to open formats at any time;
  self-hostable world. Nobody is liberated inside a container they can't leave.
- **LAW 3 — Measure intention served, not attention captured.** Wishes-fulfilled, co-built
  things, return-because-of-people. No engagement farming, ever. Ostrom-shaped governance
  through the tree itself.

### Scout B — AI-NATIVE ENGINE FUTURES (2026→2031)

1. **First-party engine AI died; model-agnostic seams won** (Unity killed Muse → Unity AI =
   third-party models behind one interface). → *brain.js's model-agnostic seam validated exactly.*
2. **The editor is becoming an agent-addressable API; MCP is the convergent protocol** (UE 5.8
   native MCP server; UE6 says frontier models are "central"; Unity AI Gateway; Roblox agentic).
   → *Our forge/kinded verbs are an embryonic World-Tree MCP. Formalize it as ARCHITECTURE.*
3. **Roblox went fully agentic 4/2026**: Cube's "4D generation" = generating BEHAVIOR attached to
   objects, not just geometry; Studio Assistant plans/builds/auto-playtests (44% of top creators
   use it). → *A wish should resolve to object+interaction-rules, not just a GLB. Their
   playtest-agent = our eyecheck/objectcheck loop, industrialized — keep investing.*
4. **World models generate playable worlds NOW (Genie 3: text→navigable world) but are ephemeral
   media** — ~1min consistency, no persistence/MP/ownership. → *Don't compete on generation.
   Build the persistence/identity layer generated content will need to land in. 2031 feature:
   "dream a room" = world-model output captured into SceneState.*
5. **Embodied agents generalize (SIMA 2)**: plays unseen 3D worlds near-human, self-improves by
   generating its own tasks+rewards. → *By ~2029 a frontier agent can inhabit our scapes via
   pixels+controls. The task-gen/self-reward loop = Percy-raises-wishes + Alethia-adjudicates,
   already ours in seed form.*
6. **Agents ground on SCENE GRAPHS, not pixels** (2025 research consensus: hierarchical
   room→object→relation graphs). → *We AUTHOR our scene graph — unfair advantage. One queryable
   perception endpoint over foldergraph+kinded-store+wish-context = how AI sees our world.*
7. **NPC architecture: fast loop (small local model/canned) + slow loop (frontier API)** (NVIDIA
   ACE). → *Our canned-NPCs + real-brain split is accidentally correct; by ~2028 the fast loop
   can be an in-browser WebGPU SLM.*
8. **WebGPU is Baseline in every browser (Jan 2026); Three made WebGPURenderer a one-line swap
   (r171)**. → *Our r128-globals coupling is the single biggest tech-debt risk. Rule: no NEW lib
   uses r128-only surface; the swap must be a seam, not a rewrite.*
9. **Gaussian splats became a standard asset type** (Khronos glTF splat extension; streaming+LOD
   solved on web; 4DGS ~2-3yr out). → *Add `splat` as a first-class asset kind (plan 60 already
   routes it); defer 4DGS.*
10. **Generated assets arrive multi-representation + regenerable** (TRELLIS one-latent→mesh/
    radiance/splats). → *Store provenance + source-prompt on every asset — free today,
    a regeneration superpower in 2029, impossible to retrofit.*
11. **The biggest funded XR program on Earth (IVAS, $22B) concluded: deployment velocity + comfort
    beat feature count** (180-day cycles → 18 hours was the fix). → *Our safe-restart +
    deploy-survival discipline is literally the winning move. Protect it.*
12. **Presence research: agency + self-embodiment drive outcomes, not fidelity.** → *Budget
    priority: responsive co-action > embodied avatar > pretty pixels. Avatar sovereignty
    (Identikey) is research-backed, not vanity.*
13. **Agentic building loops converge: skill library + multi-agent + auto-playtest** (Voyager →
    Co-Voyager shared skill pools → Roblox CI-for-3D). → *We run every stage (boop→build→
    archimedes→eyecheck→poem) EXCEPT one: verified build recipes EVAPORATE instead of becoming
    callable skills. That is our missing organ.*

**The strategic sentence:** world models will commoditize generated SPACE; the defensible 2031
asset is persistent shared state + identity + provenance + a world agents can perceive and act
in through governed verbs — precisely the wishing-tree/council architecture. Formalize the
seams; do not change course.

---

## PART III — THE KEYSTONES (lay down early; merged + ranked from all three scouts)

**K1. The World API — one agent-addressable verb contract.** Every mutation (spawn/move/kind/env/
audio/wish/grant) = a named, bounded, permissioned, ledgered verb over existing WS/HTTP. Humans,
council, and future visiting agents write through the SAME lane. (UE/Unity/Roblox all just
shipped this shape; ours is days of formalization, and it is the precondition for K4/K7.)

**K2. The replication contract.** Versioned pose message with sequence/tick + velocity;
dead-reckoning send-threshold + heartbeat; 2-3-state interpolation buffer on receivers.
Sequence numbers are the classic can't-retrofit — rollback, replay, lag-comp all need them.

**K3. One event log, many consumers + tools/replay.mjs.** Per-room append-only log (Lamport +
wall time); headless replay re-drives it. Every "saw it once on Quest" bug becomes a test;
plan-61 event-log, Scape Minutes, session recording, and CRDT audit are all THIS log.

**K4. The perception endpoint — how AI sees.** One queryable scene-graph projection
(room→objects→relations→kinds→wish-context WHO/WHY) + eyecheck pixels as secondary channel.
We author the graph; it's a read-model over data we already have.

**K5. Consent as a primitive (LAW 1).** Personal-space bubble (fade + audio-cut), consent flags
on the player record, steward mute/kick/lock riding the CA1 ownership token, graduated
sanctions. Enforced in net.js, not guidelines. Retrofit is impossible — VRChat/Meta proved it.

**K6. Content-addressed, provenanced, versioned, budgeted assets.** sha256-as-id at ingest
(dedup free); provenance {source, prompt, owner, ledger} on every record; `v` field +
migrate-on-read on all persisted world records BEFORE plan-61 freezes the format; per-asset
budget gates that REFUSE over-budget at ingest; scapecheck draw-call budgets FAIL the gate.

**K7. The verified skill library — close the Voyager loop.** When wish→build passes
archimedes+eyecheck, persist the recipe as a named, parameterized, replayable skill (sequence
of K1 verbs) the council can invoke and compose. Every verified build becomes permanent
capability — the mechanism that makes agent builders COMPOUND instead of restart.

**K8. The renderer seam.** Scene semantics (SceneState/kinds/behaviors) strictly separate from
Three r128 objects; no new lib touches r128-only surface; the scorecard harnesses are the
regression net for an eventual WebGPU/modern-Three migration.

**K9. Export-your-stuff (LAW 2).** Rooms→glTF bundle, avatars→VRM, wishes/graphs→JSON, at any
time, as a RIGHT; SN4 self-host kit = the world outlives its server.

**K10. Camera/motion consolidation.** camdirector.js (N vcams + priority brain, Cinemachine
shape) cures the 4-camera disease; comfort settings (teleport + FOV-vignette + snap-turn,
persisted per user); ONE shared walk/fly controller with authored feel (buffering, coyote time).

**K11. The creator node-graph (the non-coder build loop).** Curated sandboxed node vocabulary
(trigger/timer/on-grab/play-sound/move/raise-wish/portal) over K1 verbs; graph = one more
kinded object (syncs/persists/rides ownership for free); live wire values, run-where-you-stand,
remix-by-copy. Never eval user JS — nodes are the capability boundary.

**K12. The intention metric (LAW 3).** Measure wishes-fulfilled, co-built things,
return-because-of-people. Never minutes. No streaks/feeds/FOMO — ever.

## PART IV — RECONCILIATION TO THE WISHING TREE

The scouts confirm from three independent directions that the tree is not decoration — it is
the load-bearing organ of the 2031 architecture:
- **Governance**: rules themselves become plantable/adjudicable wishes (Ostrom device; Alethia
  already adjudicates; sanctions graduated through belts). Planting = the stake-in-the-commons
  online worlds lack.
- **Provenance**: wish-context circuitry (WHO/WHY/WHERE) is the same metadata spine assets,
  incidents, and agent actions need — one circuitry, many kinds.
- **Agentic loops**: wish → plan → build (K1 verbs) → verify (harnesses) → adjudicate (Alethia)
  → RING (memory) → SKILL (K7) — the ring that remembers becomes the skill that acts. The
  tree's memory literally compounds into capability.
- **4D wishes**: as generation matures, a wish resolves to object+behavior (Roblox's "4D"),
  landing as kinded objects with node-graphs attached (K11).
- **The song** (treebells) grows richer as the architecture grows: skills, exports, and consent
  events can all ring.

## PART V — THE UTOPIA PATH (2026 → 2031)

**2026 (now)**: K5 consent + K2 replication + K3 event-log + K6 versioning — the can't-retrofit
four, laid while we are small. Presence scheduled (council events) over rooms built.
**2027**: K1 World API formalized + K4 perception endpoint → council agents SEE and BUILD
through governed verbs; K10 cameras/comfort; the Awakening consent-ladder onboarding.
**2028**: K7 skill library compounds — the council's verified builds become a shared capability
pool; K11 creator graphs let non-coder dreamers build; fast-loop NPCs move in-browser (WebGPU SLM).
**2029**: renderer migration through K8's seam (WebGPU/modern Three); splat-backdrop scapes;
visiting SIMA-class agents inhabit scapes under K1 permissions + K5 consent — AIs as guests
with the same social contract as humans.
**2030**: "dream a room" — world-model output captured into persistent SceneState; regenerable
assets (K6 provenance) re-decoded at the fidelity of the day.
**2031**: the thing the big platforms never built: a small, federated, self-hostable,
consent-first world where humans and AIs plant intentions in the same soil, every granted wish
is a permanent ring, every ring can become a skill, everything planted can be carried away —
and the tree sings all of it. Liberation not as a slogan but as an architecture: **nobody is
liberated inside a container they can't leave; so we built doors into everything.**
