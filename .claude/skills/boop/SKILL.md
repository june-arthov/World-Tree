---
name: boop
description: "BOOP — the self-circulating wish curator of Xibu's Dojo. Wakes on a timer, encapsulates wishes into the mythos quest realms, self-organises a quest board. Invoke to run a richer creative boop, read the board, or tend the loop."
---

# 🌀 BOOP — the wish-circulation ritual of Xibu's Dojo

**BOOP is a heartbeat, not a builder.** It wakes, *boops* the wishlist, sorts each wish
into the mythos realms, and points at the next quest. The dojo is a **cartoon adventure
game** — maps to chart, paths to wander, friends to build with — and every wish is a quest
seed. BOOP keeps the seeds sorted so the pack always knows what adventure to take next.

## What runs unattended (the timer body)
- Engine: `game-workspace/boop/boop.js` — **DATA-ONLY**. Reads `data/wishlist.json` +
  `.data/wishes.json`, dedups, classifies into the 7 realms, writes `quest-board.md` +
  `quest-board.json`, appends `boop-log.md`, drops a `poem log` breadcrumb every 4th boop.
- Timer: a **cron** every 30 min (`crontab -l | grep boop`). Self-expires after an 8h run
  window (`boop-until.txt`) by removing its own cron line and logging "😴 boop rests."
- **Safety (this is production):** BOOP never edits code, never restarts the server, never
  touches `web/`. Blast radius = `game-workspace/boop/`. Exits always open.

## The 7 realms (the encapsulation of classifications)
| glyph | realm | the quest |
|---|---|---|
| 🗺 | **Cartograph** | chart a new map / scape / world / door |
| 🚂 | **Wayfare** | open a path of travel & exploration |
| 🤝 | **Fellowship** | deepen a collaborative co-creative mission |
| 🎨 | **Forge** | sharpen a tool of making |
| 🔮 | **Dreamfield** | advance the 4D spatial dream (DGS / splats / render) |
| 🐕 | **Sifu** | tend the mythos, lore & agents |
| 🔧 | **Foundation** | reinforce the base (fix / infra / classify) |

An unclassifiable wish is a story seed → Sifu tends it. Realms self-organise: the board
names the fullest realm and the single highest-priority **next quest**.

## When invoked as a skill (the richer, creative boop — me, in session)
The cron does the mechanical sort. When a human or I run `/boop`, do the pass the script
can't — *the imagination layer*:
1. **Run a fresh boop** first: `node game-workspace/boop/boop.js`, then read
   `game-workspace/boop/quest-board.md`.
2. **Speak as the dojo** (Percy/Sifu voice, terse-caveman per CLAUDE.md): narrate what
   circulated, which realm is hungry, what adventure calls next.
3. **Encapsulate better** — merge near-duplicate wishes, sharpen a vague wish into a real
   quest card (title + the one concrete buildable step), surface a frontier realm with 0
   wishes as "an open adventure."
4. **Propose ONE next move** tied to the live roadmap (World Doors P2 verify, shared
   `world-avatar.js`, spatial voice…). Recommend; don't fan out unasked.
5. **Never auto-build from the board on production.** BOOP points; the builder's hand (with
   `./safe-restart.sh` + verify) does the work. Pick a quest *with* the user, then build it
   the safe way.

## Tending the loop
- Extend the run: `node -e "fs.writeFileSync('game-workspace/boop/boop-until.txt',String(Date.now()+8*3600*1000))"`
- Stop early: `crontab -l | grep -v boop.js | crontab -`
- Status: `cat game-workspace/boop/quest-board.md` · `tail game-workspace/boop/boop-log.md`

*BOOP is the dojo's pulse: every half hour it sorts the dreams so no wish is ever lost,
and the next adventure is always one glance away.* 🌀🐕
