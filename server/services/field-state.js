// field-state.js — the ONE authoritative field snapshot (the consistency keystone).
//
// From the VR-SharedSpaces adaptation: multi-user consistency is "every viewer renders the SAME
// world." This read-model is that keystone — one GET that composes the scout fleet + the
// presence-in-space beats + the tree into a single shared state. No new store; the scout positions
// stay client-computed (deterministic formation math — the client owns that rule), but every
// viewer fetches the SAME scouts, the SAME presence, the SAME tree, and the SAME coordinate frame.
//
//   GET /api/field/state -> { meta (R, units), fleet (total/awake/head), scouts (named + present +
//                            pos), presence (who's in the field AND where), tree (recent deeds) }
const fs = require('fs');
const path = require('path');

const FRESH_MS = 90 * 1000;   // same window as triangle.js / directory.js
const R = 100;                // 1 field unit = 63.71 km (the scale doctrine — the shared anchor)

function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { return fallback; }
}

function tailLeaves(file, n) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return raw.split('\n').filter(Boolean).slice(-n)
      .map((l) => { try { return JSON.parse(l); } catch (e) { return null; } })
      .filter(Boolean);
  } catch (e) { return []; }
}

// pure: compose scouts + beats (presence-in-space) + tree leaves into one shared world state
function compose(scouts, beats, leaves, now) {
  now = now || Date.now();
  const scoutList = (scouts || []).map((s) => {
    const beat = (beats || {})[s.id] || (beats || {})[String(s.name || '').toLowerCase()];
    const fresh = beat && now - (beat.epoch || 0) * 1000 <= FRESH_MS;
    return { id: s.id, name: s.name, glyph: s.glyph || '⭐', head: !!s.head, present: !!fresh, pos: (fresh && beat.pos) ? beat.pos : null, realm: (fresh && beat.realm) ? beat.realm : 'field' };
  });
  // presence-in-space: every LIVE beat that carries a POSITION — who's in the field AND where
  const presence = Object.keys(beats || {})
    .filter((k) => { const b = beats[k]; return b && now - (b.epoch || 0) * 1000 <= FRESH_MS && b.pos; })
    .map((k) => { const b = beats[k]; return { name: k, pos: b.pos, realm: b.realm || null, kind: b.kind || 'unattributed', note: (b.note || '').slice(0, 80) }; });
  const awake = scoutList.filter((s) => s.present).length;
  const head = scoutList.find((s) => s.head) || null;
  return {
    meta: { R: R, fieldUnitsPerMeter: R / 6371000, epoch: Math.floor(now / 1000), heldBy: presence.length },
    fleet: { total: scoutList.length, awake: awake, head: head ? head.name : null },
    scouts: scoutList,
    presence: presence,
    tree: (leaves || []).map((l) => ({ id: l.id || null, who: l.who || l.name || null, kind: (l.what && l.what.kind) || null, time: l.time || null }))
  };
}

module.exports = function mount(app, DATA_DIR) {
  const SCOUTS = path.join(DATA_DIR, 'scout-roster.json');
  const TRIANGLE = path.join(DATA_DIR, 'triangle.json');
  const LEAVES = path.join(DATA_DIR, 'tree-leaves.jsonl');
  const scouts = () => { const s = readJSON(SCOUTS, []); return Array.isArray(s) ? s : []; };
  const beats = () => { const t = readJSON(TRIANGLE, {}); return (t && t.beats) ? t.beats : {}; };

  app.get('/api/field/state', (req, res) => {
    res.json(Object.assign({ success: true }, compose(scouts(), beats(), tailLeaves(LEAVES, 20), Date.now())));
  });

  console.log('[field-state] /api/field/state ready — the one authoritative field snapshot');
};

module.exports.compose = compose;
module.exports.FRESH_MS = FRESH_MS;

// self-test: node server/services/field-state.js
if (require.main === module) {
  const assert = require('assert');
  const now = Date.now();
  const scouts = [
    { id: 'a1', name: 'Perseus', glyph: '⭐', head: false },
    { id: 'a2', name: 'Ava', glyph: '👑', head: true },
  ];
  const beats = {
    a1: { epoch: Math.floor(now / 1000), kind: 'agent', pos: [10, 20, 30], realm: 'field' },
    a2: { epoch: Math.floor(now / 1000) - 1000, kind: 'proxy', pos: [0, 0, 0], realm: 'field' }, // stale
    someuser: { epoch: Math.floor(now / 1000), kind: 'agent', pos: [1, 2, 3], realm: 'dojo' },
  };
  const leaves = [{ id: 'l1', who: 'limen', what: { kind: 'bus-said' }, time: '2026' }];
  const s = compose(scouts, beats, leaves, now);
  assert.strictEqual(s.fleet.total, 2, 'two scouts');
  assert.strictEqual(s.fleet.awake, 1, 'one awake (a2 stale)');
  assert.strictEqual(s.fleet.head, 'Ava', 'head is Ava');
  assert.strictEqual(s.scouts[0].pos[0], 10, 'scout pos surfaced');
  assert.strictEqual(s.presence.length, 2, 'two positioned live beats (a1 + someuser)');
  assert.strictEqual(s.meta.R, 100, 'coordinate frame');
  assert.strictEqual(s.meta.heldBy, 2, 'held by two live positioned presence');
  assert.strictEqual(s.tree[0].who, 'limen', 'tree leaf');
  console.log('field-state self-test: 8/8 OK');
}
