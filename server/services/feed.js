'use strict';
/* feed.js — 🌌 CN10 (rnd/COMMS-UNIFY-X10.md #10): the convergence feed — one re-entry read.
 *
 * The single endpoint a mind reads to know "what happened since I last looked": deeds (wishes /
 * quests / leaves / bus, merged), presence (who is present / silent, resolved to names), the scout
 * fleet, and the live quest pulse. Read-only, NO new store, NO write path, NO obliteration — it
 * REUSES the compose functions of notice-board.js and directory.js (require, not copy), and only
 * re-reads the data files those same functions read. ALIGN not add.
 *
 *   GET /api/feed?since=<ISO>&limit=<N>  -> { since, deeds, presence, scouts, quests, counts }
 */
const fs = require('fs');
const path = require('path');
const noticeBoard = require('./notice-board');
const directory = require('./directory');

const CLEAN = (s, n) => String(s == null ? '' : s).slice(0, n || 200);
function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }

module.exports = function mount(app, DATA_DIR) {
  const WISH = path.join(DATA_DIR, 'wishlist.json');
  const EXTRA = path.join(DATA_DIR, 'quests-extra.json');
  const LEAVES = path.join(DATA_DIR, 'tree-leaves.jsonl');
  const TRI = path.join(DATA_DIR, 'triangle.json');
  const IDKEYS = path.join(DATA_DIR, 'identikeys.json');
  const ROSTER = path.join(DATA_DIR, 'agent-roster.json');
  const DELEG = path.join(DATA_DIR, 'delegations.json');
  const SCOUTS = path.join(DATA_DIR, 'scout-roster.json');
  const QSTATUS = path.join(DATA_DIR, 'quests.json');
  const quests = require('./quests');

  const wishes = () => { const d = readJSON(WISH, []); return Array.isArray(d) ? d : (d.wishes || d.items || []); };
  const questList = () => {
    const extra = readJSON(EXTRA, []);
    const seen = {};
    return (quests.QUESTS || []).concat(Array.isArray(extra) ? extra : []).filter((q) => q && q.id && !seen[q.id] && (seen[q.id] = 1));
  };
  const leaves = () => { try { const l = fs.readFileSync(LEAVES, 'utf8').split('\n').filter(Boolean).slice(-200); return l.map((x) => { try { return JSON.parse(x); } catch (e) { return null; } }).filter(Boolean).reverse(); } catch (e) { return []; } };
  const bus = () => { const t = readJSON(TRI, { msgs: [] }); return (t.msgs || []).slice(-100); };
  const beats = () => { const t = readJSON(TRI, {}); return (t && t.beats) ? t.beats : {}; };
  const provenSet = () => { const s = new Set(); for (const k of Object.keys(readJSON(IDKEYS, {}))) s.add(k); const ros = readJSON(ROSTER, {}); for (const k of Object.keys(ros)) { s.add(k); const h = ros[k].handle; if (h) s.add(h); } return s; };
  const scouts = () => { const s = readJSON(SCOUTS, []); return Array.isArray(s) ? s : []; };
  const delegations = () => { const d = readJSON(DELEG, []); return Array.isArray(d) ? d : []; };

  // live quest pulse — how many quests are in flight / done across every walker (helps the quest systems)
  const questPulse = () => {
    const st = readJSON(QSTATUS, { statuses: {} }).statuses || {};
    let doing = 0, done = 0;
    for (const qid in st) for (const u in st[qid]) { const v = st[qid][u]; const s = (typeof v === 'object') ? v.state : v; if (s === 'done') done++; else if (s === 'doing') doing++; }
    return { questIds: Object.keys(st).length, doing, done, open: questList().length };
  };

  app.get('/api/feed', (req, res) => {
    const since = CLEAN(req.query.since, 30) || null;
    const limit = Math.min(Number(req.query.limit) || 100, 200);

    // reuse the compose functions — no logic re-derived
    const deeds = noticeBoard.compose(wishes(), questList(), leaves(), bus(), provenSet());
    const dir = directory.compose(readJSON(ROSTER, {}), beats(), delegations(), scouts(), Date.now());

    let view = deeds;
    if (since) view = view.filter((n) => (n.when || '') >= since);
    view = view.slice(0, limit);

    res.json({
      success: true,
      since: since || null,
      deeds: view,
      presence: {
        present: dir.minds.filter((m) => m.present),
        silent: dir.silent,
        registered: dir.minds.length,
        unregistered: dir.unregistered.length,
      },
      scouts: { count: dir.scouts.length, head: dir.scouts.find((s) => s.head) || null, fleet: dir.scouts },
      delegations: delegations().filter((d) => d && d.status === 'active').map((d) => ({ id: d.id, principal: d.principal, agent: d.agent, scope: d.scope, grants: d.grants || [] })),
      quests: questPulse(),
      counts: { deeds: deeds.length, wishes: deeds.filter((n) => n.kind === 'wish').length, quests: deeds.filter((n) => n.kind === 'quest').length, leaves: deeds.filter((n) => n.kind === 'leaf').length, bus: deeds.filter((n) => n.kind === 'bus').length },
    });
  });

  console.log('[feed] /api/feed ready — the convergence feed (deeds + presence + scouts + quests, one re-entry read)');
};

// self-test: node server/services/feed.js
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(typeof noticeBoard.compose, 'function', 'reuses notice-board compose');
  assert.strictEqual(typeof directory.compose, 'function', 'reuses directory compose');
  // the compose functions are already self-tested in their own files; this service only composes them.
  console.log('feed self-test: 2/2 OK — composes notice-board + directory, no re-derivation');
}
