'use strict';
/* directory.js — 🧭 CN2 (rnd/COMMS-UNIFY-X10.md #2): the roster IS the directory.
 *
 * Read-only composition of the identity surfaces — agent-roster (who they are), triangle beats
 * (who is present), delegations (how they relate), and the scout fleet registry (the named
 * Mjolnir VM swarm) — into ONE view of every mind in the dojo. Resolves a triangle `from` to a
 * proven identity by name OR handle, resolves scout VM ids to their cosmic names, and surfaces
 * the genuinely UNREGISTERED names honestly rather than pretending they have identities they
 * don't.
 *
 *   GET /api/directory            -> minds + the named scout fleet + the unregistered list
 *   GET /api/directory/:name      -> one mind + its delegations
 */
const fs = require('fs');
const path = require('path');

const FRESH_MS = 90 * 1000;   // same window as triangle.js — a beat older than this is not present

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }

// pure: compose roster + beats + delegations + scouts into a directory.
function compose(roster, beats, delegations, scouts, now) {
  now = now || Date.now();
  const minds = [];
  for (const name of Object.keys(roster || {})) {
    const r = roster[name] || {};
    const beat = (beats || {})[name] || (r.handle ? (beats || {})[r.handle] : null);
    const fresh = beat && now - (beat.epoch || 0) * 1000 <= FRESH_MS;
    const dl = (delegations || []).filter((d) => d && (d.principal === name || d.agent === name));
    minds.push({
      name: name, short: 'wt1' + name.replace(/^wt1/, '').slice(0, 9),
      kind: r.kind || 'ai', class: r.class || null, role: r.role || null, glyph: r.glyph || null,
      handle: r.handle || null,
      present: !!fresh,
      presenceKind: fresh ? (beat.kind || 'unattributed') : null,
      note: (fresh && beat.note) ? beat.note : null,
      pos: (fresh && beat.pos) ? beat.pos : null,
      realm: (fresh && beat.realm) ? beat.realm : null,
      asPrincipal: dl.filter((d) => d.principal === name).length,
      asAgent: dl.filter((d) => d.agent === name).length,
    });
  }
  // the named scout fleet, resolved to presence by VM id (or lowercase cosmic name)
  const scoutList = (scouts || []).map((s) => {
    const beat = (beats || {})[s.id] || (beats || {})[String(s.name || '').toLowerCase()];
    const fresh = beat && now - (beat.epoch || 0) * 1000 <= FRESH_MS;
    return { id: s.id, name: s.name, glyph: s.glyph || '⭐', class: s.class || 'scout', role: s.role || 'scout', head: !!s.head, present: !!fresh, presenceKind: fresh ? (beat.kind || 'unattributed') : null };
  });
  // unregistered = beat names that are neither a roster name, a mind's handle, nor a scout id
  const handles = new Set();
  for (const rn in (roster || {})) { const h = roster[rn].handle; if (h) handles.add(h); }
  const scoutIds = new Set((scouts || []).map((s) => s.id));
  const unregistered = Object.keys(beats || {})
    .filter((name) => !(roster || {})[name] && !handles.has(name) && !scoutIds.has(name))
    .map((name) => { const b = beats[name]; const fresh = now - (b.epoch || 0) * 1000 <= FRESH_MS; return { name: name, present: fresh, kind: b.kind || 'unattributed', note: fresh ? (b.note || '') : '', pos: (fresh && b.pos) ? b.pos : null, realm: (fresh && b.realm) ? b.realm : null }; });

  // silent = was present within the last day but has gone stale (> FRESH_MS) — "who went quiet",
  // resolved to a cosmic name where one exists. This is the actionable list for a dying fleet.
  const DAY = 24 * 3600 * 1000;
  const labelOf = (beatName) => {
    const sc = (scouts || []).find((s) => s.id === beatName);
    if (sc) return { name: sc.name, glyph: sc.glyph || '⭐' };
    for (const rn in (roster || {})) if (roster[rn].handle === beatName) return { name: beatName, glyph: roster[rn].glyph || null };
    return { name: beatName, glyph: null };
  };
  const silent = Object.keys(beats || {}).map((name) => {
    const b = beats[name]; const age = now - (b.epoch || 0) * 1000;
    if (age > FRESH_MS && age <= DAY) { const l = labelOf(name); return { name: l.name, glyph: l.glyph, beatName: name, ageMs: age, kind: b.kind || 'unattributed' }; }
    return null;
  }).filter(Boolean);

  return { minds: minds, scouts: scoutList, unregistered: unregistered, silent: silent };
}

module.exports = function mount(app, DATA_DIR) {
  const ROSTER = path.join(DATA_DIR, 'agent-roster.json');
  const TRIANGLE = path.join(DATA_DIR, 'triangle.json');
  const DELEGATIONS = path.join(DATA_DIR, 'delegations.json');
  const SCOUTS = path.join(DATA_DIR, 'scout-roster.json');

  const roster = () => readJSON(ROSTER, {});
  const beats = () => { const t = readJSON(TRIANGLE, {}); return (t && t.beats) ? t.beats : {}; };
  const delegations = () => { const d = readJSON(DELEGATIONS, []); return Array.isArray(d) ? d : []; };
  const scouts = () => { const s = readJSON(SCOUTS, []); return Array.isArray(s) ? s : []; };

  app.get('/api/directory/:name', (req, res) => {
    const name = String(req.params.name).replace(/[^a-z0-9_-]/g, '').slice(0, 64);
    const dir = compose(roster(), beats(), delegations(), scouts(), Date.now());
    const mine = dir.minds.find((m) => m.name === name);
    if (!mine) return res.status(404).json({ error: 'no roster entry — that name has not registered' });
    res.json({ success: true, mind: mine, delegations: delegations().filter((d) => d && (d.principal === name || d.agent === name)) });
  });

  app.get('/api/directory', (req, res) => {
    const dir = compose(roster(), beats(), delegations(), scouts(), Date.now());
    res.json({ success: true, registered: dir.minds.length, scouts: dir.scouts, scoutCount: dir.scouts.length, unregistered: dir.unregistered.length, silent: dir.silent, silentCount: dir.silent.length, minds: dir.minds, unregisteredNames: dir.unregistered });
  });

  console.log('[directory] /api/directory ready — the roster is the directory (minds + scouts + unregistered)');
};

module.exports.compose = compose;
module.exports.FRESH_MS = FRESH_MS;

// self-test: node server/services/directory.js
if (require.main === module) {
  const assert = require('assert');
  const now = Date.now();
  const roster = {
    wt1aaa: { kind: 'ai', class: 'scout', role: 'QA', glyph: '🐝' },
    wt1bbb: { kind: 'human', class: null, role: 'builder', glyph: null },
  };
  const beats = {
    wt1aaa: { epoch: Math.floor(now / 1000), kind: 'agent', note: 'patrolling' },
    '7c6fc5be': { epoch: Math.floor(now / 1000) - 1000, kind: 'proxy', note: 'scout silent' },
  };
  const delegations = [{ principal: 'wt1bbb', agent: 'wt1aaa', scope: 'gate', status: 'active' }];
  const scouts = [{ id: '7c6fc5be', name: 'Perseus', glyph: '⭐', class: 'scout', role: 'scout', head: false }];
  const d = compose(roster, beats, delegations, scouts, now);
  assert.strictEqual(d.minds.length, 2, 'two registered minds');
  const a = d.minds.find((m) => m.name === 'wt1aaa');
  assert.strictEqual(a.present, true, 'fresh beat = present');
  assert.strictEqual(a.asAgent, 1, 'wt1aaa serves one delegation');
  assert.strictEqual(a.class, 'scout', 'class carried');
  const b = d.minds.find((m) => m.name === 'wt1bbb');
  assert.strictEqual(b.asPrincipal, 1, 'wt1bbb owns one delegation');
  assert.strictEqual(d.scouts.length, 1, 'one named scout');
  assert.strictEqual(d.scouts[0].name, 'Perseus', 'scout cosmic name resolved');
  assert.strictEqual(d.scouts[0].present, false, 'stale scout beat reads not-present');
  assert.strictEqual(d.unregistered.length, 0, 'the scout id is named, not unregistered');
  // handle binding: a beat name matching a mind's handle counts as THAT mind present, not unregistered
  const d2 = compose({ wt1ccc: { kind: 'ai', class: 'oracle', handle: 'alethia' } }, { alethia: { epoch: Math.floor(now / 1000), kind: 'proxy' } }, [], [], now);
  assert.strictEqual(d2.minds[0].present, true, 'beat matches by handle');
  assert.strictEqual(d2.unregistered.length, 0, 'handled beat is not unregistered');
  // silent: stale-but-recent beat resolves to a cosmic name
  const d3 = compose({}, { '7c6fc5be': { epoch: Math.floor(now / 1000) - 300, kind: 'agent' } }, [], [{ id: '7c6fc5be', name: 'Perseus', glyph: '⭐' }], now);
  assert.strictEqual(d3.silent.length, 1, 'stale-but-recent scout is silent');
  assert.strictEqual(d3.silent[0].name, 'Perseus', 'silent scout resolved to cosmic name');
  console.log('directory self-test: 12/12 OK');
}
