# ch02 — Proving Multiplayer
*One client proves it works for you. Two clients prove it works.*

## The Two-Client Pattern (the only honest MP proof)
```js
const A = await bootPage();                    // same URL, same room
const B = await bootPage();
// A acts through the real path
await A.evaluate(() => { __forge.addPrimitive('character'); });
// B polls for the arrival with a generous budget
const got = await B.evaluate(async () => {
  for (let i = 0; i < 50; i++) { await new Promise(r => setTimeout(r, 500));
    const o = __forge.editRoot.children.find(x => x.userData.bot);
    if (o) return o.userData.bot; }
  return null;
});
// A deletes through the real path; B must lose it
```
Proven today: a bot spawned on A arrived on B **with its behavior config intact** (wander/speed survived the wire), and vanished on B when A deleted it. 14/14.

## What travels vs what computes (the divergence law)
Every synced feature picks ONE of two honest designs — pick on purpose:

**A. Broadcast (owner-driven).** One client (the owner, `userData.by === myWt1`) computes motion and streams it (`MP.live`, throttled ~60ms); peers render what they receive. Use for anything random or input-driven (wander, follow, drags). The trap: if every client computes it, positions diverge silently; if the guard is wrong (`by` unset), NO client computes it and the thing freezes.

**B. Deterministic (seed-ridden).** All clients rebuild the same thing from the same seed/URL/config — no bytes travel for the motion itself (keyRelic regrow, media rebuilds, recorded clip loops). Use for anything reconstructible.

**Local-only (the third honest choice).** Some things SHOULD diverge: the greet gesture waves at *your* camera on *your* client — no wire at all. Divergence by design is a feature; divergence by accident is a bug.

**Checks**: for A — assert the owner guard exists and only one page moves the object. For B — assert identical results on both pages from the same seed. For local — assert nothing is sent (spy on the wire, or it didn't happen).

## Forced ticks (loop-independent behavior proof)
Wander/assert-motion needs the render loop, which headless throttles (ch01 §1). Drive the tick:
```js
bot.userData.bot = { mode:'wander', speed:2 };
const p0 = bot.position.clone();
for (let i = 0; i < 40; i++) { __forge.tickBots(); await sleep(16); }
assert(bot.position.distanceTo(p0) > 0.5);      // moved=1.28 today
```

## Detox — leave the room as you found it (law)
MP-synced spawns land in persistent room state. A leftover effect node from an early run **drove a uniform in three later runs** and looked like a feature bug.
- **Start**: delete every object of your kind via the REAL delete path (`select` + `deleteSel`), not raw removal — the real path broadcasts the remove.
- **End**: same. Even on failure paths (wrap cleanup in try/finally where you can).
- **Never** assert on room counts — other builders are live in these rooms right now. Assert on your object's netId and config.

## The state files (know what the room replays)
Joining clients read the room's **live snapshot** (`live-objects.json` / kinded store), NOT the full append-only `events.jsonl` — but every op appends to the log, and the log rotates with a fresh snapshot at its cap. Your check's add/remove pairs are replayed as history at compaction time — another reason the delete must be real and broadcast.
