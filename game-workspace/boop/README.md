# 🌀 BOOP — self-circulating wish curator

Wakes every 30 min (cron), classifies the wishlist into Xibu's Dojo mythos realms, and
self-organises `quest-board.md`. **Data-only** — never edits code / restarts / touches web/.
Self-expires after the 8h window in `boop-until.txt`.

- `boop.js` — the engine (run: `node game-workspace/boop/boop.js`)
- `quest-board.md` / `.json` — the living board (read this)
- `boop-log.md` — one line per boop
- `boop-until.txt` — epoch ms; cron self-removes after it passes
- `boop-cycle.txt` — boop counter

Full mythos + the richer creative pass: skill `/boop` (`.claude/skills/boop/SKILL.md`).
Stop: `crontab -l | grep -v boop.js | crontab -`.
