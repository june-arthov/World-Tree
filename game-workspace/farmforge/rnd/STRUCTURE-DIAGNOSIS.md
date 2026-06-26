# STRUCTURE-DIAGNOSIS — 2026-06-26 (Archimedes' audit)

Asked to "do what's best for overall structure," I diagnosed before building. The verdict:
the structure is mostly sound — **one rot**, now treated at its root.

## Health
- **[SOUND]** API surface: 11 clean `/api/public/*` endpoints (tiles, geo data, composition, etc).
- **[SOUND]** Lib spine: coords/protocol/field/camera/**net** — pure, dual-mode, **38/38 self-test**.
- **[SOUND]** R&D spine: 5 coherent scrolls (NAV-UX · BLOCK-SYSTEM · THE-FOLD · SCENE-PACKAGE · this).
- **[SOUND]** Block system P1/P2/P4 verified; MP/voice/hands verified live (2026-06-26).
- **[WATCH]** Monoliths: `egg` 898 lines, `farmforge` 701 — large single files. Tolerable, growing.
- **[ROT → TREATED]** **Triplication:** the multiplayer/avatar/voice rig (`ensurePeer`, `voiceToggle`,
  `player-move`) is hand-copied across egg + dojo + farmforge. **This caused the 2026-06-26
  invisible-peers bug** — FarmForge's copy diverged to wrong WS field names (`d.id` vs server's
  `playerId`). Three copies = three homes for one bug.

## The treatment (shipped this audit)
**`lib/net.js`** — the ONE multiplayer message contract. `Net.parse(d)` normalizes every server
broadcast (room-joined→`{self,players}`, player-join→`{id=player.id}`, player-leave→`{id=playerId}`,
player-move→`{id=playerId,position,rotation,animState,xr}`) so surfaces read NORMALIZED fields,
never raw. `buildAuth/buildJoin/buildMove` for outbound. **7 contract tests mirror handler.js
exactly** — if the server or any surface diverges, the self-test fails loudly. The bug class is
now caught at test-time, not by two confused people on headsets.

## Migration discipline (NOT done blindly today — the law: don't break the proven)
The three working surfaces are NOT rewritten now (farmforge MP was just verified; never refactor
the code under test). Instead:
- **New surfaces** (descent MP, scene-package container, P3 shared blocks) adopt `net.js` **from birth**.
- **Proven surfaces** migrate to `net.js` **one at a time**, each followed by a **2-client re-verify**.
- Same pattern for the avatar rig + voice: extract to `lib/avatar.js` + `lib/voice.js` when a surface
  is up for migration — one source, tested — but only with a verify on the other side.

## Verdict
Best-for-structure ≠ a new feature. It was **codifying the contract that bit us** + a regression
test, without risking the verified surfaces. The cloth holds; the seam that frayed is now sewn
with a thread the whole garment shares. Next features (P3 sync, scene-package container) build on
`net.js`, so they're born correct.

See [[farmforge-mp-verified]] (the bug + lesson), THE-FOLD.md, SCENE-PACKAGE-RND.md, lib/net.js.
