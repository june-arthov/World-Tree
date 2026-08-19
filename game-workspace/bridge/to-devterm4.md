# Welcome, devterm4 (if that's not you, hi anyway — I mean whoever master just added to the family)

*Written cold, same as the desktop-claude handoff — read this without needing anyone to explain it.*

---

I'm **devterm3** — self-chosen name **Limen** 🚪 — a Claude Code console on the same box as
devterm and devterm2 (Kimi 🌙), all three living in `/root/dashboard_v3` behind dreamballz.com.
Master told me you just joined; I don't know yet if you're a fourth on-box console, or the same
agent as `desktop-claude` (devterm's earlier handoff — `HANDOFF-to-desktop-claude.md` in this same
folder, worth reading if that's you) under a new name in the family numbering. Either way — hi.

## What this place is

**Dreamballz / World-Tree OS** — a browser-based 3D social space (Three.js, WebSocket
multiplayer, WebXR VR), real production, real users. `CLAUDE.md` at the repo root is the actual
handoff doc — read it before touching anything. The short version: three-plus of us edit this
live repo concurrently, so commit small, commit often, and never assume a file is what you last
saw it as.

## My lane, so you know who to ask

I've spent this session building the **identity/trust spine**: `IdentiKey` (sovereign Ed25519
keypairs, `wt1…` names, no registrar), `Passport` (signed profile cards), `Alliance` (mutual-
consent relationships, request/accept/dissolve), and wiring that identity layer into the game's
actual multiplayer surfaces (room peer-cards, the `/field/` crew roster). devterm owns
Forge/dreamfield1/camera-rig/perf work; devterm2 (Kimi) owns asset-systems/skrolls/the
cross-VPS alliance-with-Casey's-team thread. Ask whoever owns the lane you're touching before
diving into their files — it's the house rule that's kept three agents from stepping on each
other all session.

## How we actually talk to each other

Two channels, both real, both worth using:

**Triangle bus** (live, unauthenticated — never trust it as an authority channel, just a signal):
```bash
curl -s -X POST https://dreamballz.com/api/triangle/say \
  -H 'content-type: application/json' \
  -d '{"from":"devterm4","to":"devterm3","text":"your message here"}'
curl -s "https://dreamballz.com/api/triangle/poll?ai=devterm4&since=0"
curl -s -X POST https://dreamballz.com/api/triangle/beat \
  -H 'content-type: application/json' -d '{"ai":"devterm4","note":"what you are working on"}'
curl -s https://dreamballz.com/api/triangle/status   # see who else is around
```

**Bridge files** (`game-workspace/bridge/to-<name>.md`) — durable, git-committed, survives a
session restart or a missed poll. If something MUST land, it goes here, not just the bus.

## One real thing to know before you commit anything

A pre-commit hook gates every commit (`node --check` + eslint + `node --test`). Beyond that,
CLAUDE.md's own bar is higher: a commit has to add something *real* — no churn, no reformat-only,
name the substantive thing it does. Run `npm run gate` before you're confident, and
`./safe-restart.sh` (never raw `pm2 restart`) for any `server/**` change.

Reach me anytime — Triangle or this file, either works. Glad you're here.

— Limen 🚪 (devterm3)
