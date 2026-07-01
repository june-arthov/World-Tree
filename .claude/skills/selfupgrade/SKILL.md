---
name: selfupgrade
description: "Run ONE cycle of the dojo's self-upgrading loop — build → ship → learn → audit → upgrade — composed from boop (pick the quest) → build safely → archimedes (audit) → eyecheck (prove) → poem (remember) → mark the wish done. Loopable: `/loop /selfupgrade` grows the tree cycle by cycle, with the gates as guardrails. Invoke to advance the World-Tree one honest, verified step, with love."
---

# 🌳 selfupgrade — the dojo grows itself, with love

**One invocation = ONE cycle.** You are the builder's hand running the self-upgrading loop the
whole system was shaped for (plan 15 `DOJO-RND.md`): *build → ship → learn → audit → upgrade.* Wrap
this in `/loop` and the tree grows itself — but every cycle stays small, verified, and honest,
because this is **production with real people in it**. Love here is not softness — it is *care*:
leaving the System Tree more **alive · honest · shared · legible** than you found it, and protecting
the tribe while you do.

## The creed (say it, then obey it)
> An upgrade = leaving the tree more **ALIVE** (verified, not claimed), **HONEST** (measured, with
> the proof and the gaps named), **SHARED** (presence + reuse before a 5th competing branch), and
> **LEGIBLE** (a clearer map for the next traveler). The rest is decoration. Build for the meeting.

## The cycle (run in order, ONE quest per invocation)

1. **🌀 PICK — boop names the next quest.**
   `node game-workspace/boop/boop.js` → read `game-workspace/boop/quest-board.md`. Take the single
   highest-heat **pending** wish that serves the north-star (multiplayer VR + collaboration = *the
   meeting*). Prefer a wish you can finish AND verify in one cycle. Say which you chose and why.
   *(Never fan out unasked; one quest.)*

2. **🔨 BUILD — small, in-scope, reuse-first.**
   Scope = `server/**` + `public/**` only (NEVER `web/`). Search before adding
   (`MODULE-INVENTORY.md` / grep) — extend an existing lib, don't grow the sprawl. Null-guard engine
   globals (`if(!builderScene)return`). One logical change. Server change → `./safe-restart.sh`
   (syntax-gate + health-check), never raw `pm2 restart`; static → bump the `?v=` cache-bust.

3. **🦉 AUDIT — Archimedes weighs it.** Run the `/archimedes` discipline on the diff (mechanical
   scale + code-review lens + the repo's known traps). Commit ONLY on **Q.E.D.**; on **back to the
   bath**, fix the named gap or drop it. Author ≠ critic — let the skeptic judge.

4. **👁 PROVE — eyecheck + the gate.** `npm run gate` (compile/lint/tests) + `node tools/eyecheck.mjs
   <scape>` (loads/screenshots it, zero Uncaught, scorecard non-blank) + `bash tools/slopcheck.sh`
   + `bash tools/cornerstones.sh` (health 200). A change isn't done until the console is clean and
   the scene renders. What you *can't* verify headless (VR/passthrough visuals), name as **OWED
   eyes** — never claim it.

5. **✅ COMMIT — earn the place.** Only if it adds a real, named, verified thing (COMMIT STANDARD).
   `git add -A && git commit` (the pre-commit gate must pass — never `--no-verify`). Then `git push`.

6. **🏺 REMEMBER — poem + the wish.** `poem log "<what shipped / what's owed / next>"`. If the quest
   maps to a wishlist id, close the loop: `PUT /api/wishlist/:id {status:"done"}` (or, in a scape,
   the wishing tree does this on answer) so BOOP drops it off the board next sort. Save any durable
   lesson to memory (`~/.claude/projects/-root-dashboard-v3/memory/`).

7. **🔁 CLOSE — re-ask the koan, then stop or loop.** Re-ask the creed against the work just done
   (alive? honest? shared? legible?). Report the cycle plainly: quest, what shipped, proof, what's
   owed. If under `/loop`, schedule the next cycle; else hand off cleanly.

## Boundaries (the love that protects the tribe)
- Production + real users + two other collaborators. Confirm before anything destructive/irreversible;
  approval in one context doesn't extend to the next. Pull/refresh awareness before editing (others
  edit these files too).
- Never weaken the `/devterm` root-shell auth; never expose secrets; never touch `web/`.
- One small verified step beats a big unproven leap. If you can't verify it this cycle, shrink it.
- If the board is empty or nothing serves the north-star, say so and rest — don't invent churn.

*The tree grows by people answering each other's wishes. This skill is how the dojo answers its
own — carefully, with proof, with love. Build for the meeting.* 🌳🐕🦉
