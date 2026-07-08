#!/usr/bin/env node
/* objectcheck.mjs — the CO-ACTION protocol harness (plan 65 CA0). Raw WS clients (no browser —
 * ownership is protocol truth) exercise the pen-holder law end to end:
 *   1. A requests an object -> GRANT broadcast (owner = A)
 *   2. B requests the same  -> DENY (to B only, names the owner)
 *   3. A releases           -> RELEASE broadcast; B re-requests -> GRANT
 *   4. C grabs another object then DISCONNECTS -> auto-release broadcast (dropped pens roll free)
 * Usage: node tools/objectcheck.mjs   (BASE ws://127.0.0.1:3000, room world-tree-worlds)
 */
import WebSocket from 'ws';

const WS_URL = process.env.WS_URL || 'ws://127.0.0.1:3000';
const ROOM = 'world-tree-worlds';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function client(name) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL);
    const c = { name, ws, msgs: [], id: null };
    ws.on('message', (b) => {
      let d; try { d = JSON.parse(b); } catch (e) { return; }
      c.msgs.push(d);
      if (d.type === 'init') ws.send(JSON.stringify({ type: 'join-room', slug: ROOM, playerName: name }));
      if (d.type === 'room-joined') { c.id = d.yourId; resolve(c); }
    });
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' })));
    ws.on('error', reject);
    setTimeout(() => reject(new Error(name + ' join timeout')), 10000);
  });
}
const own = (c, action, id) => c.ws.send(JSON.stringify({ type: 'object-own', action, id }));
const seen = (c, pred) => c.msgs.filter(m => m.type === 'object-own').some(pred);
async function until(c, pred, ms = 5000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { if (seen(c, pred)) return true; await sleep(150); }
  return false;
}

let fails = 0;
const ck = (ok, l, x) => { console.log((ok ? '✅' : '❌') + ' ' + l + (x ? '  ' + x : '')); if (!ok) fails++; };

const A = await client('OwnA'); const B = await client('OwnB'); const C = await client('OwnC');
console.log('3 clients in', ROOM);

// 1. grant
own(A, 'request', 'lantern-1');
ck(await until(B, m => m.action === 'grant' && m.id === 'lantern-1' && m.owner === A.id), 'A grabs the lantern — GRANT broadcast reaches B (owner=A)');

// 2. deny
own(B, 'request', 'lantern-1');
ck(await until(B, m => m.action === 'deny' && m.id === 'lantern-1' && m.owner === A.id), 'B tries to take it — DENY names the holder');
ck(!seen(A, m => m.action === 'grant' && m.id === 'lantern-1' && m.owner === B.id), 'no false grant to B');

// 3. release -> re-grant
own(A, 'release', 'lantern-1');
ck(await until(B, m => m.action === 'release' && m.id === 'lantern-1'), 'A releases — RELEASE broadcast');
own(B, 'request', 'lantern-1');
ck(await until(A, m => m.action === 'grant' && m.id === 'lantern-1' && m.owner === B.id), 'B grabs the freed lantern — GRANT (owner=B)');

// 4. disconnect auto-release
own(C, 'request', 'gate-9');
await until(A, m => m.action === 'grant' && m.id === 'gate-9');
C.ws.close();
ck(await until(A, m => m.action === 'release' && m.id === 'gate-9' && m.was === C.id, 8000), "C disconnects while holding — the pen rolls free (auto-release broadcast)");

// 5. CA4 HANDOFF — B (holding lantern-1) offers to A; C cannot steal the offer; A accepts -> owner flips, never free
own(B, 'request', 'lantern-1');   // B may still hold from step 3; idempotent re-grant
await until(B, m => m.action === 'grant' && m.id === 'lantern-1' && m.owner === B.id);
B.ws.send(JSON.stringify({ type: 'object-own', action: 'offer', id: 'lantern-1', to: A.id }));
ck(await until(A, m => m.action === 'offer' && m.id === 'lantern-1' && m.to === A.id), 'B offers the lantern to A — OFFER reaches A');
const D = await client('OwnD');
D.ws.send(JSON.stringify({ type: 'object-own', action: 'accept', id: 'lantern-1' }));
ck(await until(D, m => m.action === 'deny' && m.id === 'lantern-1'), "D tries to snatch the offer — DENIED (not the offered-to)");
A.ws.send(JSON.stringify({ type: 'object-own', action: 'accept', id: 'lantern-1' }));
ck(await until(B, m => m.action === 'grant' && m.id === 'lantern-1' && m.owner === A.id && m.handoff && m.from === B.id), 'A accepts — HANDOFF grant (owner flips B->A, from named, never free)');
D.ws.close();

// 6. SCAPE-SWITCH LEAK (the worst bug the hunt found) — A holds an object, join-rooms AWAY without
// disconnecting; the pen must free so the next dreamer can grab it (was stuck owned forever).
own(A, 'request', 'switch-obj');
await until(A, m => m.action === 'grant' && m.id === 'switch-obj');
A.ws.send(JSON.stringify({ type: 'join-room', slug: 'world-tree-dojo', playerName: 'OwnA' }));   // switch away
await sleep(700);
own(B, 'request', 'switch-obj');   // B is still in world-tree-worlds where A left the object
ck(await until(B, m => m.action === 'grant' && m.id === 'switch-obj' && m.owner === B.id, 5000), 'A switches scapes holding an object -> the pen frees for B (no cross-room leak)');

A.ws.close(); B.ws.close();
console.log(fails === 0 ? '\n🟢 objectcheck PASS — the pen-holder law holds' : `\n🔴 objectcheck FAIL (${fails})`);
process.exit(fails === 0 ? 0 : 1);
