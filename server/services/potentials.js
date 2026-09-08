'use strict';
// ═══ 🔮 POTENTIAL FINDER — "which wish is worth building next?" ═══
//
// Reads the wishing tree + the trunk's deeds and fuses them into one ranked "High
// Potentials" list. Distinct from heat (urgency): potential = traction + substance.
//   potential(w)  = heat·1 + votes·4 + traction·12 + memory·10  (seed → ×0.5)
//   deeds(w)      = trunk-leaves that reference THIS wish's id (planted/granted/baton)
//   final         = potential + deeds·5
//
// The score lives in lib/classify.js (potential()) so every wish already carries it
// after enrich(); this service layers on the trunk-deeds signal classify can't see,
// then returns the ranked list WITH a per-wish `why` so the panel is transparent
// (not a magic number).
//
// Route: GET /api/potentials?limit=N&realm=<key>   (read-only, public-safe)

const fs = require('fs');
const path = require('path');
const classify = require('../lib/classify');

const DEEDS_FILE = 'tree-leaves.jsonl';
const DEEDS_TAIL_BYTES = 2 * 1024 * 1024;   // match tree-trunk's read window

// read the recent trunk story, tally leaves by WISH REF (newest window only — cheap summary).
// Deeds = how many trunk-leaves reference THIS wish (planted/granted/baton-passed), NOT how
// prolific the wish's author is — a hyper-active agent must not inflate everything it touches.
function tallyDeeds(DATA_DIR) {
  const byRef = {};
  const file = path.join(DATA_DIR, DEEDS_FILE);
  try {
    const st = fs.statSync(file);
    const start = Math.max(0, st.size - DEEDS_TAIL_BYTES);
    const fd = fs.openSync(file, 'r');
    const buf = Buffer.alloc(st.size - start);
    fs.readSync(fd, buf, 0, buf.length, start); fs.closeSync(fd);
    const lines = buf.toString('utf8').split('\n').filter(Boolean);
    for (const line of lines) {
      let l; try { l = JSON.parse(line); } catch (e) { continue; }
      if (l.what && l.what.ref) byRef[l.what.ref] = (byRef[l.what.ref] || 0) + 1;
    }
  } catch (e) { /* no leaves yet — an empty trunk */ }
  return byRef;
}

module.exports = function(app, wishlist, DATA_DIR) {
  const list = () => Array.isArray(wishlist) ? wishlist : [];

  app.get('/api/potentials', (req, res) => {
    const limit = Math.min(Math.max(+req.query.limit || 20, 1), 50);
    const realm = req.query.realm ? String(req.query.realm) : null;
    const now = Date.now();
    const byRef = tallyDeeds(DATA_DIR);

    const rows = list()
      .map((w) => {
        const e = classify.enrich(w, now);            // guarantees heat + potential + freshness
        const deeds = byRef[e.id] || 0;               // trunk-leaves that reference THIS wish
        const traction = (e.helper || e.assignedTo) ? 12 : 0;
        const memory = e.memory ? 10 : 0;
        const votes = Number(e.votes) || 0;
        const heat = Number(e.heat) || 0;
        const potential = classify.potential(e) + deeds * 5;   // seed-penalized, done/granted → 0
        // finished work has no REMAINING potential — the trunk already realized it
        if (/done|granted|complete/i.test(e.status || '')) return null;
        return {
          id: e.id, text: e.text, title: e.title, realm: e.realm, status: e.status,
          agent: e.agent, helper: e.helper || null, assignedTo: e.assignedTo || null,
          seed: !!e.seed, time: e.time,
          heat, votes, potential, deeds,
          why: {
            heat, votes, traction, memory,
            deeds,
            seedPenalty: e.seed ? '×0.5 (placeholder)' : null,
            line: [
              heat ? 'heat ' + heat : null,
              votes ? votes + ' votes' : null,
              traction ? 'a hand on it' : null,
              memory ? 'became something once' : null,
              deeds ? deeds + ' deeds' : null,
            ].filter(Boolean).join(' · ') || 'quiet seed',
          },
        };
      })
      .filter(Boolean);

    if (realm) rows.splice(0, rows.length, ...rows.filter((r) => r.realm === realm));
    rows.sort((a, b) => b.potential - a.potential || b.heat - a.heat);

    res.json({
      success: true,
      count: rows.length,
      top: rows.slice(0, limit),
      realms: classify.REALMS.map((r) => ({ key: r.key, name: r.name, glyph: r.glyph })),
      note: 'potential = heat + votes×4 + traction×12 + memory×10 + deeds×5; seeds halved; done/granted excluded',
    });
  });

  console.log('[potentials] 🔮 GET /api/potentials — heat + votes + traction + memory + deeds, ranked');
};

// self-test
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(classify.potential({ heat: 10, votes: 2, helper: 'percy' }), 10 + 8 + 12, 'fuses heat+votes+traction');
  assert.strictEqual(classify.potential({ heat: 10, seed: true }), 5, 'seed halves');
  assert.strictEqual(classify.potential({ heat: 10, status: 'done' }), 0, 'done has no remaining potential');
  assert.strictEqual(classify.potential({ heat: 10, status: 'granted' }), 0, 'granted has no remaining potential');
  console.log('potentials self-test: 4/4 OK — the finder holds');
}
