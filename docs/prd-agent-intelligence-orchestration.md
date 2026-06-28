---
title: Agent Intelligence Orchestration Layer
created: 2026-06-27
status: validated
scope_tier: mvp
---
# PRD: Agent Intelligence Orchestration Layer

## Problem Statement
Agent "intelligence" in World-Tree OS is fragmented and mostly fake. Today the in-world NPCs (percy, drxr, the sovrians, the swarm) draw their "personality" from hardcoded theatrical response arrays in `public/js/bot-*.js`; the only agent that actually thinks is Merlin, wired as a one-off endpoint (`/api/merlin/ask`) with its identity, model, and token budget baked into `server/services/merlin.js`. There is no single place where an agent declares what it is — its AI model, its appearance/rendering, its core personality, and the environment-specific prompt layered on top. This makes every new "smart" agent a code change, blocks the DreamBall / Star Tamagotchi vision (where a `.ball` capsule *is* the agent definition), and leaves the existing NPCs as puppets. We need one runtime that **resolves** an agent's configuration and **executes** its inference, that the current bots and Merlin retrofit onto now, and that DreamBall plugs into later.

## User Personas

- **Juna — solo world-owner / beginner coder (primary, interim).** Goal: create and tune agents without wrangling the 160-module client sprawl. Pain: today, giving an NPC a real brain means editing multiple JS modules. Technical level: beginner; needs a config-first, zero-code path.
- **Duke — collaborator / runtime builder.** Goal: stand up the orchestration runtime safely on the live box. Pain: production VPS, 3 concurrent editors, perf-sensitive render loop, `web/` walled off. Technical level: advanced; needs feature-flagged, behavior-preserving migration.
- **DreamBall creator (primary, target state).** Goal: assemble an agent as a `.ball` capsule — core personality + prompts + model choice + look — and have it come alive in-world. Pain: needs the interim schema to be the real contract, not a throwaway. Technical level: creator/author, not necessarily a coder.
- **The agent itself — Star / Tamagotchi (future).** Goal: evolve its own preferences and appearance over time (growth). Technical level: n/a — acts through the runtime under guardrails.
- **In-world visitor / end user.** Goal: talk to agents that feel alive and (future) spawn/customize their own. Pain: canned NPCs break immersion; real ones must answer fast enough to feel present. Their experience sets the latency and quality bar.

## User Journeys

1. **Dev defines a new agent by config alone (interim).** Juna writes a new agent definition (model, core personality, appearance, environment prompt, fallback) in the agent registry — no JS module changes. On reload, the agent appears in the 3D room and holds a real, multi-turn conversation. Outcome: a brand-new thinking agent shipped with zero code.
2. **Visitor talks to a retrofitted NPC.** A player approaches Percy. Percy's response is no longer a random line from a hardcoded array — the runtime composes Percy's personality + the room's environment prompt + recent conversation, calls the model, and returns Percy's reply through the existing chat/WS path. If the model errors or the cost ceiling is hit, Percy gracefully falls back to a canned line rather than going silent. Outcome: the same NPC, now genuinely conversational, with no regression to movement/animation.
3. **Creator mints Star as a DreamBall (vision).** A creator authors a `.ball` for Star with `look/feel/act/memory` slots and a model choice. The runtime ingests the `.ball` through the same schema the dev configs use; Star lives in-world and its preferences evolve across sessions. Outcome: DreamBall is the source of agent intelligence, on the rails the interim layer already laid.

## Success Metrics

- **M1 — Config-only agent:** A net-new real-AI agent is created entirely through the schema (model, personality, look, environment prompt) with **0 lines of code changed**, and is observed conversing in-world. Target: demonstrated once before GA of the runtime.
- **M2 — NPC migration:** **100%** of NPCs designated "conversational" are driven by the unified runtime; **0** hardcoded theatrical response arrays remain in the conversational path (canned lines survive only as explicit fallbacks).
- **M3 — Hot-swap (Growth):** A change to an agent's model, prompt, or look takes effect within **1 subsequent interaction** with **0** server redeploys or client reloads.
- **M4 — DreamBall forward-compat:** A sample `.ball` parses into a valid agent config via the shared schema with **0** schema-shape changes required. Target: proven with one real `.ball`.
- **M5 — Production guardrail (NFR-tied):** Across a representative day, agent AI cost stays under the configured ceiling, p95 interaction latency stays under the latency budget, and there are **0** agent-induced WebSocket-handler crashes.

## Functional Requirements

FR1. [MVP] The system shall provide a unified agent runtime that, given an agent identity, performs the full resolve-and-execute lifecycle: load the agent's config, compose the final prompt, select the model, make the inference call, and return the agent's response to the environment.
FR2. [MVP] The system shall define an agent-intelligence configuration schema containing at minimum: AI model identifier, core personality/character prompt, appearance descriptor (mesh/GLB reference + visual properties), an environment-prompt-injection slot, an agent-preferences object, and a fallback strategy.
FR3. [MVP] The system shall compose the final inference prompt in a defined, boundary-preserving order — core personality first, then environment-specific injection, then runtime context (conversation history, spatial/room context) — such that each layer can be authored independently.
FR4. [MVP] The system shall route every agent inference request through a single server-side entry point parameterized by agent identity, replacing the Merlin-specific endpoint as the sole inference path.
FR5. [MVP] The system shall migrate the existing Merlin agent off its hardcoded `MERLIN_IDENTITY`/`/api/merlin/ask` implementation onto the runtime, configured via the new schema, with behavior indistinguishable from today's (verified by parallel-run comparison before cutover).
FR6. [MVP] The system shall migrate each NPC designated "conversational" (from `bot-swarm.js`, `sovrian-npcs.js`, `npc-bots.js`, `cross-world-bots.js`) onto the runtime, replacing its hardcoded response arrays with runtime-driven inference, while leaving its movement/animation lifecycle intact.
FR7. [MVP] The system shall allow a developer to define a brand-new real-AI agent entirely through the configuration schema with zero code changes, and that agent shall appear and behave in-world.
FR8. [MVP] The system shall store agent configs in a defined, persisted location readable by the runtime, and shall isolate configs so that editing one agent's config has no effect on any other agent's behavior.
FR9. [MVP] The system shall carry agent-level preferences (e.g., interaction radius, response verbosity, rendering style) in the config schema, readable by both the server runtime and the client rendering layer.
FR10. [MVP] The system shall support a per-agent fallback (generalizing Merlin's non-AI fallback) that produces a response when inference fails, times out, is rate-limited, or is disabled by a cost ceiling — without crashing the WebSocket handler.
FR11. [MVP] The system shall maintain per-agent, per-conversation context (per user or per session) so agents conduct multi-turn exchanges rather than treating each message as stateless, within a defined token budget.
FR12. [MVP] The system shall reside entirely within the legacy `server/**` and `public/**` stack and shall not require any change to the walled-off `web/` SvelteKit/Elysia stack.
FR13. [MVP] The system shall define the config schema to be forward-compatible with DreamBall `.ball` slots (`look`/`feel`/`act`/`memory` + model/prompt), so a future `.ball` populates an agent config through the same contract.
FR14. [MVP] The system shall let an operator mark each NPC as `conversational` (runtime-driven) or `mechanical` (left as-is), so purely functional NPCs are not forced through AI inference.
FR15. [Growth] The system shall support hot-swapping an agent's model, prompt, appearance, or preferences at runtime, taking effect on the agent's next interaction without a server redeploy or client reload.
FR16. [Growth] The system shall support per-environment prompt overlays via an environment-agnostic mechanism (only 3D environments exist today, but the overlay shall not be 3D-specific).
FR17. [Growth] The system shall support agent self-evolving preferences, wherein an agent modifies its own preference values at runtime and those changes persist across sessions, subject to guardrails.
FR18. [Growth] The system shall enforce configurable concurrency limits and request queuing so that multiple simultaneous real-AI agents do not block the main render loop or cascade server timeouts.
FR19. [Growth] The system shall provide a developer-facing authoring/testing surface (config file convention, admin panel, or CLI) for hand-authoring and validating agent configs during the interim period.
FR20. [Vision] The system shall accept a DreamBall `.ball` as a config source, extracting personality, prompt segments, model choice, and appearance from the `.ball` and populating the agent config schema.
FR21. [Vision] The system shall allow in-world end users to spawn and customize agents (personality, appearance, model) through an in-world interface, subject to authorization and resource limits.
FR22. [Vision] The system shall support agent self-authorship, wherein an agent proposes changes to its own personality, appearance, or model, subject to approval policies and guardrails.

## Non-Functional Requirements

NFR1. [Performance] Agent inference shall run off the render path (async, server-side); agent code shall not introduce a main-thread block exceeding one frame (16 ms) on the client, preserving room frame rate under multiple active agents.
NFR2. [Cost] The runtime shall enforce a configurable global daily token/cost ceiling and per-agent + per-user rate limits; on breach it shall disable inference and route to fallback rather than incurring unbounded API spend.
NFR3. [Latency] The runtime shall meet a defined interaction latency budget (target p50 < 3 s, p95 < 8 s), present a "thinking" affordance while pending, and fall back on timeout.
NFR4. [Safety] Prompt composition shall keep untrusted input (user chat, agent-supplied text) segregated from the personality/system layer, with baseline prompt-injection mitigation and per-agent content guardrails.
NFR5. [Reliability] Any inference error, timeout, or rate-limit shall be caught and degrade to fallback; agent activity shall never crash or wedge the WS handler (consistent with the production stability standard).
NFR6. [Observability] Every inference shall be logged with agent id, token usage, cost, latency, and fallback flag, so the 3-person team can monitor spend and debug prompt composition.
NFR7. [Compatibility] The runtime shall run on the box's Node 20 legacy stack and pass the repo commit quality gate (compile + lint + tests) and the Archimedes standard.

## Scope Boundaries

### In Scope
- A unified resolve+execute agent runtime in `server/**`, with a single inference entry point.
- The agent-intelligence config schema (model, personality, appearance, env-prompt slot, preferences, fallback), aligned to DreamBall `.ball` slots.
- Persisted, isolated per-agent config storage and a dev authoring convention.
- Retrofitting Merlin and the conversational NPCs onto the runtime (behavior-preserving for Merlin; movement lifecycle preserved for NPCs).
- Per-agent/per-conversation context, fallback, cost/rate ceilings, latency budget, observability.
- Config-only creation of a net-new agent.

### Out of Scope (deferred / excluded)
- Any change to the `web/` stack or DreamBall's internal `.ball` authoring/minting (lives in walled-off `web/`).
- Building `.ball` authoring tooling (FR20 ingestion is Vision; authoring stays in DreamBall).
- Non-3D environments (the overlay mechanism is designed env-agnostic, but only 3D is instantiated).
- Hot-swap (FR15), self-evolving preferences (FR17), per-environment overlays (FR16), authoring UI (FR19) — Growth.
- In-world user-spawned agents (FR21) and agent self-authorship (FR22) — Vision.
- Multi-provider model support beyond the current Anthropic path unless trivially abstracted (see Open Questions).

## MVP / Growth / Vision Tiers

### MVP
- FR1 unified resolve+execute runtime · FR2 config schema · FR3 ordered prompt composition · FR4 single inference entry point · FR5 Merlin migration (behavior-preserving) · FR6 NPC retrofit · FR7 config-only new agent · FR8 persisted, isolated config storage · FR9 agent preferences (runtime+client) · FR10 fallback that never crashes WS · FR11 multi-turn conversation context · FR12 legacy-stack-only · FR13 `.ball`-slot-compatible schema · FR14 conversational-vs-mechanical NPC marking.

### Growth
- FR15 runtime hot-swap · FR16 per-environment overlays · FR17 self-evolving preferences · FR18 concurrency limits + queuing · FR19 dev authoring surface.

### Vision
- FR20 `.ball` as config source · FR21 in-world user-spawned agents · FR22 agent self-authorship.

## Constraints
- **Production VPS, 3 live editors, no staging.** Feature-flag the runtime; keep the old paths working until each migration is verified. High file-collision risk across `bot-*.js` + server.
- **`web/` is walled off.** The runtime lives in `server/**` + `public/**` only; it must produce a schema DreamBall (in `web/`) will consume, with no shared type system across the boundary.
- **Behavior-preserving Merlin migration.** Merlin is the only working AI feature; migrate via parallel run + response comparison before cutover.
- **Node 20 legacy stack; commit gate + Archimedes standard apply** to all changes.
- **Anthropic path exists today** (`@anthropic-ai/sdk`, model `claude-sonnet-4-6`, `ANTHROPIC_API_KEY` in `.env`); reuse it.
- **Performance-sensitive render loop** — AI work must stay off the client main thread.

## Assumptions & Risks
- **[Assumption] Every canned NPC should become real-AI.** Some NPCs are mechanical (greeters, event triggers) where inference adds cost/latency for no benefit. *Mitigation:* FR14 — classify each NPC; only `conversational` ones migrate.
- **[Assumption] Merlin's behavior = its system prompt + API call.** There may be pre/post-processing in `/api/merlin/ask` not captured by prompt alone. *Mitigation:* trace the full Merlin path and catalog every transformation before generalizing (FR5 parallel-compare).
- **[Assumption] NPC response logic is separable from movement/animation.** Migration assumes canned arrays can be swapped without restructuring the bot lifecycle. *Mitigation:* audit coupling in `bot-swarm.js`/`bot-autonomy.js`; keep movement untouched (FR6).
- **[Assumption] One schema serves both dev configs and `.ball` ingestion.** The `.ball` format lives in walled-off `web/`; schema drift is likely. *Mitigation:* anchor the schema to the published `.ball` slots (`look/feel/act/memory`) the vendor loader already exposes, and validate against a real `.ball` (M4).
- **[Risk · Technical] Generalizing Merlin breaks the one working AI feature.** *Mitigation:* dual-run + automated response comparison; cut over only on match.
- **[Risk · Technical] N concurrent real-AI agents.** WS round-trips (2–10 s each) risk timeout cascades, client callback storms, and Anthropic rate limits on an already-janky loop. *Mitigation:* FR18 queuing + concurrency caps; NFR1 off-thread.
- **[Risk · Technical] AI cost explosion.** Free canned lookups become paid tokens; dozens of NPCs × active users could reach hundreds of $/day. *Mitigation:* NFR2 hard ceilings + rate limits + per-agent budgets.
- **[Risk · Technical] Prompt composition / token budget.** Personality + environment + history may exceed context windows; wrong ordering can drown the personality. *Mitigation:* FR3 fixed order + defined truncation/summarization in the context layer.
- **[Risk · Process] Three concurrent editors, no staging.** A refactor spanning five bot modules + server is collision-prone. *Mitigation:* feature flag, small gated commits, behavior-preserving migration.

## Open Questions
- **Conversation state:** per-user or per-room? Retention window? Token budget per agent? (Drives FR11.)
- **Persistence location:** JSON under `game-workspace/agents/`, a registry module, or a DB? (Affects hot-swap FR15 and crash recovery.)
- **Authorization:** who may edit configs / spawn agents, and how do we prevent malicious personality prompts? (Gates FR21/FR22.)
- **Cost controls:** what daily ceiling and per-user limits are acceptable before NPCs go live? (Sets NFR2 numbers.)
- **Latency UX contract:** what response time feels "present" in a live room? (Sets NFR3 numbers.)
- **Multi-user concurrency on one NPC:** independent conversations per user, or shared room context?
- **Model providers:** Anthropic-only for the interim, or build the provider abstraction now?
- **`.ball` slot mapping:** exact field-by-field map from `look/feel/act/memory` to the interim schema — needs sign-off from the DreamBall (web/) owner since that stack is walled off.

## Existing System Context
- **Merlin (the runtime to generalize):** `server/services/merlin.js` — hardcoded `MERLIN_IDENTITY` system prompt, `getClient()`, `client.messages.create({ model: "claude-sonnet-4-6", max_tokens: 500, system: MERLIN_IDENTITY + project structure })`, plus a non-AI `merlinFallback`. Endpoints `/api/merlin/ask|vision|upgrade`. The runtime is "Merlin, but model/system-prompt/persona/fallback all come from resolved config."
- **Canned NPCs (what retrofit replaces):** `public/js/bot-swarm.js` (per-bot `profile` with hardcoded `player:[]`/`npcs:[]` response arrays + name/role/group/speed/home/patrolRadius/color), `bot-autonomy.js` (waypoint movement), `sovrian-npcs.js` + `sovrian-spawner.js`, `npc-bots.js`, `cross-world-bots.js`. Movement/animation is separate from response generation and must be preserved.
- **Existing registry anchor:** `public/js/dreamseed-registry.js` (`window.DreamseedRegistry`) already maps agents → DreamBall nodes (`{id:'percy', node:'dreamball/percy', role:'QA Bee'}`) — a natural hook for the orchestration registry.
- **DreamBall `.ball` (forward-compat target):** `ball/1`, `dreamball.wasm` 0.1.0. `parseBall()` → core `{type,name}` + nested slots `look/feel/act/memory` (CBOR-tagged); an avatar ball named "Merlin" already exists. Authoring (mint/sign/blake3) lives in walled-off `web/`. The legacy stack can already *read* `.ball`s client-side via `public/vendor/dreamball-loader.js` (`window.DreamBall.parseBall`), which de-risks FR20.
- **Platform constraints:** production VPS, Node 20, 3 live editors, perf-sensitive, `web/` walled off, commit quality gate + Archimedes commit standard in force.

---
*Validation note: authored to the PRD critic checklist (FR testability, non-overlap, single-tier tags, interview parity, measurable metrics, persona traceability). An independent `/refine prd` or critic pass is recommended before `/sprint-plan`, given the Open Questions (cost, persistence, authz, latency) are pre-implementation decisions, not PRD gaps.*
