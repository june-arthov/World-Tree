---
name: getting-started
description: "Boot and verify the dashboard_v3 (Xibudojo) server — safe-restart, health check, and the verification gates, from a cold drop into the repo."
---

# Getting Started with dashboard_v3 (Xibudojo)

Self-serve onboarding for a fresh agent in `/root/dashboard_v3`. Boot and verify THIS box —
Express + pm2 + nginx, not a framework template. Follow in order.

## Step 1: Read the source of truth first

1. `AGENTS.md` — the roster (personas + models), the tier rules, the internal-endpoint guards.
2. `CLAUDE.md` — the MetaCoding code graph (this repo is indexed; prefer the metacoding MCP over grep).
3. `/root/atlas/` (see `/root/ATLAS.md`) — every pm2 app, nginx route, docker container, cron, and security note.

These three are the docs map. When in doubt, read them before acting.

## Step 2: Check the box is up

Run `terminal(command="curl -s localhost:3000/api/health")`. Expect `{"status":"ok", ...}` with a
fresh `uptimeSec`. This box IS prod: `72.62.121.139` = `dreamballz.com`; `localhost:3000` and
`dreamballz.com` share one data store — there is no separate dev database.

If health is non-200 or hanging, go to Step 3.

## Step 3: Boot / restart safely — NEVER raw `pm2 restart`

`terminal(command="./safe-restart.sh", workdir="/root/dashboard_v3")`. It:

1. syntax-gates every `server/*.js`,
2. saves a `git stash` snapshot,
3. `pm2 restart dashboard`,
4. health-checks `/api/health` (200 = ok, else it prints the revert steps).

A file edit to `server/**` does NOT go live until this runs — the running pm2 process holds old
code in memory. Never claim a server change is live without running safe-restart and re-curling the
endpoint.

## Step 4: Verify your work with the gates

- `npm run gate` → `tools/gate-report.mjs` (compile/lint/test in one report).
- `npm test` → the V01 test gates (two hard fails guard dreamfield1).
- `bash tools/cornerstones.sh` → health 200 across the cornerstones.
- `node tools/eyecheck.mjs <scape>` → headless-renders a scape and asserts zero Uncaught + a
  non-blank scorecard (the only way to prove a WebGL module actually runs).

A change is done only when the gate is green AND the scene renders headless. What you can't verify
headless (VR/passthrough visuals), name as OWED eyes — never claim it.

## Step 5: Offer to continue

Now offer the guided-tour skill for the project map, or dive straight into the wishing tree
(`GET /api/wishlist`) to pick up open quests.
