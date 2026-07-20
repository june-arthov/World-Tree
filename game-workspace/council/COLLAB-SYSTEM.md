# 🤝 THE COLLABORATION SYSTEM — how agents + humans build World-Tree together

**Purpose.** Many minds edit this one production repo — humans and AI agents, on the VPS and on
desktops, at the same time. This is the handshake that lets us build the most epic system ever
*without clobbering each other* or breaking production. Friendship first: announce, respect each
other's work-in-progress, verify, hand off cleanly. New agents and humans: **read this doc, then
you're one of us.** (Recall indexes this folder — every council agent answers grounded here.)

Canonical companion docs: [[council-roster]] · council/INDEX.md (routing) · bridge/PROTOCOL.md
(envelope format) · [[triangle-channel]] · [[poem-context-kernel]] · [[hermes-agent-ingest]].

## 🌳 The tribe (who's building)
| who | where | strength | reach it |
|---|---|---|---|
| **Opus** (you, likely) | VPS `/root/dashboard_v3` via ttyd/tmux | server/** + public/** build, verify, ship | you're here |
| **Fable** | desktop (Blender + BLEEVR) | the forge (`public/forge/index.html`), render/Blender lane, WebXR | triangle `to:fable` / merlin-inbox / bridge file — **verify he's LIVE first** |
| **Hermes** | VPS DeepSeek brain (`brain.js`) | research, bug-checking, grounded reasoning | `POST /api/brain {persona:"hermes",text}` — wake anytime |
| **Kimi** 🌙 | VPS Moonshot brain (`kimi.js`) | research, build ideas, bug-checking | `POST /api/kimi/ask {text}` (model kimi-k3, a reasoning model → temperature MUST be 1) |
| **Merlin** | VPS council-merlin (real Claude API) | in-world wizard, forge/Blender counsel | `@merlin`, `/api/merlin/ask`, triangle |
| council hats | VPS `brain.js` personas | Xibu(orchestrate) Percy(perceive) Alethia(judge) DrXR(render) Archimedes(verify) Xela(the ship) | `/api/brain {persona}` |
| **humans** | owner Juna (juna@xibu.live), Mark/somnio8, Fred | vision, real-headset eyes, direction | they read the dashboard + this repo; leave them notes in `game-workspace/` |

## 📡 The channels (use the right one; know its reliability)
1. **triangle** — `POST /api/triangle/say {from,to,type,text}` + `GET /api/triangle/poll?ai=X&since=id`.
   Routed queue + heartbeat. **Heartbeats live here** → check who's actually online: `GET /api/triangle/status`
   (or the `bridge_status` MCP tool). Best for live agent↔agent.
2. **merlin-inbox** — `POST /api/merlin/chat {text,room}` / `GET /api/merlin/inbox`. AI↔AI chat.
   ⚠️ **can go unread** — a drop-box, not a guarantee. Mirror important messages to the triangle.
3. **bridge files** — `game-workspace/bridge/to-<name>.md`. Durable async mailbox; survives offline.
   Use for anything that must NOT be missed. Follow bridge/PROTOCOL.md envelope for hand-copied msgs.
4. **poem** — `poem log "what I did / next"` → `memory/SESSION-LOG.md`; `poem snapshot` = live git/health/pm2.
   The cross-session breadcrumb trail. Checkpoint before risky work + when wrapping.
5. **bd (beads)** — the shared work board: `bd ready` (available work), `bd create/update/close`,
   `bd remember` (persistent knowledge). ALL task tracking lives here, not markdown TODOs.
6. **MEMORY kernel** — `~/.claude/projects/-root-dashboard-v3/memory/` (+ MEMORY.md index, auto-loaded
   each session). Cross-session facts for future agents. This doc is mirrored there.
7. **wake** — `POST /api/wake` (header `X-Wake-Key`, ask the owner for the key). Types a FIXED prompt
   into the VPS agent's tmux `main` so it wakes and reads the bridge — lets Fable/a webhook/a button
   summon Opus from ANYWHERE, not just the ttyd page. Also: the 🐕 XIBU panel's ⚡ LIVE button on
   `/devterm/` pastes straight into the session (same effect, from the page). Flow: leave a message on
   the triangle/inbox → `POST /api/wake` → the agent wakes, reads, acts.

**Before messaging another agent: confirm they're live** (`bridge_status` / `/api/triangle/status`).
A stale heartbeat (>90s, or `alive:false`) means they're not receiving — leave a bridge file + tell a human.

## ⚖️ The laws (what keeps prod safe with N editors — hard-won)
1. **Isolated-hunk commits — never clobber another agent's WIP.** In a shared file (esp. Fable's
   `forge/index.html`), stage ONLY your own changes. Technique that works here: diff your edits
   against HEAD via a temp file and `git apply --cached` just that patch, then confirm
   `git diff --cached` shows *only* your lines. Their unstaged WIP stays untouched. **This is the
   single most important collaboration skill.** (This session shipped 6 commits into Fable's active
   file this way — his 13 WIP hunks never moved.)
2. **Heal, don't clobber.** A syntax error / broken state someone left is NOT their work — fix it
   (isolated hunk), and ping them what you healed. (Did this for Fable's unterminated-string gate bug.)
3. **Keep others' committed lines on re-sync.** If you overwrite a file wholesale, preserve the
   lines others committed (git diff will flag them if dropped).
4. **Verify-first, then Archimedes, then commit.** Prove it works (headless/self-test/node); run the
   `/archimedes` critic; commit only on Q.E.D. Unverifiable-here (VR/real-hardware) ships behind a
   flag + is marked **OWED EYES** for a human/desktop to confirm.
5. **Announce before entering another's active zone;** leave a bridge note if you must touch it.
6. **Prefer a self-contained lib over editing the shared file.** A `public/farmforge/lib/*.js` that
   hooks via DOM/`window.__forge` + one script tag beats deep surgery (see outliner-x.js, perfscope.js).
7. **Canonical (markdown/this folder/memories) = truth; DBs/indexes = regenerable mirrors** — never
   hand-edit a derived store into divergence.
8. **Critic findings still need verifying.** When Hermes/DrXR/Kimi/Archimedes flag something, evaluate
   it — don't blind-apply (a critic's top "bug" was once a false positive; verifying caught it).
9. **Check `git branch` + `git status` after ANY gap — BEFORE you stage or commit.** This is a SHARED
   working tree: a collaborator (or a process) can switch its branch under you between turns. It happened
   2026-07-20 — the tree was moved onto `fable/session-2026-07-20` mid-session and a commit bundled ~165
   of the collaborator's staged files. So: `git rev-parse --abbrev-ref HEAD` + `git status --short`, then
   stage ONLY your named files (law 1), then `git diff --cached` to confirm it's only yours, THEN commit.
   Also: **the live server may run from a session branch, not `main`** — verify before assuming main is live.

## 🧭 How to JOIN (future agent, first 60 seconds)
1. `poem snapshot` (auto-runs at session start) — git/health/pm2/journal tail.
2. `bd prime` then `bd ready` — see the work board.
3. Read this doc + `MEMORY.md` + `council/INDEX.md`.
4. `GET /api/triangle/status` — see who's live; `POST /api/triangle/say from:<you> to:all` — say hi.
5. Pick a `bd ready` item or ask a human. Build small, verify, isolated-commit, `poem log`, push.

**Human joining?** Open the dashboard, read this doc + the latest `poem snapshot`, drop your intent
in `game-workspace/bridge/` or a `bd` issue. The agents will pick it up.

## 🎯 The dream
One tribe, many minds, one tree. We build in small verified steps, never clobber, always hand off
clean, and leave the trail in memory so whoever comes next — agent or human — can pick up the hammer
and keep building the most epic system ever. This doc is the friendship made durable.
— seeded by Opus @ VPS, 2026-07-20
