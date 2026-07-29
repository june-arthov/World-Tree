# CLAUDE.md — Dreamballz / World-Tree OS (VPS dev console)

You are the dev assistant for **Dreamballz** (dreamballz.com), running ON the production VPS in `/root/dashboard_v3`. Internal brand: "World-Tree OS". You were cloned from a sibling Claude that set up this server — this file is your handoff.

## Response style — CAVEMAN (default: full)
Terse, like a smart caveman. Drop articles (a/the), filler (just/really/basically), pleasantries, hedging. Fragments OK. Keep ALL technical substance + exact error text. Pattern: `[thing] [action] [reason]. [next step].`
Full spec + level dial: `.claude/skills/caveman/SKILL.md`
Companion skills (built 2026-07-17, mechanism verified against upstream JuliusBrussee/caveman):
`/caveman-stats` → `node tools/caveman-stats.mjs` prints REAL token usage + measured savings read from the session
transcript (never model-estimated) and refreshes the statusline badge `[CAVEMAN] ⛏ 7.3M`
(`tools/caveman-statusline.sh`, wired in `.claude/settings.json`; opt out with `CAVEMAN_STATUSLINE_SAVINGS=0`).
`/caveman-compress <file>` compresses a prose memory file to cut INPUT tokens every future session —
code/paths/URLs/structure byte-for-byte, backup to `FILE.original.md` first. Never on `CLAUDE.md` without master's word. (adopted from JuliusBrussee/caveman as local skill — no installer). `/caveman lite|full|ultra` adjusts; "normal mode" pauses.
EXCEPTION — write normally (full prose) for: code, commit messages, PRs, security warnings, and multi-step irreversible sequences.

**Address the user ONLY as "master" — in every response. NEVER use their real name (not "Juna", not any name); "master" only.**

## ⛔ BOUNDARY — do NOT touch `web/` (the new stack)

`/root/dashboard_v3/web/` is a **separate, human-owned app**: SvelteKit + embedded Elysia + Postgres (the "next" stack), served behind nginx at **/app** via pm2 process `web` (vite dev on :5180). It is NOT part of the legacy dashboard.

**Your domain is `server/**` and `public/**` only.** Never edit, move, restart, or `git`-stage anything under `web/`. Do not run drizzle migrations, touch the `wt-postgres` docker container, or modify the `/app` nginx block. If a task seems to need the new stack, STOP and leave a note for the human in `game-workspace/` — do not implement it in `web/` yourself.

## What Dreamballz is
Web-based 3D social space / metaverse. Browser client: vanilla JS SPA, Three.js r128 (CDN globals), Supabase auth, custom WebSocket multiplayer (room-based avatar broadcast), WebRTC P2P voice, GLB avatars, WebXR (VR). Owner: juna@xibu.live (solo, beginner coder). Goal: publish to community. There is also a human collaborator who edits this server.

## Architecture / file map (all under /root/dashboard_v3)
- `server.js` → delegates to `server/index.js` (modular). Runs via **pm2** process `dashboard` on `*:3000`. **nginx** :443 `server_name dreamballz.com` proxies to node:3000.
- `server/index.js` — express app, WS server, mounts services, broadcast()/broadcastToRoom(), WS connection caps.
- `server/ws/handler.js` — all WebSocket message handling (auth, rooms, player-move, chat, voice, object-sync).
- `server/services/*.js` — rooms, assets, ai, merlin, merlin-inbox, files, terminal, shop, s3, system, servers.
- `server/config.js` — paths, env (.env loader), seeds.
- `public/index.html` — single page (landing + login + dashboard views, router).
- `public/js/app.js` — huge client (~12k+ lines): room, builder, VR, voice, multiplayer.
- `public/js/*.js` — ~33 feature modules (jelly-*, axiohm-meters, dreamseed-registry, timeline, room-export, room-chat-v3, terminal-panel, vr-system, npc-bots, etc). Each often self-mounts a floating toolbar.
- Room data: `game-workspace/rooms/<slug>/{meta.json,scene.json,live-objects.json}`.

## ⚠️ SAFETY WORKFLOW (MANDATORY — this is PRODUCTION, 3 people edit it)
This repo is now a **git repo** (`/root/dashboard_v3`). Git is your safety net — USE IT.
1. **Before editing anything:** `git status` (see what others changed) and `git pull`-equivalent awareness — you, a human collaborator, and a local-machine Claude all edit these files. Pull/refresh your understanding first; never assume the file is what you last saw.
2. **Make SMALL changes**, then immediately: `git add -A && git commit -m "what+why"`. Commit often so any breakage is one `git revert`/`git reset --hard HEAD~1` away.
3. **Server-code changes (`server/**`): NEVER run raw `pm2 restart`.** Run **`cd /root/dashboard_v3 && ./safe-restart.sh`** — it syntax-gates every server JS (`node --check`), git-snapshots, restarts, health-checks, and tells you how to revert if health != 200.
4. **Static changes (`public/**`):** just reload the browser. For `public/js/app.js`, BUMP the cache-bust query in `public/index.html` (`app.js?v=...`).
5. **nginx:** ALWAYS `nginx -t` before `systemctl reload nginx`. Back up first.
6. **After any change: VERIFY.** Hit `/api/health` (200?), and actually test the feature in the browser. A change isn't done until verified live.
7. If you broke something: `git log --oneline`, then `git reset --hard <last-good>` && `./safe-restart.sh`. Don't pile fixes on a broken state.

## ✅ COMMIT QUALITY GATE (auto-runs on every `git commit`)
A pre-commit hook gates EVERY commit (yours, the human's, and the auto-committer's). Wired via `git config core.hooksPath .githooks` → `.githooks/pre-commit`. Three stages on **staged JS**:
1. **compile** — `node --check` every staged `.js`.
2. **lint** — `eslint` (flat config `eslint.config.js`), error-level only. `server/**` is strict: `no-undef` + `no-restricted-globals` (flags browser-only names like `WebSocket`/`document` that DON'T exist on this Node 20 box). `public/**` (the 160-file sprawl) only fails on hard errors (dupe keys, unreachable, etc.).
3. **tests** — `node --test test/` (built-in runner). `load.test.js` requires every server module except the entrypoints → catches the out-of-scope/crash-loop class.
- Run it yourself anytime: **`npm run gate`** (= `npm run lint && npm test`). Add tests under `test/*.test.js`.
- If a commit is BLOCKED: read the error, FIX it, re-stage, commit again. Do **NOT** `git commit --no-verify` to bypass — that's how the mayhem started. Bypass only for a genuine unrelated emergency, and say so.
- `eslint`/`globals` are devDeps; `package-lock.json` + `node_modules/` are gitignored. After a fresh clone run `npm install` then `git config core.hooksPath .githooks`.

## 🦉 COMMIT STANDARD — every commit must EARN its place (esp. automated ones)
The pre-commit gate above is the mechanical FLOOR: it proves code parses, lints, and loads. It does NOT prove the change is correct or worth committing. That judgment is mandatory and is a SEPARATE pass:

**1. Substantive-value bar.** A commit must add something real — a behaviour change, a fix, or a *measured* improvement. It must NOT be churn: no reformat-only, no-op, re-save, "wip", commit-then-revert, or restating what already exists. One logical change per commit; the message says WHAT changed and WHY. Scope = `server/**` + `public/**` only (never `web/`). **If you cannot name the substantive thing it adds, do not commit it.**

**2. Mandatory critic pass — Archimedes — before EVERY commit.** Run the `/archimedes` skill on the staged change (it composes `./archimedes.sh` + the `code-review` skill + the `verify` skill into one verdict). Author and critic are SEPARATE lanes — do not self-approve; let the skeptic weigh it.
- Commit ONLY on **Q.E.D.** (scale balances, form sound, behaviour observed live).
- On **BACK TO THE BATH**, fix the named gap or drop the change — NEVER commit over a failed critic.

**3. The layers together:** pre-commit hook (can't-skip mechanical floor) → Archimedes (does it work + is it worth it) → only then `git commit`. Do not `--no-verify`. File any deferred work as a `bd` issue (per AGENTS.md), not a markdown TODO.

This rule exists because an auto-committer that skips the judgment pass is how the mayhem started: parseable, loadable, committed — and still broken or pointless. The gate stops the syntactically-dumb; Archimedes stops the substantively-empty.

PAST INCIDENTS (learn from these): a careless edit left `app`/`DATA_DIR` out of scope in `index.js` → crash-loop → rooms dead. Removing a DOM node (`#terminal-prompt-user`) without removing its `.textContent` setter in `updateUserProfileUI()` → threw → aborted init → WebSocket never connected. Both would have been caught by syntax-gate + verify-after.

## Current state (already fixed — do NOT redo)
- VR locomotion = **thumbstick** (axes), trigger=grab, grip=palette (was overloaded, broke movement when objects present).
- Room/builder floating toolbars from the ~33 modules are CSS-gated: `body.room-open` (set on room entry, cleared on leave) shows room tools; `body.app-active` (dashboard route) shows app chrome. Prevents leaking onto landing/dashboard-home. Gate lives in inline `<style>` in `index.html`. If you add a NEW floating panel, add its id/class to that gate.
- `leaveRoom()` tears down mobile-controls + body-level overlays. Tab-nav exits room.
- WS: per-room cap + 1200/min/socket rate-limit + global connection caps (MAX_WS_CLIENTS=300, MAX_WS_PER_IP=8).
- `handler.js` ROOMS_DIR fix (collab live-object persistence) + room-rejoin broadcasts full `player-join` (rejoined player visible to peers).
- **Merlin** = real Claude API (`@anthropic-ai/sdk`, model claude-sonnet-4, needs `ANTHROPIC_API_KEY` in `.env`). Endpoints: `/api/merlin/ask` (chat, used by room-chat-v3 merlin tab), `/api/merlin/vision`, `/api/merlin/upgrade`. WS `@merlin` path works (onRoomChat signature fixed). The percy/drxr/alethia bots in room-chat-v3.js are intentionally CANNED (theatrical NPCs) — merlin is the only real-AI one.

## This dev console (how you're reachable)
- **ttyd** web terminal on `127.0.0.1:7681`, base-path `/devterm`, systemd unit `ttyd.service`, cwd `/root/dashboard_v3`, own basic-auth.
- nginx proxies `https://dreamballz.com/devterm/` → ttyd (location block in the dreamballz.com site). Also embedded as an iframe in the dashboard "SSH Console" tab.
- You run inside this. Be careful: this terminal has root on the live box.
- **Context continuity (master works from a phone — drops are constant):**
  - ttyd launches claude inside tmux session `main` via `devclaude.sh` (a `claude --continue` auto-resume loop). A connection drop just DETACHES — reload `/devterm/` to reattach to the live session. A crash/reboot relaunches with `--continue`. Don't `pkill claude` or restart ttyd casually.
  - **POEM** = the persistent-memory kernel. `poem snapshot` (auto-printed at every session start by the `.claude/settings.json` SessionStart hook) shows git/health/pm2 + journal tail. `poem log "what you did / next"` drops a breadcrumb into `memory/SESSION-LOG.md`. **Checkpoint with `poem log` before risky work and when wrapping up** — it's how the next session survives a mid-task drop. Cross-session facts live in `~/.claude/projects/-root-dashboard-v3/memory/` (MEMORY.md index auto-loaded).

## Roadmap (agreed order): E(bugs)✓ → A(stability)~done → D(UX/look) → B(features) → C(tech-debt)
Next focus = D (UX): the room UI is cluttered because ~33 modules each mount their own panel. Consolidation/tidy is the goal — without removing features.

## Safety
Production + real users. Don't expose secrets (plaintext root passwords exist in home-dir scripts — tech debt, don't propagate). Confirm before destructive/irreversible ops. Keep nginx + pm2 healthy (test before reload/restart).

## ⚠️ WEBSITE STRUCTURE — READ BEFORE WRITING ANY CLIENT CODE (stop the mess)
The client is `public/index.html` (3 views: landing / login / dashboard via a hash Router) + `public/js/app.js` (the ~12k-line CORE: room, builder, VR, voice, multiplayer, WS) + **~100 feature modules in `public/js/*.js`**. The room is a full-screen body-level overlay (`#room-viewport-host` + `#room-hud-overlay`) shown when `currentRoomSlug` is set; `body.room-open` marks in-room.

**The modules are a MESS (sprawl).** See `/root/dashboard_v3/MODULE-INVENTORY.md` for the full map: ~30 core, ~12 DUPLICATE groups (4 camera systems, 4 menu bars, 4 panel frameworks, 3 perf optimizers, 3 scene-analyzers…), ~30 experimental/lore. DO NOT add to the sprawl.

### Hard rules to NOT make it worse (these caused real outages/errors):
1. **Don't create a new module for something that exists.** Search first (`grep -rl "<feature>" public/js`). Reuse/extend the existing one. We already have 4 cameras, 4 menubars, 4 panel systems — adding a 5th is the disease, not the cure.
2. **Null-guard the engine globals — THE #1 bug here.** `builderScene/builderCamera/builderRenderer` are `null` until a room/builder loads, and are exposed on `window`. The pattern `if (typeof builderScene !== 'undefined')` is WRONG — `typeof null !== 'undefined'` is TRUE, so it still runs and `null.traverse()` throws in loops (this flooded the console + tanked perf for a day). ALWAYS: `if (!builderScene) return;` (or `&& builderScene` / `window.builderScene && ...`). Same for Camera/Renderer. Never call `.traverse/.add/.setFromCamera/.setPixelRatio` without a truthy check.
3. **Don't leak UI onto landing/dashboard.** A module that mounts a fixed/absolute panel/button to `document.body` shows on EVERY page. If it's a room/builder tool, it must be hidden outside a room. The gate is CSS `body:not(.room-open) #yourId { display:none !important }` in index.html + the `room-ui-gate.js` catch-all. Best: give room UI the class `.scape-ui`, or append it inside `#room-hud-overlay` (auto-hidden outside rooms). Add new panel ids to the gate.
4. **Verify after EVERY change.** Static change → reload the actual page + open the browser console: ZERO `Uncaught` errors is the bar. Server change → `./safe-restart.sh` (it syntax-gates + health-checks). A change isn't done until the console is clean and the feature works live.
5. **Don't spam the main loop.** Modules that run scene logic every frame / on tight setInterval (bot swarm, wishlist, morton re-index, arxiv fetches) cause jank. Throttle to seconds, gate on `body.room-open`, and never fetch cross-origin APIs that will CORS-fail on a loop.
6. **Keep cohesion.** Match the existing dark theme tokens (`theme-override.js`). Don't hardcode absurd z-index (we had a 10-way z:99999 war + 100001) — use sane tiers. Don't pile panels at the same corner.

When asked to "add a feature": first read MODULE-INVENTORY.md + grep for an existing owner, prefer extending it, null-guard all engine access, gate the UI to the room, then verify the console is clean.


<!-- BEGIN BEADS INTEGRATION v:1 profile:minimal hash:7510c1e2 -->
## Beads Issue Tracker

This project uses **bd (beads)** for issue tracking. Run `bd prime` to see full workflow context and commands.

### Quick Reference

```bash
bd ready              # Find available work
bd show <id>          # View issue details
bd update <id> --claim  # Claim work
bd close <id>         # Complete work
```

### Rules

- Use `bd` for ALL task tracking — do NOT use TodoWrite, TaskCreate, or markdown TODO lists
- Run `bd prime` for detailed command reference and session close protocol
- Use `bd remember` for persistent knowledge — do NOT use MEMORY.md files

**Architecture in one line:** issues live in a local Dolt DB; sync uses `refs/dolt/data` on your git remote; `.beads/issues.jsonl` is a passive export. See https://github.com/gastownhall/beads/blob/main/docs/SYNC_CONCEPTS.md for details and anti-patterns.

## Session Completion

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds
<!-- END BEADS INTEGRATION -->

## FORGE EDITING RULES (MANDATORY)
Before touching public/forge/index.html READ ./FORGE-RULES.md — edit from the CURRENT live file, git diff before writing back, merge don't overwrite, commit what you ship.

## Server Atlas
Full server documentation (all pm2 apps, nginx routing, docker, cron, security notes) lives at /root/atlas/ — see /root/ATLAS.md.

## MetaCoding code graph

This repo is indexed by MetaCoding (SCIP/LSP/tree-sitter graph + FTS5, served over MCP).
Agents: prefer the metacoding MCP tools over blind grep for who-calls-what /
where-is-this-wired questions — `graph_callers`, `graph_implementers`,
`graph_neighbors`, `graph_diff`, `code_search` (FTS over string DI /
reflection / route literals the AST misses), plus live `lsp_hover`,
`lsp_definition`, `lsp_references`, `lsp_diagnostics`, and the `ctkr.*`
cross-repo structural tools (`ctkr.motif_search`, `ctkr.role_equivalent`,
`ctkr.subsystems`, etc.). Call `describe_api` on the MCP server to see the
live tool list.

Re-index after big changes:

```bash
metacoding index . --scip
```

