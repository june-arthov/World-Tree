#!/usr/bin/env node
/* audiohashcheck.mjs — CA12: the AUDIO-CONSISTENCY proof (plan 65 / plan 63 close-out).
 * Every client computes audionode.audioHash() — a deterministic, order-independent, 0.1m-quantized
 * hash of the audio WORLD (sound-stones + reverb zones). This harness proves the hashes CONVERGE:
 *   1. A places a sound-stone + a reverb zone  -> B's hash === A's hash (same world heard)
 *   2. late-joiner C arrives                   -> C's hash === A's hash (kinded replay converges)
 *   3. A moves the stone (slow-lane update)    -> all three hashes re-converge on the new world
 * Cleanup: removes the test objects from the kinded store (scape=soundgarden test ids).
 * Usage: node tools/audiohashcheck.mjs   (needs the dashboard on :3000)
 */
import puppeteer from 'puppeteer-core';
import WebSocket from 'ws';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ck = (ok, l, x) => { console.log((ok ? '✅' : '❌') + ' ' + l + (x ? '  ' + x : '')); if (!ok) fails++; };

const browser = await puppeteer.launch({
  executablePath: resolveChrome(), headless: true, protocolTimeout: 60000,
  args: HEADLESS_ARGS.concat(['--autoplay-policy=no-user-gesture-required']),
});

async function boot(name) {
  const p = await browser.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 120)));
  await p.setViewport({ width: 480, height: 360 });
  await p.evaluateOnNewDocument((nm) => {
    try { localStorage.setItem('ff_name', nm); localStorage.removeItem('vps_user'); localStorage.setItem('wt_seen_whisper_v1', '1'); } catch (e) {}
    window.requestAnimationFrame = cb => setTimeout(() => cb(performance.now()), 160);
    let _x;
    Object.defineProperty(window, 'Audionode', {
      configurable: true,
      get() { return _x; },
      set(v) {
        if (v && v.mount && !v.__w) { const m = v.mount; v.mount = function () { const i = m.apply(this, arguments); window.__anodes = i; return i; }; v.__w = true; }
        _x = v;
      },
    });
  }, name);
  await p.goto(BASE + '/soundgarden/', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await p.evaluate(() => document.getElementById('start').click());
  return { p, errs, name };
}
const hash = (c) => c.p.evaluate(() => window.__anodes ? window.__anodes.audioHash() : null);

const A = await boot('HashA');
await sleep(2500);
const B = await boot('HashB');
await sleep(10000);

// 1. A places a stone + a zone — B must converge to the identical audio world
const ids = await A.p.evaluate(() => {
  const sid = window.__anodes.place('/dropzone/test-tone.wav', { id: 'ahc-stone', loop: false, volume: 0.1 });
  const zid = window.__anodes.placeZone('cave', 12);
  return { sid, zid };
});
ck(!!ids.sid && !!ids.zid, 'A placed a sound-stone + a cave zone', JSON.stringify(ids));
let hA = null, hB = null;
for (let i = 0; i < 12; i++) { await sleep(1000); [hA, hB] = await Promise.all([hash(A), hash(B)]); if (hA && hA === hB) break; }
ck(hA && hA === hB, 'B hears the SAME audio world as A (hash converged)', hA + ' == ' + hB);

// 2. late-joiner C — the kinded replay must land C on the same hash
const C = await boot('HashC');
await sleep(10000);
let hC = null;
for (let i = 0; i < 10; i++) { await sleep(1000); hC = await hash(C); if (hC && hC === hA) break; }
ck(hC && hC === hA, 'late-joiner C converges to the same audio world', hC + ' == ' + hA);

// 3. the stone MOVES via the slow lane — everyone re-converges on the NEW world.
// (The scape's ws lives in an IIFE closure, so we drive the protocol the way a peer's release()
// does: a raw WS client in the same room sends the kinded update. That exercises the REAL
// server->client path the browsers depend on.)
const mover = await new Promise((resolve, reject) => {
  const w = new WebSocket((BASE.replace('http', 'ws')));
  w.on('message', (b) => { let d; try { d = JSON.parse(b); } catch (e) { return; }
    if (d.type === 'init') w.send(JSON.stringify({ type: 'join-room', slug: 'world-tree-worlds', playerName: 'Mover' }));
    if (d.type === 'room-joined') resolve(w); });
  w.on('open', () => w.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' })));
  w.on('error', reject); setTimeout(() => reject(new Error('mover join timeout')), 10000);
});
mover.send(JSON.stringify({ type: 'room-object-sync', action: 'update', seq: Date.now(),
  objectData: { kind: 'audionode', scape: 'soundgarden', id: 'ahc-stone', position: { x: 9, y: 0.6, z: -7 } } }));
let h2A = null, h2B = null, h2C = null;
for (let i = 0; i < 12; i++) {
  await sleep(1000);
  [h2A, h2B, h2C] = await Promise.all([hash(A), hash(B), hash(C)]);
  if (h2A && h2A === h2B && h2B === h2C && h2A !== hA) break;
}
ck(h2A && h2A !== hA, 'the move changed the world (hash moved)', hA + ' -> ' + h2A);
ck(h2A === h2B && h2B === h2C, 'ALL THREE re-converged after the move', [h2A, h2B, h2C].join(' == '));

// cleanup — remove the test stone + zone everywhere via the same raw client
mover.send(JSON.stringify({ type: 'room-object-sync', action: 'remove', seq: Date.now(), objectData: { kind: 'audionode', scape: 'soundgarden', id: 'ahc-stone' } }));
mover.send(JSON.stringify({ type: 'room-object-sync', action: 'remove', seq: Date.now(), objectData: { kind: 'audiozone', scape: 'soundgarden', id: ids.zid } }));
await sleep(1200);
mover.close();

for (const c of [A, B, C]) if (c.errs.length) console.log('⚠ ' + c.name + ':', c.errs.slice(0, 3).join(' | '));
await browser.close();
console.log(fails === 0 ? '\n🟢 audiohashcheck PASS — every dreamer hears the same world' : `\n🔴 audiohashcheck FAIL (${fails})`);
process.exit(fails === 0 ? 0 : 1);
