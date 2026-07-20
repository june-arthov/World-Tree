'use strict';
// ═══ 🌳 TREE-TRUNK — Phase 2 of the bible (/poems/bible/): ONE STREAM, EVERY DEED A LEAF ═══
//
// The trunk is the append-only story of the dojo: one frozen leaf format, one JSONL
// stream, one query surface (the Asking). Services emit leaves via record() (in-process,
// witnessed by the service name); browsers/agents tell leaves via POST (witnessed as
// 'told', or 'signed' when an IdentiKey signature over 'tree-leaf'|ts verifies — the
// same Ed25519 contract as the Binding).
//
// THE LEAF (leaf:1 — frozen; spec mirror in rnd/WORLDTREE-LEAF.md):
//   { leaf:1, when:ISO(server-stamped), who:string|null, witness:string,
//     what:{ kind:kebab-string, ref?:string, note?:string },
//     where?:{ scape?:string, p?:[x,y,z], dfa?:AddressObject } }
//
// LAWS: append-only (no edit/delete API — the tree does not forget); server stamps
// `when` (clients cannot time-travel); bounded fields everywhere; reads capped.
//
// Routes:  POST /api/tree/leaf   GET /api/tree/leaves?who=&kind=&scape=&since=&limit=
//          GET  /api/tree/rings  (counts by kind + by day — the cheap summary)
// Module:  require('./tree-trunk').record(leaf) — for sibling services (no app needed).

const fs = require('fs');
const path = require('path');

let FILE = path.join(__dirname, '..', '..', 'data', 'tree-leaves.jsonl');
const MAX_LINE = 4096;          // one leaf stays small — meshes/essays live elsewhere
const READ_CAP = 500;           // the Asking returns at most this many leaves
const TAIL_BYTES = 2 * 1024 * 1024;   // read window: the last ~2MB of story

const S = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
const KIND_RE = /^[a-z0-9][a-z0-9-]{1,39}$/;

// normalize + bound an incoming leaf; returns the frozen shape or null
function shape(raw, witness) {
  if (!raw || typeof raw !== 'object') return null;
  const w = raw.what || {};
  const kind = S(w.kind, 40);
  if (!kind || !KIND_RE.test(kind)) return null;
  const leaf = {
    leaf: 1,
    when: new Date().toISOString(),          // the server is the clock — always
    who: S(raw.who, 80) || null,
    witness: S(witness, 24) || 'told',
    what: { kind },
  };
  if (w.ref != null) leaf.what.ref = S(String(w.ref), 120);
  if (w.note != null) leaf.what.note = S(String(w.note), 200);
  const wh = raw.where;
  if (wh && typeof wh === 'object') {
    const out = {};
    if (wh.scape) out.scape = S(String(wh.scape), 40);
    if (Array.isArray(wh.p) && wh.p.length === 3) out.p = wh.p.slice(0, 3).map((n) => +(+n || 0).toFixed(3));
    if (wh.dfa && typeof wh.dfa === 'object' && wh.dfa.dfa === 1) out.dfa = wh.dfa;   // a full Dreamfield Address rides whole
    if (Object.keys(out).length) leaf.where = out;
  }
  return leaf;
}

// append one leaf (fire-and-forget safe: never throws into a caller)
function record(raw, witness) {
  try {
    const leaf = shape(raw, witness || 'service');
    if (!leaf) return null;
    const line = JSON.stringify(leaf);
    if (line.length > MAX_LINE) return null;
    fs.appendFileSync(FILE, line + '\n');
    return leaf;
  } catch (e) { return null; }
}

// read the recent story (tail window), newest first
function leaves(q) {
  q = q || {};
  let lines = [];
  try {
    const st = fs.statSync(FILE);
    const start = Math.max(0, st.size - TAIL_BYTES);
    const fd = fs.openSync(FILE, 'r');
    const buf = Buffer.alloc(st.size - start);
    fs.readSync(fd, buf, 0, buf.length, start); fs.closeSync(fd);
    lines = buf.toString('utf8').split('\n').filter(Boolean);
    if (start > 0) lines.shift();   // first line may be a torn tail
  } catch (e) { return []; }
  const out = [];
  for (let i = lines.length - 1; i >= 0 && out.length < (Math.min(+q.limit || 100, READ_CAP)); i--) {
    let l; try { l = JSON.parse(lines[i]); } catch (e) { continue; }
    if (q.kind && (!l.what || l.what.kind !== q.kind)) continue;
    if (q.who && l.who !== q.who) continue;
    if (q.scape && (!l.where || l.where.scape !== q.scape)) continue;
    if (q.since && l.when < q.since) continue;
    out.push(l);
  }
  return out;
}

module.exports = function mount(app, DATA_DIR) {
  if (DATA_DIR) FILE = path.join(DATA_DIR, 'tree-leaves.jsonl');
  const identikey = require('./identikey');
  const rate = {};   // ip -> timestamps (the doors pattern)

  app.post('/api/tree/leaf', async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 60) return res.status(429).json({ error: 'the tree grows at its own pace' });
    rate[ip].push(now);

    const b = req.body || {};
    let witness = 'told', who = b.who;
    // a signed leaf: {sig:{pub,ts,sig}} over 'tree-leaf'|ts — who becomes the PROVEN key-name
    const sg = b.sig;
    if (sg && sg.pub && sg.sig && typeof sg.ts === 'number' && Math.abs(now - sg.ts) <= 5 * 60000) {
      try { const v = await identikey.verifySig(sg.pub, 'tree-leaf', sg.ts, sg.sig); if (v.ok) { witness = 'signed'; who = v.name; } } catch (e) {}
    }
    const leaf = record({ who, what: b.what, where: b.where }, witness);
    if (!leaf) return res.status(400).json({ error: 'not a leaf (what.kind kebab-case required)' });
    res.json({ success: true, leaf });
  });

  app.get('/api/tree/leaves', (req, res) => {
    res.json({ success: true, leaves: leaves({ kind: S(req.query.kind, 40), who: S(req.query.who, 80), scape: S(req.query.scape, 40), since: S(req.query.since, 30), limit: req.query.limit }) });
  });

  app.get('/api/tree/rings', (req, res) => {
    const all = leaves({ limit: READ_CAP });
    const byKind = {}, byDay = {};
    all.forEach((l) => { byKind[l.what.kind] = (byKind[l.what.kind] || 0) + 1; const d = l.when.slice(0, 10); byDay[d] = (byDay[d] || 0) + 1; });
    res.json({ success: true, window: all.length, byKind, byDay });
  });

  console.log('[tree-trunk] 🌳 one stream, every deed a leaf — POST/GET /api/tree/leaf|leaves|rings');
};
module.exports.record = record;
module.exports.shape = shape;

// self-test: node tree-trunk.js
if (require.main === module) {
  const assert = require('assert');
  const ok = shape({ who: 'wt1abc', what: { kind: 'bud-planted', ref: 'kb-1' }, where: { scape: 'kindness', p: [1.23456, 0, -2] } }, 'test');
  assert.ok(ok && ok.leaf === 1 && ok.when, 'shapes a leaf + server clock');
  assert.strictEqual(ok.where.p[0], 1.235, 'positions rounded');
  assert.strictEqual(ok.witness, 'test', 'witness rides');
  assert.strictEqual(shape({ what: { kind: 'BAD KIND!' } }), null, 'kind must be kebab');
  assert.strictEqual(shape({ what: {} }), null, 'no kind, no leaf');
  assert.strictEqual(shape(null), null, 'null safe');
  const noted = shape({ what: { kind: 'x-y', note: 'n'.repeat(999) } });
  assert.ok(noted.what.note.length === 200, 'notes bounded');
  const dfa = shape({ what: { kind: 'placed' }, where: { dfa: { dfa: 1, anchor: 'earth' } } });
  assert.ok(dfa.where.dfa.anchor === 'earth', 'a full Address rides the leaf');
  console.log('tree-trunk self-test: 8/8 OK — the trunk holds');
}
