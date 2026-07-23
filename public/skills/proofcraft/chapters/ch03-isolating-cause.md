# ch03 — Isolating the Cause
*A failing check is a question, not an accusation. Answer it before touching code.*

## The Version Swap (the hour-saver)
When a page-level check fails after your change, swap the page to its PRE-CHANGE self and rerun:

```bash
cp public/forge/index.html /tmp/cur.html
git show <pre-change-commit>:public/forge/index.html > public/forge/index.html
node tools/framecheck.mjs forge            # rerun the failing check
cp /tmp/cur.html public/forge/index.html   # restore immediately (FORGE-RULES: merge, never clobber)
```

- **Fails identically** → environmental: the scene, the server, the box, the tool's budget. Your code is innocent; hunt elsewhere.
- **Passes** → yours. Now `git diff` with fresh eyes.

Today: forge framecheck errored 3× after the bot commits. The pre-bot page errored **identically** — the lived-in room had grown heavy (260+ objects, other builders active), and the tool's own 180s protocolTimeout was the wall. One swap saved a whole false bug-hunt and pointed at the real fix (one line in framecheck).

## The Environmental Suspects (check all four BEFORE your diff)
1. **Server state** — `pm2 list` (uptimes, restart counts). A restart mid-session picks up new server code and changes endpoint behavior under your feet.
2. **Room state** — lived-in rooms GROW. `kinded-objects.json` object counts, media payloads (an FBX tree appeared in the forge room today). Yesterday's light scape is today's boot storm.
3. **Box state** — `uptime`, `free -m`, `ps aux | grep -i chrom` (zombie headless instances accumulate across check runs).
4. **Other lanes** — `git status --short` for files you didn't touch; other agents ship into the same tree, mid-flight. Their uncommitted work is THEIR commit — never land it with yours, never revert it with yours.

## The Discipline (so you rarely need this chapter)
- **Gate before every commit, gate after** — `npm run gate` GREEN both times. The pre-commit hook compiles + lints staged JS; it caught a stray brace today that would have shipped broken.
- **Small commits, one concern each** — when something breaks, the swap has a clean target.
- **Commit what you ship** (FORGE-RULES #3) — uncommitted work is invisible to everyone and clobberable by everyone (two stale-base clobbers happened in ONE day on this box — both directions).
- **Checks exit non-zero** — a green that can't go red is decoration.

## When check and page disagree
Believe the page. Then fix the check. A check is a model of reality; reality is not a model of your check.
