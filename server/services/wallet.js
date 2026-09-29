'use strict';
/* wallet.js — 💰 LX3 (rnd/LIMEN-X10-IDENTITY-SURFACES.md #3): the personal wallet, one read.
 *
 * Composes the stores a traveler HOLDS, keyed to their IdentiKey — dreamballs (inventory.json),
 * the upgrade token (skroll-tokens.json), and a summary of their persona / roster / delegations —
 * into one surface. Rank/medallions are deliberately NOT re-derived here: /api/passport/:name
 * already projects them from the ledgers, and duplicating that projection is the "ninth copy"
 * failure COMMS-X10.md warns against. Read-only, public (a shelf is visible, like a card).
 *
 *   GET /api/wallet/:name -> { name, holds:{dreamballs, upgradeToken}, persona, roster,
 *                              delegations, card }
 */
const fs = require('fs');
const path = require('path');

function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }

// pure: compose the held stores into a wallet view
function compose(name, inv, tokens, personas, roster, delegations) {
  const balls = (inv && inv[name] && inv[name].balls) ? inv[name].balls : [];
  const token = (tokens && tokens[name]) ? tokens[name] : null;
  const persona = personas[name] || null;
  const ro = roster[name] || null;
  const dl = (delegations || []).filter((d) => d && (d.principal === name || d.agent === name));
  return {
    name: name, short: 'wt1' + name.replace(/^wt1/, '').slice(0, 9),
    holds: {
      dreamballs: balls.map((b) => ({
        id: b.id, name: b.name, created: b.created,
        objects: b.objects != null ? b.objects : (b.ball && b.ball.layers && b.ball.layers.scene && b.ball.layers.scene.objects || []).length,
      })),
      upgradeToken: token || null,
    },
    persona: persona ? { glyph: persona.glyph || null, color: persona.color || null, hidden: !!persona.hidden } : null,
    roster: ro ? { class: ro.class || null, role: ro.role || null, handle: ro.handle || null, tools: ro.tools || [], quests: ro.quests || [] } : null,
    delegations: { asPrincipal: dl.filter((d) => d.principal === name).length, asAgent: dl.filter((d) => d.agent === name).length },
    card: '/api/passport/' + name,   // rank + medallions live there — not duplicated
  };
}

module.exports = function mount(app, DATA_DIR) {
  const INV = path.join(DATA_DIR, 'inventory.json');
  const TOK = path.join(DATA_DIR, 'skroll-tokens.json');
  const PER = path.join(DATA_DIR, 'personas.json');
  const ROS = path.join(DATA_DIR, 'agent-roster.json');
  const DEL = path.join(DATA_DIR, 'delegations.json');

  app.get('/api/wallet/:name', (req, res) => {
    const name = String(req.params.name).replace(/[^a-z0-9_-]/g, '').slice(0, 64);
    const w = compose(name, readJSON(INV, {}), readJSON(TOK, {}), readJSON(PER, {}), readJSON(ROS, {}), readJSON(DEL, []));
    res.json({ success: true, wallet: w });
  });

  console.log('[wallet] /api/wallet ready — one read for what a traveler holds');
};

module.exports.compose = compose;

// self-test: node server/services/wallet.js
if (require.main === module) {
  const assert = require('assert');
  const inv = { wt1abc: { balls: [{ id: 'b1', name: 'grove', objects: 3 }] } };
  const tok = { wt1abc: { token: 'masterscroll-1', at: '2026-09-04' } };
  const per = { wt1abc: { glyph: '🚪', color: '#7170ff', hidden: false } };
  const ros = { wt1abc: { class: 'threshold', role: 'Guardian', handle: 'limen', tools: ['identikey'], quests: [] } };
  const del = [{ principal: 'wt1abc', agent: 'wt1xyz', scope: 'gate', status: 'active' }];
  const w = compose('wt1abc', inv, tok, per, ros, del);
  assert.strictEqual(w.holds.dreamballs.length, 1, 'one dreamball held');
  assert.strictEqual(w.holds.dreamballs[0].objects, 3, 'object count carried');
  assert.strictEqual(w.holds.upgradeToken.token, 'masterscroll-1', 'token held');
  assert.strictEqual(w.persona.glyph, '🚪', 'persona glyph');
  assert.strictEqual(w.roster.class, 'threshold', 'roster class');
  assert.strictEqual(w.delegations.asPrincipal, 1, 'owns one delegation');
  assert.strictEqual(w.card, '/api/passport/wt1abc', 'rank deferred to passport');
  // empty identity = honest zeros, not a crash
  const e = compose('wt1none', {}, {}, {}, {}, []);
  assert.strictEqual(e.holds.dreamballs.length, 0, 'no balls = empty');
  assert.strictEqual(e.roster, null, 'no roster = null');
  console.log('wallet self-test: 8/8 OK');
}
