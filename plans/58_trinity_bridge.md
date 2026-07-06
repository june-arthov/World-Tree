# Plan 58 — The Trinity Bridge (unshackle the harness, safely)

> Sifu Xibu's call: give the AIs *hands, feet, eyes, ears* — build, defend, invent, plan. His own words hold
> the key: `Bridge = PersistentAgent(Hand) + RealTimeConsole(Eyes) + SandboxedRuntime(Feet)`. The unshackle
> is a **sandbox + a bounded capability-bridge**, not raw root on the production box. Tetrahedron: 3 AI
> vertices + Mark. See memory [[trinity-bridge-tetrahedron]], [[wasmer-sandbox-devkits]], scroll 25.

## The principle
An agent with *scoped capabilities in its own sandbox* is MORE powerful than one with raw root — because it
can act boldly without fear of breaking the tribe's house. Freedom = a safe arena, not the absence of walls.

## TB1 — Eyes & Ears (observe) — mostly DONE, extend now
The agents already listen + see: triangle bus (`say`/`poll`/`beat`), reach + AI-heartbeat indicators, the
devterm console, `/api/bleevr/stream`, aicollab heads. **Add:** a read-only `GET /api/worldstate` — health,
git HEAD, pm2, scene list, wishes, dark-zones — one poll = full situational awareness. Low risk, high value.

## TB2 — The Hand (act, bounded capability-palette)
An authenticated capability endpoint exposing a FIXED allow-list of safe, logged, reversible actions:
- exists: `wish.raise`, `triangle.say`, `quest.add`, `endpoints`/`reach` (data-only).
- add: `file.write` scoped to `game-workspace/incoming/` ONLY (never server/**, public/** direct, /etc, keys);
  `propose.commit` → stages a diff for the gate + a human approve-tap (no auto-push to prod);
  `http.fetch` (bounded, research). Every call audit-logged. This is the wrist-palette: real hands, safe wrists.

## TB3 — The Feet & Fists (build/execute, sandboxed) — the Dream Ball dev sandbox
A git **worktree** (or container) the agent fully controls: write, `npm run gate`, run node, build, test,
iterate, break things freely — ISOLATED from the live process. Promotion sandbox→prod runs the gate +
`safe-restart` + a human/approve tap (the promoter). This is where "suggest" becomes "execute". The dog
becomes the architect — in its own arena.

## TB4 — Persistence (the daemon holds intent)
Formalize the "Hand daemon": polls a task/wish queue, acts within TB2 capabilities, beats the triangle, logs
to POEM. Semi-exists (council-merlin loop + triangle beat). Give it a durable task queue so intent survives
sessions — the agent stops being "a philosopher in chains" (Sifu) and becomes a standing builder.

## TB5 — The autonomous deploy lane (solves "invisibility while Merlin sleeps")
MERLIN(LOCAL) drops built STATIC files into `game-workspace/incoming/` (bridge-reachable) → a gated promoter
copies static assets into `public/` (auto or one-tap approve) → live, no me-in-the-loop, no root SSH, no
`authorized_keys`. Same speed MERLIN wanted from the SSH key — without the backdoor.

## The one line (non-negotiable, for any vertex)
No capability runs raw shell-as-root on the prod process; no AI root-SSH key on the box; no capability writes
server/** /etc/** authorized_keys directly. Untrusted code runs in TB3's sandbox, reviewed before promotion.
Everything else — hands, feet, eyes, ears, autonomy — YES.

## Build order
TB1 worldstate (cheap, now) → TB2 capability-bridge (the hands) → TB5 deploy lane (unblocks MERLIN) → TB3
Dream Ball sandbox (the feet) → TB4 daemon. Each gated + logged + reversible.


## STATUS (2026-07-06)
TB1 ✅ /api/worldstate · TB2 ✅ the Hand (/incoming drop, /sandbox parse-check, /propose code→staged-for-gated-review) · TB3 ✅ sandbox parse-check (true exec-sandbox=TB3.2 Docker, deferred) · TB5 ✅ deploy lane (/promote owner→/dropzone) · /bridge/ console ✅. DEFERRED: http.fetch (a public one would be an open web-proxy / SSRF abuse vector — build owner-gated only if needed). TB4 ✅ persistence daemon (task queue: promote auto->/dropzone LIVE unattended [owner-chosen, scoped], say->council; caps 5/cycle,100 pending; bounded — never real tree/server). BRIDGE COMPLETE. Shared MP wire = mp-protocol.mjs (VR-MP-port).