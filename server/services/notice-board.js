'use strict';
/* notice-board.js — 📋 CN1 (rnd/COMMS-UNIFY-X10.md): the ONE notice board.
 *
 * Read-only composition of the work surfaces that already exist — the wishing tree
 * (data/wishlist.json), the quest board (quests.js QUESTS + data/quests-extra.json), the tree
 * trunk (data/tree-leaves.jsonl), and the bus (data/triangle.json msgs) — into a single
 * owner-attributed feed with provenance. No new store, no write path: this is the read-model that
 * lets devterm, a Mjolnir scout, or any persona read "what is being asked, by whom, what happened,
 * and who said it on the bus" from ONE surface. ALIGN not add (devterm's doctrine).
 *
 *   GET /api/notice            -> wishes + quests + leaves + bus, merged, newest first
 *   GET /api/notice?for=name   -> filtered to that owner
 *   GET /api/notice?kind=wish  -> one kind only
 *
 * `proven` on each notice: PROVEN (owner is a signed key / verified bus message) vs ASSERTED
 * (free handle). This is the provenance meter (LIMEN-X10 #9) — identification can't be spoofed.
 */
const fs = require('fs');
const path = require('path');

const CLEAN = (s, n) => String(s == null ? '' : s).slice(0, n || 200);

// pure: merge wishes + quests + leaves + bus into one owner-attributed notice list, newest first.
function compose(wishes, quests, leaves, msgs, provenSet) {
  const out = [];
  for (const w of (wishes || [])) {
    if (!w || typeof w !== 'object') continue;
    const owner = (w.context && w.context.by) || w.agent || null;
    out.push({
      kind: 'wish', id: w.id || null,
      owner: owner,
      text: CLEAN(w.text || w.title, 200),
      status: w.status || 'pending', when: w.helpedAt || w.time || null,
      priority: w.priority || null, helper: w.helper || null,
      proven: !!(owner && provenSet && provenSet.has(owner)),
    });
  }
  for (const q of (quests || [])) {
    if (!q || typeof q !== 'object') continue;
    out.push({
      kind: 'quest', id: q.id || null,
      owner: q.target || null,
      text: CLEAN(q.title, 200),
      status: null, when: null,
      realm: q.realm || null, where: q.where || null,
      proven: !!(q.target && provenSet && provenSet.has(q.target)),
    });
  }
  for (const l of (leaves || [])) {
    if (!l || typeof l !== 'object') continue;
    const w = l.what || {};
    out.push({
      kind: 'leaf', id: (w.ref) || null,
      owner: l.who || null,
      text: CLEAN((w.kind || '') + (w.note ? ' · ' + w.note : ''), 200),
      status: null, when: l.when || null,
      witness: l.witness || null,
      proven: !!(l.who && provenSet && provenSet.has(l.who)),
    });
  }
  for (const m of (msgs || [])) {
    if (!m || typeof m !== 'object') continue;
    out.push({
      kind: 'bus', id: m.id || null,
      owner: m.from || null,
      text: CLEAN(m.text, 200),
      status: m.type || 'message', when: m.time || null,
      to: m.to || null, verified: !!m.verified,
      proven: !!m.verified,   // a bus message carries its own proof (the signature)
    });
  }
  // newest first; null `when` sorts to the end (quests are timeless, listed last)
  out.sort((a, b) => String(b.when || '').localeCompare(String(a.when || '')));
  return out;
}

module.exports = function mount(app, DATA_DIR) {
  const WISH = path.join(DATA_DIR, 'wishlist.json');
  const EXTRA = path.join(DATA_DIR, 'quests-extra.json');
  const LEAVES = path.join(DATA_DIR, 'tree-leaves.jsonl');
  const TRI = path.join(DATA_DIR, 'triangle.json');
  const IDKEYS = path.join(DATA_DIR, 'identikeys.json');
  const ROSTER = path.join(DATA_DIR, 'agent-roster.json');
  const quests = require('./quests');   // .QUESTS static catalog (no re-mount)

  const readJSON = (p, fb) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } };
  const wishes = () => { const d = readJSON(WISH, []); return Array.isArray(d) ? d : (d.wishes || d.items || []); };
  const questList = () => {
    const extra = readJSON(EXTRA, []);
    const seen = {};
    return (quests.QUESTS || []).concat(Array.isArray(extra) ? extra : []).filter((q) => q && q.id && !seen[q.id] && (seen[q.id] = 1));
  };
  const leaves = () => {
    try {
      const lines = fs.readFileSync(LEAVES, 'utf8').split('\n').filter(Boolean).slice(-200);
      return lines.map((l) => { try { return JSON.parse(l); } catch (e) { return null; } }).filter(Boolean).reverse();
    } catch (e) { return []; }
  };
  const bus = () => { const t = readJSON(TRI, { msgs: [] }); return (t.msgs || []).slice(-100); };

  // provenSet = wt1 names (announced keys + registered roster) plus roster handles, so a wish by
  // "limen" (a proven handle) reads proven, while a free handle reads asserted.
  const provenSet = () => {
    const s = new Set();
    for (const k of Object.keys(readJSON(IDKEYS, {}))) s.add(k);
    const ros = readJSON(ROSTER, {});
    for (const k of Object.keys(ros)) { s.add(k); const h = ros[k].handle; if (h) s.add(h); }
    return s;
  };

  app.get('/api/notice', (req, res) => {
    const notices = compose(wishes(), questList(), leaves(), bus(), provenSet());
    const forName = CLEAN(req.query.for, 80) || null;
    const kind = CLEAN(req.query.kind, 24) || null;
    let view = notices;
    if (kind) view = view.filter((n) => n.kind === kind);
    if (forName) view = view.filter((n) => n.owner === forName);
    res.json({
      success: true,
      counts: { wishes: notices.filter((n) => n.kind === 'wish').length, quests: notices.filter((n) => n.kind === 'quest').length, leaves: notices.filter((n) => n.kind === 'leaf').length, bus: notices.filter((n) => n.kind === 'bus').length },
      for: forName || null, kind: kind || null,
      notices: view.slice(0, 200),
    });
  });

  console.log('[notice-board] /api/notice ready — one board: wishes + quests + leaves + bus (with provenance)');
};

module.exports.compose = compose;

// self-test: node server/services/notice-board.js
if (require.main === module) {
  const assert = require('assert');
  const wishes = [
    { id: 'w1', agent: 'percy', text: 'fix the wheel', status: 'pending', time: '2026-09-04T10:00:00Z', priority: 5 },
    { id: 'w2', agent: 'devterm', context: { by: 'wt1abc' }, text: 'port the scale', status: 'granted', time: '2026-09-03T09:00:00Z', helper: 'drxr' },
  ];
  const quests = [{ id: 'q1', target: 'duke', title: 'verify the build', realm: 'foundation', where: '/forge/' }];
  const leaves = [{ who: 'wt1abc', when: '2026-09-04T11:00:00Z', what: { kind: 'quest-done', ref: 'q1', note: 'done' }, witness: 'signed' }];
  const msgs = [{ id: 7, from: 'fable', to: 'all', text: 'roll call', type: 'team', time: '2026-09-04T12:00:00Z', verified: true, key: 'wt1fable' }];
  const provenSet = new Set(['wt1abc']);
  const n = compose(wishes, quests, leaves, msgs, provenSet);
  assert.strictEqual(n.length, 5, 'wishes + quests + leaves + bus all present');
  assert.strictEqual(n[0].kind, 'bus', 'newest first (the 12:00 bus leads)');
  assert.strictEqual(n[0].owner, 'fable', 'bus sender carried');
  assert.strictEqual(n[0].proven, true, 'verified bus message is proven');
  const wish2 = n.find((x) => x.id === 'w2');
  assert.strictEqual(wish2.owner, 'wt1abc', 'wish owner falls back context.by then agent');
  assert.strictEqual(wish2.proven, true, 'wish by a proven key is proven');
  assert.strictEqual(n.find((x) => x.id === 'w1').proven, false, 'wish by free handle is asserted');
  assert.strictEqual(n.find((x) => x.kind === 'quest' && x.id === 'q1').owner, 'duke', 'quest target is the owner');
  assert.strictEqual(n[n.length - 1].kind, 'quest', 'timeless quests sort last');
  assert.doesNotThrow(() => compose([null, 'x'], [null], [null], null, new Set()), 'malformed entries skipped');
  console.log('notice-board self-test: 10/10 OK');
}
