# Sprint 001 — Agent Intelligence Runtime (MVP spine) — Architecture Decisions

Sprint goal: stand up the resolve+execute agent runtime backbone and prove it end-to-end (Merlin migrated behavior-preserving + one config-only agent) **before** touching the 5-module NPC bot sprawl. Source PRD: `docs/prd-agent-intelligence-orchestration.md`. Ceremony: standard. Tracking: beads (`dashboard_v3-*`).

Scope IN: config schema + loader, runtime service + single inference entry point, prompt composition, reliability/fallback, Merlin migration, minimal observability + cost ceiling, one config-only pilot agent.
Scope OUT (next sprint): retrofitting percy/drxr/sovrian NPCs, hot-swap, per-environment overlays, concurrency caps, `.ball` ingestion, user-spawned agents.

---

## D1 — [CRITICAL] Generalize Merlin without breaking the one working AI feature
**Decision:** Extract a new `server/services/agent-runtime.js` exposing `resolve(agentId)` and `execute(agentId, input, ctx)`. Reimplement Merlin's `/api/merlin/ask` as a thin shim that calls `execute("merlin", …)`. Migration is **flag-gated and dual-run**: a `AGENT_RUNTIME_MERLIN` flag routes Merlin through the new runtime; with the flag off, the legacy path is untouched. Before flipping the default, dual-run a sample of prompts through both paths and compare outputs. `MERLIN_IDENTITY`, model (`claude-sonnet-4-6`), and `max_tokens` move verbatim into Merlin's config (D2), so behavior is preserved by construction.
**Why:** Merlin is the only real-AI agent in production; a big-bang refactor risks the one thing that works. A shim + flag + compare makes cutover reversible and verifiable (Archimedes-friendly).
**Risk/mitigation:** Hidden pre/post-processing in `/api/merlin/ask` not captured by prompt → catalog the full request/response path first; the compare step catches divergence.

## D2 — [HIGH] Config persistence & schema home
**Decision:** Agent configs are JSON files at `game-workspace/agents/<id>.json`, mirroring the box's existing file-based `game-workspace/rooms/<slug>/` convention. The runtime loads them with an in-memory cache + mtime-based reload (lays the groundwork for future hot-swap, FR15). Schema mirrors the DreamBall `.ball` slots so it is forward-compatible by construction:
```
{ id, name, model, look:{…}, personality:{ system, feel, act }, envPrompt, prefs:{…}, memory:{…}, fallback:{ strategy, lines:[…] } }
```
**Why:** File-based fits existing patterns, is git-trackable, needs no DB, and slot-aligns with `.ball` (look/feel/act/memory) — making "config-only agent" (FR7) and DreamBall forward-compat (FR13) cheap. Defers the DB question.
**Open:** exact field-by-field map from `.ball` slots needs sign-off from the `web/` (DreamBall) owner, since that stack is walled off.

## D3 — [HIGH] Prompt-composition contract
**Decision:** The final prompt is composed in a fixed, boundary-preserving order:
`system(personality.system + personality.feel/act)` → `envPrompt` (room/environment overlay) → `runtime context` (per-agent conversation history, oldest-first truncated to a token cap) → `user input` (kept in the user turn, never merged into the system layer). A max-context token budget is enforced with oldest-first truncation.
**Why:** Deterministic ordering keeps the personality authoritative; segregating untrusted user/agent text from the system layer is the baseline prompt-injection defense (NFR4); the token cap prevents context-window blowouts.

## D4 — [HIGH] Reliability & cost floor (never crash the WS handler)
**Decision:** Every inference call is wrapped: attempt AI → on error/timeout/rate-limit/cost-ceiling, return the agent's per-agent fallback (generalizing today's `merlinFallback`). The runtime never throws into the WebSocket handler (this is the exact crash class fixed earlier this project). Minimal cost guard: per-call `max_tokens` + a daily token/call counter that trips agents to fallback past a configurable ceiling. Every call logs `{ agentId, tokens, latencyMs, fallback }`.
**Why:** Production stability is paramount (recall the per-message WS crashes); going from 1 paid agent toward many makes an unbounded-cost path unacceptable. Full cost-control + rate-limit system is deferred, but the floor (ceiling→fallback, structured logging) ships now.

---

### Story map (→ beads)
- **S1** Agent config schema + loader (D2) — foundation, no deps.
- **S2** Resolve+execute runtime + single inference entry point + composition (D1, D3) — needs S1.
- **S3** Reliability/fallback, never crash WS (D4) — needs S2.
- **S4** Migrate Merlin (flag-gated, dual-run compare) (D1) — needs S2, S3.
- **S5** Minimal observability + cost ceiling (D4) — needs S2.
- **S6** Config-only pilot agent — the in-world proof (FR7) — needs S1, S4.
