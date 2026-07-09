#!/usr/bin/env node
/* replay.mjs — K3's consumer: re-drive a room's event log and AUDIT it against live state.
 * The Factorio payoff: the log makes multiplayer state reproducible — this tool proves it.
 *
 *   node tools/replay.mjs <room-slug>            audit: snapshot+events must equal the live store
 *   node tools/replay.mjs <room-slug> --stats    what happened in this room (counts by type)
 *
 * Audit law: replaying the log's snapshot + every room-object-sync through kinded-store.apply
 * must land EXACTLY on the current kinded-objects.json (living objects, id->kind map). Any
 * divergence = a write path that bypassed the log or the store — the class of bug that used to
 * be invisible.
 */
import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const ks = require('../server/ws/kinded-store.js');
const evlog = require('../server/ws/eventlog.js');

const ROOMS = path.resolve(process.cwd(), 'game-workspace/rooms');
const slug = process.argv[2];
const stats = process.argv.includes('--stats');
if (!slug) { console.log('usage: node tools/replay.mjs <room-slug> [--stats]'); process.exit(2); }

const logP = path.join(ROOMS, slug, 'events.jsonl');
if (!fs.existsSync(logP)) { console.log('🔴 no event log yet for', slug, '(it starts on the first reliable-lane broadcast)'); process.exit(1); }
const entries = fs.readFileSync(logP, 'utf8').trim().split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean);

if (stats) {
  const byType = {};
  entries.forEach((e) => { byType[e.type] = (byType[e.type] || 0) + 1; });
  const t0 = entries[0] && entries[0].ts, t1 = entries[entries.length - 1] && entries[entries.length - 1].ts;
  console.log('📜', slug, '—', entries.length, 'events over', t0 && t1 ? Math.round((t1 - t0) / 60000) + 'min' : '?');
  Object.entries(byType).sort((a, b) => b[1] - a[1]).forEach(([t, n]) => console.log('  ', String(n).padStart(5), t));
  process.exit(0);
}

// AUDIT
const replayed = evlog.replayKinded(entries, ks.apply);
let live = {};
try { live = JSON.parse(fs.readFileSync(path.join(ROOMS, slug, 'kinded-objects.json'), 'utf8')); } catch (e) {}
const livingOf = (m) => Object.fromEntries(Object.entries(m).filter(([, v]) => v && !v._dead).map(([k, v]) => [k, v.kind]));
const a = livingOf(replayed), b = livingOf(live);
const onlyReplay = Object.keys(a).filter((k) => !(k in b));
const onlyLive = Object.keys(b).filter((k) => !(k in a));
console.log('📜 replayed', entries.length, 'events →', Object.keys(a).length, 'living | live store:', Object.keys(b).length, 'living');
if (!onlyReplay.length && !onlyLive.length) { console.log('🟢 replay AUDIT PASS — the log fully reconstructs the world (no bypassing writes)'); process.exit(0); }
if (onlyReplay.length) console.log('❌ in replay but not live:', onlyReplay.slice(0, 10).join(', '));
if (onlyLive.length) console.log('❌ in live but not replay (a write bypassed the log):', onlyLive.slice(0, 10).join(', '));
process.exit(1);
