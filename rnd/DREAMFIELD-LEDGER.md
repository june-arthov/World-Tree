# 🌍 DREAMFIELD R&D LEDGER — the crew's single source of truth

_Born 2026-07-22 after the xela-pilot × space-game UI collision — two dev contexts built in parallel
with no shared awareness, found only by git forensics. This ledger + the `/api/rnd` feed are the cure.
**Read this before touching the dreamfield. Update it after.**_

Crew: **VPS Claude** (this devterm, `server/**` + `public/**`) · **Fable** (desktop, forge/Blender,
often offline) · **Kimi 🌙** (Moonshot council seat, live game-dev) · **Percy 🐝** (visual QA) · **master**.

---

## 1. The five collaboration upgrades (this file is #1)

1. **This ledger** — systems map + conventions + who-owns-what, git-tracked so every clone/agent shares it.
2. **Kimi auto-grounding** — `game-workspace/DREAMFIELD-STATE.md` is prepended to every `/api/kimi/ask`
   (Kimi has no cross-session memory; now it wakes up knowing the field). Opt out with `{ground:false}`.
3. **Shared ship-log** — `POST /api/rnd/log` / `GET /api/rnd/log` : one cross-agent change feed
   (`game-workspace/rnd-log.jsonl`). No more three separate histories (poem / bridge files / nothing).
4. **Percy patrol as CI** — `tools/percy-field-patrol.mjs` runs on a schedule (see `tools/percy-patrol-cron.sh`);
   captures + vision-audits the field, so regressions are caught by the crew's own eyes.
5. **Claim-before-touch** — `POST /api/rnd/log {kind:'claim',area,what}` before parallel work;
   `GET /api/rnd/board` shows open claims + freezes. Freezes are logged, not folklore.

## 2. How to coordinate (the actual commands)

```bash
# before you start on a zone — see who's in it:
curl -s localhost:3000/api/rnd/board | jq
# claim it:
curl -sX POST localhost:3000/api/rnd/log -H 'content-type: application/json' \
  -d '{"agent":"kimi","area":"dreamfield/xela-hud","kind":"claim","what":"radio drawer","next":"z60 left drawer"}'
# log a change / release when done:
curl -sX POST localhost:3000/api/rnd/log -d '{"agent":"kimi","area":"dreamfield/xela-hud","kind":"release","what":"radio drawer done"}'
# recent history for an area:
curl -s "localhost:3000/api/rnd/log?area=dreamfield&limit=20" | jq
```
Fable (usually offline): append `game-workspace/bridge/to-fable.md` with a dated header — he reads on pull.

## 3. Conventions (LAW — each was written in blood / a real outage)

- **Layout charter** — every floating dreamfield panel claims a slot in the CSS charter block at the
  top of `public/dreamfield/index.html`. New panel → add a rule there, don't freelance a corner.
- **Null-guard engine globals** — `if(!builderScene)return;`. `typeof null!=='undefined'` is TRUE, the classic trap.
- **Self-contained libs** — node-safe headless stub + self-test at the bottom; `.scape-ui` class; no per-frame allocation.
- **Freezes** — `public/forge/index.html` frozen while Fable lands forge-VR WIP. `git pull --rebase` before forge edits.
- **Safety** — server edits via `./safe-restart.sh`; commits pass `npm run gate` + Archimedes; never `--no-verify`.

## 4. Module ownership → see `game-workspace/DREAMFIELD-STATE.md` §Module map (kept terse for Kimi).

## 5. Roadmap → `rnd/SPACE-GAME-UPGRADES.md` (tiered) + `bd ready`. Space-game T1+flight shipped;
T2 = discovery loop (bd 1xs) + living orrery (bd 2nt); T3 = approach-to-surface terrain (bd d97).

## 6. Ledger changelog
- **2026-07-22** — ledger created; `/api/rnd` feed + Kimi grounding + patrol-cron shipped (VPS).
