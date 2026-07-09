'use strict';
/* eventlog.js — K3: ONE append-only event log per room, many consumers (plan-61 event-log,
 * replay/CRDT-audit, Scape Minutes, session recording — all THIS file). From
 * rnd/FUTURE-ARCHITECTURE-UTOPIA.md (Factorio lesson: reproducibility is the netcode superpower —
 * an input log turns every "saw it once" bug into a test).
 *
 * Design (bounded by construction):
 * - JSONL at game-workspace/rooms/<slug>/events.jsonl; one line = {ts, lam, type, from, data}.
 * - lam = per-room Lamport counter (monotonic within a process run; replay orders by file order,
 *   which IS arrival order — the same authority the kinded store uses).
 * - The HOT pose lane (player-move) and voice signaling are NEVER logged — this is the reliable
 *   lane's audit, not a firehose. Caller passes the exclusion set.
 * - First line of a fresh log is a SNAPSHOT of the room's kinded store, so replay-from-file
 *   reconstructs absolute state (snapshot + events = now).
 * - Rotation: past MAX_BYTES the log rolls to events.1.jsonl (one generation kept) and a fresh
 *   snapshot line starts the new file. Append is async fire-and-forget — never blocks a message.
 */
const fs = require('fs');
const path = require('path');

const MAX_BYTES = 4 * 1024 * 1024;   // ~4MB per room before rotation
const MAX_DATA = 4096;               // per-entry payload cap (defensive)

const _lam = Object.create(null);    // slug -> counter
const _known = Object.create(null);  // slug -> true once snapshot ensured this run

function logPath(roomsDir, slug) { return path.join(roomsDir, slug, 'events.jsonl'); }

function ensureSnapshot(roomsDir, slug) {
  const p = logPath(roomsDir, slug);
  if (_known[slug] && fs.existsSync(p)) return;
  _known[slug] = true;
  if (fs.existsSync(p)) return;   // continuing an existing log
  let snap = {};
  try { snap = JSON.parse(fs.readFileSync(path.join(roomsDir, slug, 'kinded-objects.json'), 'utf8')); } catch (e) { /* fresh room */ }
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, JSON.stringify({ ts: Date.now(), lam: 0, type: 'snapshot', data: snap }) + '\n');
  } catch (e) { /* non-fatal — log is an audit, never a gate */ }
}

function append(roomsDir, slug, type, from, data) {
  if (!slug || !type) return false;
  try {
    ensureSnapshot(roomsDir, slug);
    const p = logPath(roomsDir, slug);
    let payload = data;
    try { const s = JSON.stringify(data || null); payload = (s && s.length > MAX_DATA) ? { _trunc: true, head: s.slice(0, 200) } : (data || null); } catch (e) { payload = null; }
    const entry = { ts: Date.now(), lam: (_lam[slug] = (_lam[slug] || 0) + 1), type, from: from || null, data: payload };
    fs.appendFile(p, JSON.stringify(entry) + '\n', () => {});
    // rotation check (cheap stat, occasional)
    if (entry.lam % 50 === 0) {
      fs.stat(p, (err, st) => {
        if (err || st.size < MAX_BYTES) return;
        try {
          fs.renameSync(p, p.replace('events.jsonl', 'events.1.jsonl'));
          delete _known[slug];   // next append lays a fresh snapshot
        } catch (e) { /* non-fatal */ }
      });
    }
    return true;
  } catch (e) { return false; }
}

// pure: replay kinded events over a snapshot -> final living map (the CRDT audit core).
// entries = parsed JSONL lines; applyFn = kinded-store.apply.
function replayKinded(entries, applyFn) {
  let map = Object.create(null);
  for (const e of entries || []) {
    if (!e) continue;
    if (e.type === 'snapshot') { map = Object.assign(Object.create(null), e.data || {}); continue; }
    if (e.type === 'room-object-sync' && e.data && e.data.objectData) applyFn(map, e.data.action, e.data.objectData);
  }
  return map;
}

module.exports = { append, replayKinded, logPath, MAX_BYTES };

// self-test: node server/ws/eventlog.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'evlog-'));
  fs.mkdirSync(path.join(tmp, 'room-x'), { recursive: true });
  fs.writeFileSync(path.join(tmp, 'room-x', 'kinded-objects.json'), JSON.stringify({ w1: { id: 'w1', kind: 'wish', text: 'pre' } }));
  assert.ok(append(tmp, 'room-x', 'room-object-sync', 'p1', { action: 'add', objectData: { id: 'n1', kind: 'node' } }));
  assert.ok(append(tmp, 'room-x', 'room-object-sync', 'p1', { action: 'remove', objectData: { id: 'w1' } }));
  // wait for async appends, then replay
  setTimeout(() => {
    const lines = fs.readFileSync(logPath(tmp, 'room-x'), 'utf8').trim().split('\n').map(l => JSON.parse(l));
    assert.strictEqual(lines[0].type, 'snapshot');                     // snapshot laid first
    assert.strictEqual(lines[0].data.w1.text, 'pre');
    assert.strictEqual(lines.length, 3);
    assert.ok(lines[2].lam > lines[1].lam, 'lamport monotonic');
    const ks = require('./kinded-store');
    const final = replayKinded(lines, ks.apply);
    assert.ok(final.n1 && final.n1.kind === 'node', 'replayed add landed');
    assert.strictEqual(final.w1._dead, true, 'replayed remove tombstoned');
    const big = append(tmp, 'room-x', 'test', 'p1', { blob: 'x'.repeat(9000) });
    assert.ok(big, 'oversize payload truncated, not refused');
    console.log('eventlog self-test: 8/8 OK');
  }, 120);
}
