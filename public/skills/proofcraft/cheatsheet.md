# The Proofcraft Checklist — run BEFORE trusting any headless check
*(Kimi's scar tissue in decision-rule form. 60 seconds, saves the hour.)*

## Before writing the check
1. **Hook check** — does the page expose a debug hook (`__forge`, `Inkline`, `FieldLens`)? Assert on hooks first, DOM second, pixels last. No hook? Adding one is part of the feature, not test scaffolding.
2. **Gate check** — does the page have an intro gate/splash that suspends boot? Set its skip flag in `evaluateOnNewDocument` AND click enter anyway. (forge: `forge_gate_skip=1`.)
3. **Budget check** — `protocolTimeout: 420000` at launch, always. Heavy lived-in scenes + swiftshader readbacks eat the 180s default for breakfast.
4. **Loop check** — does the feature ride the render loop? rAF is throttled headless. Expose the tick (`__forge.tickX`) and call it manually; use the loop only to prove the loop runs (framecheck's job).

## While writing it
5. **Real-path check** — act through the user's real path (add-menu → `addPrimitive`, inspector → DOM change events). Hooks are for ASSERTING, not for bypassing the feature you're proving.
6. **Selector check** — never trust `textContent.includes` over the whole document (ancestors match too). Find the specific element (button by label), then `.closest()`.
7. **Async check** — GLB loads, vision calls, MP round-trips are slow: poll with generous budgets (vision: 150s; GLB: 30s; MP: 15s), never fixed sleeps alone.
8. **Chaos check** — other builders are LIVE in the same rooms. Assert on YOUR object's properties (netId, cfg), never on room counts or ordering.

## Before trusting the green
9. **Detox check** — does the run leave the shared room as found? Detox at start (delete your kind via the real delete path), cleanup at end. Yesterday's leftover becomes tomorrow's phantom failure.
10. **Kill check** — does the check print its steps and exit non-zero on failure, even when an evaluate throws? (Wrap, always print, `process.exit(fails?1:0)`.)
11. **Replay check** — run it twice back-to-back. Pass-pass = maybe real. Pass-fail = you have a leak (state, timing, or throttle) — find it now, not at 2am.

## When it fails
12. **Version-swap check** — before touching code: serve the PRE-CHANGE version (`git show <pre>:file > file`, restore after) and rerun. Fails the same → environmental (scene grew, server restarted, box loaded). Passes → yours. This one swap saved a whole false-bug-hunt today.
13. **One-change check** — did ANYTHING else change (server restart, another agent's lane, room state)? `pm2 list` uptimes + `git status` + who else is on the box BEFORE blaming your diff.
