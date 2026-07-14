#!/usr/bin/env node
/* audiotombstonecheck.mjs — bt0 proof: a USER delete of a placed sound must TOMBSTONE server-side,
 * so a late joiner (share/rejoin) never sees the ghost. Before the fix, audionode.remove() was
 * local-only (broadcast() was add-only) → the kinded-store kept the record and replayed it as add.
 *
 *   1. A places a sound-stone            -> late-joiner B sees it (kinded replay works)
 *   2. A deletes it via removeAndBroadcast-> A no longer has it (local removed)
 *   3. late-joiner C arrives AFTER delete -> C must NOT see it (server tombstoned, no replay)  ← the fix
 * Usage: node tools/audiotombstonecheck.mjs   (needs the dashboard on :3000)
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0;
const ck = (ok, l, x) => { console.log((ok ? '✅' : '❌') + ' ' + l + (x ? '  ' + x : '')); if (!ok) fails++; };
const TESTID = 'bt0-stone';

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
const has = (c) => c.p.evaluate((id) => !!(window.__anodes && window.__anodes.list().includes(id)), TESTID);

const A = await boot('TombA');
await sleep(2500);

// 1. A places a stone — a fresh late joiner B must see it (baseline: replay works)
const sid = await A.p.evaluate((id) => window.__anodes.place('/dropzone/test-tone.wav', { id, loop: false, volume: 0.05 }), TESTID);
ck(sid === TESTID, 'A placed a sound-stone', sid);
await sleep(1500);
const B = await boot('TombB');
let sawB = false;
for (let i = 0; i < 12; i++) { await sleep(1000); sawB = await has(B); if (sawB) break; }
ck(sawB, 'late-joiner B sees the stone before delete (replay works)');

// 2. A deletes it the way the forge trash button does — removeAndBroadcast
await A.p.evaluate((id) => window.__anodes.removeAndBroadcast(id), TESTID);
await sleep(1500);
ck(!(await has(A)), 'A removed the stone locally');

// 3. THE FIX — a late joiner AFTER the delete must NOT see it (server tombstoned it)
const C = await boot('TombC');
let sawC = false;
for (let i = 0; i < 10; i++) { await sleep(1000); sawC = await has(C); if (sawC) break; }
ck(!sawC, 'late-joiner C does NOT see the deleted stone (tombstoned, no replay)  ← bt0 fix');

for (const c of [A, B, C]) if (c.errs.length) console.log('⚠ ' + c.name + ':', c.errs.slice(0, 3).join(' | '));
await browser.close();
console.log(fails === 0 ? '\n🟢 audiotombstonecheck PASS — a deleted sound stays dead' : `\n🔴 audiotombstonecheck FAIL (${fails})`);
process.exit(fails === 0 ? 0 : 1);
