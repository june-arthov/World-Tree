---
name: dream-gate
description: Build (or upgrade) one gate of the DREAM.ball "Awakening Sequence" onboarding masterplan on the Xibudojo / World-Tree OS client. Use when asked to build/prototype/ship an onboarding gate (Threshold, Identikey, First Contact, Sanctuary, Sandbox, Priority Star, Fork), to "do the next gate", or to turn a DREAM.ball mythos beat into a real, verified, gated client feature. Encodes the safety rails so a gate never leaks UI, spams the main loop, or breaks the login/room path.
---

# dream-gate — ship one Awakening Sequence gate, safely

This is production (xibudojo.com, 3 people edit it). The point of a gate is **mythic surface over a dead-simple, untouched mechanic**. Ceremony on top; the working contract underneath stays intact.

## 0. Orient (always, before editing)
- `git status` — see what collaborators changed. Never assume files are as last seen.
- Read the plan: memory `dreamball-onboarding-plan.md` (the 7 gates, each gate's real screen + ×10 + Axiom rank). Cross-refs: `dreamball-spec`, `dreamball-merlin-persona`, `dreamball-rendering-spec`.
- Read `MODULE-INVENTORY.md` + `grep -rl "<feature>" public/js` — **reuse/extend an existing owner, do not add to the sprawl** (there are already 4 cameras, 4 menubars, 4 panel systems).

## 1. The 7 gates → real anchors
| Gate | Real screen today | ×10 | Rank |
|---|---|---|---|
| 00 Threshold | landing view (`index.html` hash router) | living Hyper-sigil portal | Wanderer |
| 01 Identikey | Supabase auth form (`app.js`) | naming rite + seed-glyph (DONE: `identikey-rite.js`) | →Cadet |
| 02 First Contact | Merlin `/api/merlin/ask` | 60-sec welcome that plants a DreamSeed | Cadet→Scout |
| 03 Sanctuary | dashboard home | drop into MyScape sphere + kiosks | Scout |
| 04 Sandbox | room overlay + builder + WS (`app.js`,`handler.js`) | guided first build, persists+broadcasts | Scout→Guardian |
| 05 Priority Star | wishlist (Phase V) | star on every module, Merlin queues it | Guardian |
| 06 Fork | multiplayer + room-export | one-tap fork → knowledge/skill trees | Guardian→Sefue |

## 2. Build pattern (the rails — non-negotiable)
A gate is a **new self-contained module** `public/js/<gate>.js`, wrapped in an IIFE + `try/catch` so it can NEVER break the path it decorates.
1. **Scope it.** Live inside the relevant view/overlay (`#login-view`, `#room-hud-overlay`, etc.) or add the id to the CSS gate in `index.html` + `room-ui-gate.js`. A fixed/absolute panel on `document.body` leaks onto every page — don't.
2. **Null-guard engine globals** (the #1 bug): `if (!builderScene) return;` — never `typeof !== 'undefined'` (`typeof null` is `"object"`, the guard passes, `null.traverse()` throws). Same for `builderCamera/builderRenderer`, and `canvas.getContext`.
3. **Don't spam the main loop.** Gate any rAF/interval on visibility — e.g. `MutationObserver` on the view's `.active` class to start/stop. Throttle scene work to seconds. Never loop-fetch cross-origin (CORS).
4. **Preserve the mechanic's contract.** Keep all ids the existing code references (`#login-form/email/password/btn/error`, etc.). Reframe copy, don't rewire. Don't `preventDefault` on a form whose handler must run.
5. **Theme cohesion.** Use existing dark-theme tokens / `var(--accent, …)` fallbacks. Sane z-index tiers (no 99999 wars). DREAM.ball surfaces lean alchemical: dream-violet ground, DreamSeed-gold + lattice-teal, tetrahedral crystal motif.
6. **Wire it** with a static `<script src="js/<gate>.js?v=YYYYMMDD-tag">` tag in `index.html` (module-loader is DEAD — see memory `module-loader-disabled`). Bump the cache-bust.

## 3. Verify (a gate isn't done until this passes)
- `node --check public/js/<gate>.js` → clean.
- Confirm served: `curl -s http://127.0.0.1:3000/` greps the new copy + script ref; `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:3000/js/<gate>.js?v=…` → 200.
- Confirm the mechanic's ids survived in served HTML.
- **Browser:** reload the route, console shows ZERO `Uncaught`, feature works, mechanic still works (e.g. real login authenticates). Hard-refresh for cache.
- **Server-touching gate (02/04/06):** changes under `server/**` go through `cd /root/dashboard_v3 && ./safe-restart.sh` (syntax-gates, snapshots, restarts, health-checks 200). Never raw `pm2 restart`.

## 4. Commit + remember
- Stage ONLY your files (don't sweep collaborator WIP): `git add <your files>` then commit small with what+why. End with the Co-Authored-By line.
- Update `dreamball-onboarding-plan.md` memory: mark the gate DONE + module name.
