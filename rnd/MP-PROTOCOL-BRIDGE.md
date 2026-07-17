# MP Protocol Bridge — one wire, two engines (VR-MP-port)

> Goal: port our TESTED VR multiplayer into DingDong's scapes (ballroomxr, dingaverse, dongiverse). Our r128
> IIFE libs can't drop into DingDong's THREE-0.184 + WebGPU SvelteKit bundle. But the MP *protocol* is
> engine-agnostic. `public/farmforge/lib/mp-protocol.mjs` is that protocol as a shared ESM — imported by BOTH
> our r128 scapes (via net.js, byte-parity enforced by `test/mp-protocol.test.js`) and DingDong's Svelte
> scapes. Same wire → same rooms → **cross-app presence** (walk /ballroom → /dingaverse, still see each other).

## What's shared vs per-engine
- **Shared (this module):** the WS message contract — `buildAuth / buildJoin / buildMove / buildChat / parse /
  handleAuthFailed / wsUrl`. Pure JSON, no THREE. One source of truth = no field-name divergence (the
  2026-06-26 invisible-peers class of bug can't recur across apps).
- **Per-engine (each app renders its own):** the avatar rig — peer bodies/hands. Our r128 uses `avatar.js`;
  DingDong renders peers in THREE 0.184/WebGPU from the same normalized `parse()` data.
- **Server:** unchanged — `server/ws/handler.js` already speaks this. DingDong just connects to our WS.

## Wiring a DingDong Svelte scape (for MERLIN — desktop side, needs a rebuild)
In e.g. `src/lib/multiplayer.svelte.ts` (replace the hardcoded-localhost socket with our protocol):
```ts
import * as MP from '/farmforge/lib/mp-protocol.mjs';   // served static from the VPS

const ws = new WebSocket(MP.wsUrl());                    // same-origin: wss://dreamballz.com
ws.onopen = () => ws.send(JSON.stringify(MP.buildAuth(localStorage.getItem('vps_token'))));
ws.onmessage = (ev) => {
  const d = JSON.parse(ev.data);
  if (MP.handleAuthFailed(d, connect)) return;          // guest-retry for stale tokens
  const n = MP.parse(d);                                 // NORMALIZED — never read raw fields
  if (n.kind === 'init')   ws.send(JSON.stringify(MP.buildJoin('world-tree-worlds', myName)));
  else if (n.kind === 'joined') { myId = n.self; n.players.forEach(spawnPeer); }
  else if (n.kind === 'join')   spawnPeer(n);            // render peer in YOUR THREE 0.184
  else if (n.kind === 'leave')  removePeer(n.id);
  else if (n.kind === 'move' && n.id !== myId) movePeer(n.id, n.position, n.rotation, n.animState, n.xr);
};
// per frame, ~every 60ms:
ws.send(JSON.stringify(MP.buildMove({ position, rotation, animState: 'dingaverse', xr })));
```
- **Room:** join a `world-tree*` room (e.g. `world-tree-worlds`) — guest-allowed (handler.js:274), so friends
  without accounts join. **animState** = the per-scene tag (`'dingaverse'`, `'ballroomxr'`…): peers with the
  same animState see each other; different scapes in the same room stay filtered. Cross-app presence = share a
  room, distinguish by animState.
- **VR:** DingDong keeps its own WebXR (0.184). Put controller/hand offsets into `buildMove`'s `xr` field
  (free-form) exactly as our scapes do (`xr.p` pitch, `xr.h` hand positions) so peer hands render everywhere.
- **The avatar rig** is the only real work: render a peer body+head+hands from `move` data in THREE 0.184.
  (Our `avatar.js` is the r128 reference to translate — makePeer + interpPeer.)

## Rollout
1. mp-protocol.mjs shipped + byte-parity with net.js proven (`npm test`). ✅
2. MERLIN wires ONE scape (dingaverse) to it + a minimal 0.184 peer rig → rebuild → 2-client verify.
3. Once proven, the other scapes follow. Then a peer in /ballroom (r128) and a peer in /dingaverse (0.184)
   see each other — one tree, many engines.

Bounds: mp-protocol.mjs lives in our lane (`public/`); the Svelte wiring + rebuild is Merlin's app (coordinate,
don't edit blind). No THREE in the shared module. Keep net.js ↔ mp-protocol.mjs in lockstep (the test guards it).
