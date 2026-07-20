#!/usr/bin/env node
/* rollback.mjs — Scene Ledger Layer 4: reconstruct/repair an EARLIER state of a scene, NON-destructively.
 * (bd dashboard_v3-2y5, rnd/SCENE-LEDGER-PLAN.md.)
 *
 *   node tools/rollback.mjs <slug> --list                 show checkpoints + the log's extent
 *   node tools/rollback.mjs <slug> <target> [--by <id>] [--dry]
 *       target =  <label>   a checkpoint label (a type:'checkpoint' marker in the log)
 *                 #<N>      keep the first N log entries
 *                 @<ms>     keep entries with ts <= <ms> (epoch millis)
 *
 * How: replay the snapshot + events UP TO the target through kinded-store.apply → the map at that
 * point → write it back as the live kinded-objects.json, and APPEND a type:'rollback' marker. Forward
 * history is preserved (the rollback is itself a new event — you can roll forward again). Owner-gated
 * by shell access (this is a deliberate recovery tool). Restart the server (or the room reloads on
 * next access) to see it live. --dry previews without writing.
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ks = require('../server/ws/kinded-store.js');
const evlog = require('../server/ws/eventlog.js');

const ROOMS = path.resolve(process.cwd(), 'game-workspace/rooms');
const argv = process.argv.slice(2);
const slug = argv[0];
const target = argv.find((a, i) => i > 0 && !a.startsWith('--'));
const list = argv.includes('--list');
const dry = argv.includes('--dry');
const by = (function () { const i = argv.indexOf('--by'); return i >= 0 ? argv[i + 1] : 'owner'; })();

if (!slug || (!list && !target)) {
  console.log('usage: node tools/rollback.mjs <slug> --list');
  console.log('       node tools/rollback.mjs <slug> <checkpoint-label | #N | @ts> [--by id] [--dry]');
  process.exit(2);
}
const roomDir = path.join(ROOMS, slug);
const logP = path.join(roomDir, 'events.jsonl');
if (!fs.existsSync(logP)) { console.log('🔴 no event log for', slug); process.exit(1); }
const entries = fs.readFileSync(logP, 'utf8').trim().split('\n').filter(Boolean)
  .map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);

if (list) {
  const cps = entries.map((e, i) => ({ e, i })).filter((x) => x.e.type === 'checkpoint');
  const t0 = entries[0] && entries[0].ts, t1 = entries[entries.length - 1] && entries[entries.length - 1].ts;
  console.log('📜', slug, '—', entries.length, 'entries', t0 && t1 ? '(' + Math.round((t1 - t0) / 60000) + 'min span)' : '');
  if (!cps.length) console.log('   (no checkpoints — use #N or @ts as the target)');
  cps.forEach((x) => console.log('   🏁 #' + (x.i + 1), (x.e.data && x.e.data.label) || '(unlabeled)', '· ts', x.e.ts, '· by', x.e.from || '?'));
  process.exit(0);
}

// resolve the target → a cut index (keep entries[0..cut] inclusive)
let cut = -1, how = '';
if (target.startsWith('#')) { const n = parseInt(target.slice(1), 10); if (!(n > 0)) { console.log('bad #N'); process.exit(2); } cut = Math.min(n, entries.length) - 1; how = 'first ' + (cut + 1) + ' entries'; }
else if (target.startsWith('@')) { const ts = parseInt(target.slice(1), 10); if (!(ts > 0)) { console.log('bad @ts'); process.exit(2); } for (let i = 0; i < entries.length; i++) { if (entries[i].ts <= ts) cut = i; } how = 'entries up to ts ' + ts; }
else { for (let i = 0; i < entries.length; i++) { if (entries[i].type === 'checkpoint' && entries[i].data && entries[i].data.label === target) cut = i; } how = 'checkpoint "' + target + '"'; }
if (cut < 0) { console.log('🔴 target not found:', target, '(try --list)'); process.exit(1); }

const kept = entries.slice(0, cut + 1);
const map = evlog.replayKinded(kept, ks.apply);
const livingOf = (m) => Object.entries(m).filter(([, v]) => v && !v._dead);
const before = livingOf(evlog.replayKinded(entries, ks.apply)).length;
const after = livingOf(map).length;
console.log('↩️  rollback', slug, '→', how, '(entry', (cut + 1) + '/' + entries.length + ')');
console.log('   living objects:', before, '(now) →', after, '(at target)');

if (dry) { console.log('   --dry: no changes written.'); process.exit(0); }

// write the reconstructed map back as the live snapshot
const koPath = path.join(roomDir, 'kinded-objects.json');
try {
  const tmp = koPath + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(map, null, 0));
  fs.renameSync(tmp, koPath);
} catch (e) { console.log('🔴 could not write kinded-objects.json:', e.message); process.exit(1); }

// append a non-destructive rollback marker (forward history preserved)
const lastLam = entries.reduce((m, e) => Math.max(m, e.lam || 0), 0);
const marker = { ts: Date.now(), lam: lastLam + 1, type: 'rollback', from: by,
  data: { to: target, how: how, keptEntries: kept.length, totalEntries: entries.length, livingBefore: before, livingAfter: after } };
try { fs.appendFileSync(logP, JSON.stringify(marker) + '\n'); } catch (e) { /* non-fatal audit */ }
console.log('✅ rolled back — kinded-objects.json rewritten + rollback marker appended (non-destructive).');
console.log('   Restart the server (or the room reloads on next access) to apply it live.');
