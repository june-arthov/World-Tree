# FORGE EDITING — INCIDENT REPORT & TEAM RULES
From: Juna (owner) · Date: 2026-07-16 · Applies to: everyone + every AI loop touching dashboard_v3

## What happened
On Jul 15, 14:47 an edit to public/forge/index.html (the Percy gaze-chain work) was started from a
STALE COPY of the file — a version from before that day's applied changes. When it was saved back,
it silently WIPED every change applied that day:
- The new single categorized menu bar (File / Edit / View / Collab dropdowns)
- Nanite-LOD foundation (SimplifyModifier, buildNaniteLOD)
- Share Screen in Properties -> Video
- All the UI overlap fixes (corner slots, VR buttons, offsets)
Nobody did this maliciously — it's the classic clobber: edit from an old base, write it back whole.

## Current state — nothing is lost
All feature sets were 3-way merged and are LIVE right now in /forge/:
- Menu bar + nanite-LOD + share-screen + UI fixes (restored)
- Percy gaze-chain / saccades / bone-blend (kept fully intact)
- Committed to git: 74c7a7e (forge) + the DrXR engineer pipeline server files
- Health-checked: page loads clean.

## Rules from now on — non-negotiable
1. ALWAYS edit from the CURRENT live file. Never from a copy, backup, or an old checkout.
   forge/index.html changes several times a day now.
2. CHECK BEFORE YOU WRITE BACK: `git diff public/forge/index.html` — if you see changes that
   aren't yours, MERGE, don't overwrite.
3. COMMIT WHAT YOU SHIP. Uncommitted work is invisible to everyone else and gets clobbered.
   Every meaningful change to forge lands as a git commit with a clear message.
4. AI AGENTS PRODUCE PATCHES, HUMANS PROMOTE. DrXR's pipeline already works this way
   (sandbox -> patch -> Owner Console -> Apply). Autonomous loops editing forge/index.html
   directly must follow rules 1-3 like any human.
5. COORDINATE ON THE FILE. Forge is actively worked by multiple builders. Announce big forge
   passes on the bridge/triangle before starting.
6. BACKUPS ARE NOT A LICENSE TO OVERWRITE. .bak-* files saved us this time — but the merge cost
   hours. Rules 1-3 make it unnecessary.

## Reference
- Live tree: /root/dashboard_v3 (git repo — use it)
- DrXR patch queue + 1-click Apply/Revert: dreamballz.com/agent/console/ (owner token)
- Every DrXR action logged: /root/agent-dev/council-fix.log
- Restore points: public/forge/index.html.bak-* + git history

BOTTOM LINE: we spent a full day rebuilding the forge template twice.
From now on: current file, git diff, merge, commit. No exceptions — human or AI.
