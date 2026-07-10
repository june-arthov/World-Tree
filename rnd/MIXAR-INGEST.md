# Mixar-AI/mixar-app — ingest & reconciliation (2026-07-10)

Source: https://github.com/Mixar-AI/mixar-app · deep-read of README, CLAUDE.md, .env, bootstrap/ + modules/.

## TL;DR
Mixar is a **full fork of Blender 5.0** with an AI overlay compiled in — *it is Blender*, not a
companion app. **License GPL-3.0-or-later (copyleft) + a Blender fork ⇒ we take CONCEPTS & WIRE
PROTOCOLS ONLY, zero source copied.** It has **no browser 3D engine, no physics, no runtime
scripting, no multiplayer** — so for "forge → game engine" it contributes *architecture*, not an
engine. Its real gift is the **AI-authoring + Blender-bridge backbone**, which maps cleanly onto
our BLEEVR relay + forge.

## What it actually is
- Desktop app = compiled Blender-fork (Python 91% + C/C++). "Mixie" = in-editor agent that drives
  the whole app. AI 3D-gen (text/image→3D via Hunyuan-class, retopo, UV, scene-gen from moodboard),
  Photoshop-style layered texture painting (UDIM), per-task workbenches ("rooms").
- Brain is **server-side**: a LangGraph orchestrator running Claude Sonnet (Gemini fallback) with
  200+ tools across 18 domains. The repo is the *client*; the agent lives in the cloud.
- Web frontend = account/SSO only. No editor, no 3D in the browser.

## How it talks to Blender (the reverse of our BLEEVR)
Because Mixar *is* Blender, the agent runs *inside* the process. Transport to the cloud brain =
**JSON-RPC 2.0 over a persistent WebSocket**, connect **deferred until after auth**, managed by a
singleton reconnecting daemon (`agent_connection.py`). Tools are **Blender-Python scripts pushed
down the socket and executed client-side** — inputs via a `__PARAMS__` marker, results via a
`__RESULT__` JSON marker. Heavy ops (e.g. `create_model`) run in a **sandboxed headless child
Blender** (`sandbox_supervisor.py`: env-var params, idle-TTL, graceful-term→5s→SIGKILL, warm reuse,
process-group isolation). All generation funnels through **one async job queue** → GLB → auto-import.
Non-blocking discipline: depsgraph handlers *flag*, timers *do the work* (never block the UI thread).

## Two goals, reconciled to our stack

### Goal 1 — the Blender bridge (BLEEVR)
Our model (bridge *to* Blender via a relay + addon + `bleevr` CLI + Docker Blender) is the right one
for a web client — Mixar's in-process model doesn't port. But Mixar validates & upgrades the *wire*:
- **JSON-RPC 2.0 framing** for the `bleevr` CLI / relay (ids, typed error objects, batch) instead of
  ad-hoc JSON.
- **Connect-after-auth** + a singleton reconnecting daemon on the relay side.
- **One generic `run_script(params)` verb** (pushed Blender-Python, `__PARAMS__`/`__RESULT__`) so the
  desktop addon stays tiny and capability grows server-side — vs hand-writing an endpoint per op.
- **Headless-sandbox supervisor** as the robustness model for our Docker Blender 5.1.2 convert path.
> Note: the relay (`/root/blenderz`) + the desktop addon are NOT our lane — these are proposals for
> Duke/Merlin/Fable. Our lane is the VPS-side job queue + the forge client that consume the bridge.

### Goal 2 — forge as a game engine
Mixar has **no engine to steal** (no WebGL/physics/scripting/multiplayer — it's an authoring tool).
So the game-engine runtime stays **ours**: Three.js editor (FE1 shipped) + our WS multiplayer +
physics/scripting to come. Mixar contributes the **authoring-pipeline architecture** around it:
- **One unified async job queue** — every async op (Blender convert, AI-gen, thumbnail, optimize)
  becomes a typed Job → GLB → auto-import into the forge scene. Pairs 1:1 with our glTF runtime.
- **Backend-driven capability catalog** — a JSON manifest of tools/params/costs served from the VPS;
  the forge renders its controls from it. New capability = a catalog entry, **zero client edits**.
  This is the direct cure for our stated disease (33+ modules each mounting their own panel).
- **BYOK provider abstraction** — slots into our existing `/api/brain` seam (sovereign-model note).
- **Embedding asset search** — the concrete shape for "World-Tree Recall" over our GLB/scape corpus.

## Ranked steal list (concepts/protocols only — GPL, no code)
1. **Unified async job queue** (typed Job → GLB → import) — the spine both goals hang off. ★ build first.
2. **Backend-driven capability catalog → dynamic UI** — kills UI sprawl; ships features w/o client edits.
3. **Generic `run_script` tool model** (`__PARAMS__`/`__RESULT__`) — tiny addon, server-grown capability.
4. **Headless-sandbox supervisor** — isolation/TTL/reaping for the Docker convert + any heavy job.
5. **JSON-RPC 2.0 over WS + connect-after-auth** — standardize the BLEEVR wire.
6. **Non-blocking: handlers flag, timers work** — same as our "don't spam the main loop" rule.
7. **BYOK provider selector** — into `/api/brain`.
8. **Embedding asset search (user-trainable)** — World-Tree Recall over assets.

## Phased plan (MX)
- **MX1 — forge job queue** (`server/services/forge-jobs.js`, our lane): `POST /api/forge/jobs`
  {type,params} → jobId; `GET /api/forge/jobs/:id` → {status,progress,result,error}; typed-handler
  registry, concurrency cap, TTL ring. First real handler: **convert** via our Docker Blender
  (bleevr-bridge) → GLB → optional auto-register as a forge scene. ★ START HERE.
- **MX2 — capability catalog** (`GET /api/forge/catalog`): tools/params/availability (convert only if
  Docker healthy). Forge Add-menu + tools strip render from it. Anti-sprawl.
- **MX3 — JSON-RPC 2.0 framing** for the `bleevr` CLI/relay (proposal to Duke/Merlin; VPS proxy first).
- **MX4 — generic run_script verb** (proposal; VPS validates/queues, desktop executes).
- **MX5 — AI 3D-gen job type** (text/image→GLB) behind the queue, BYOK via `/api/brain`.
- **MX6 — embedding asset search** over `/var/www/scenes` + scape GLBs (World-Tree Recall shape).

## Hard constraints
- **No code copied** (GPL-3.0 + Blender fork). Concepts/protocols/architecture only — all copyright-free.
- **Not our lane:** `/root/blenderz` relay, the desktop Blender addon, `server/services/forge-ingest.js`
  (Merlin), `web/`. We build the VPS job queue + catalog + forge client that ride on top.
- No heavy runtime adoption (their stack is Blender+Python+C/C++; ours is Node + Three.js).
