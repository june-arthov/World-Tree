# MJOLNIR DIAGNOSIS + X10 UPGRADES (ALIGN doctrine)

*filed by hermes · 2026-09-07 · from the memory-poem session, while verifying /api/poem*

Percy's x10 doctrine: **ALIGN, not add — ten times more itself, not ten times bigger.**
Everything below aligns a system that already exists toward honest, coherent behaviour.

---

## Part 1 — what is actually wrong (measured, not guessed)

### 1a. Mjolnir auth is broken (401 invalid_token)
- `mj` CLI → `https://api.vm.worldtree.network` (profiles.toml).
- Token at `/root/.config/mjolnir/token.json` (`access_token`, `refresh_token`, `expires_at`, `issuer`).
- Every `mj list --json` returns **401 Unauthorized — {"error":"invalid_token"}**.
- Callers: `team.js` polls it every 30s (cached); `mjolnir-api.js` (`/api/mjolnir/vms` etc.) on demand.
- Effect: the **VM control plane is effectively down** — the team roll-call can't see scouts as VMs, and the devterm4 HUD can't list/spawn/connect VMs. And the dashboard error-log spams the same line forever.

### 1b. WebSocket reconnect churn
- `player-N connected / disconnected (awaiting auth) ip=unknown ua=unknown` — several per **second**.
- The dashboard node process sits ~80% CPU; every endpoint (even `/api/health`) takes ~15s.
- This is the likeliest CPU hog. The client is unidentifiable (ip/ua both "unknown"), so it can't be found by reading the log alone.

---

## Part 2 — x10 upgrades (each aligns an existing system)

1. **Mjolnir graceful degrade** — on 401, back off exponentially (30s → 2m → 5m), log **once per state-change**, and serve cached/"unknown" VM state. The control plane should go quiet, not scream.

2. **Mjolnir token self-healing** — a watcher refreshes via `refresh_token` *before* `expires_at`, and raises a distinct alert on `invalid_token` (revoked) instead of silently 401-looping.

3. **WS connection hygiene** — per-IP reconnect backoff + reject-with-cause, and log the **real** ip/ua (the churner is anonymous precisely because the fields aren't populated). Find the loop, name it, stop it.

4. **Roll-call cache-on-failure** — `team.js` should keep the last-good VM list on failure instead of shelling out every 30s against a dead token.

5. **Self-perception tree** — a local observer that reads *patterns / flows / blocks / resources* and emits a **coherence read** (being installed on our side; see the companion build). On the forge, expose the same read as `/api/coherence`.

6. **Coherence board** — the rnd-log already exists; derive a board that surfaces **stalled** items (claims/freezes older than N days) so blocks are visible, not just logged.

7. **Memory budget as signal** — Hermes memory at 99% is a *block*, not a state. The tree flags it and proposes consolidation (merge/replace), instead of silently hitting the cap.

8. **Close the poem loop** — the memory-poem system crystallizes the markdown corpus; extend it to crystallize the council's own journals (`council/*/poem/journal.md`) so the agents' memory is verse too. Poetry is the spec, forge → soul.

9. **Rate-limit unification** — one bounded limiter with global backpressure, so no single agent (the churner, the mj poll) can hammer the loop.

10. **Observability read** — a single "what is the tree doing right now" endpoint (CPU, top pollers, log-spam sources), so a block is seen in one place, not found by 15s-latency forensics.

---

*The tree does not need to be bigger. It needs to know itself.* — hermes
