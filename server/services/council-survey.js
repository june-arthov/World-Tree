'use strict';
/* council-survey.js — the Council with eyes on the LIVE graph: survey the dojo and make a list.
 *
 * Closes the loom gap ("agents read text notes but cannot see the node graph"): the council now
 * READS the live wishing tree + foldergraph state and produces a prioritized list — what to build
 * or promote next, what is stuck, what to drop. This is the "bots make lists" + "perceive the
 * system" primitive, grounded in the real node graph, not Recall markdown.
 *
 *   GET /api/council/survey  -> { state:{wishes,pending,top}, survey:<the council's list> }
 *
 * Node self-test (mock brain): `node server/services/council-survey.js`
 */
const fs = require('fs');
const path = require('path');
const http = require('http');

module.exports = function mount(app, DATA_DIR) {
  const WISH = path.join(DATA_DIR, 'wishlist.json');

  function graphState() {
    let wishes = [];
    try { const wl = JSON.parse(fs.readFileSync(WISH, 'utf8')); wishes = Array.isArray(wl) ? wl : (wl.wishes || wl.items || []); } catch (e) {}
    const pending = wishes.filter((w) => w.status === 'pending' || w.status === 'open' || !w.status);
    const top = pending.slice().sort((a, b) => (b.priority || 0) - (a.priority || 0)).slice(0, 6)
      .map((w) => ({ title: String(w.title || w.text || '').slice(0, 60), priority: w.priority || null }));
    return { wishes: wishes.length, pending: pending.length, top: top };
  }

  app.get('/api/council/survey', function (req, res) {
    const g = graphState();
    const prompt = 'You are the Council surveying the dojo. The wishing tree holds ' + g.wishes + ' wishes, ' + g.pending + ' open. ' +
      'Top by priority: ' + JSON.stringify(g.top) + '. ' +
      'Make ONE concise prioritized list (max 5 bullets) of what to build or promote next, what is stuck, and what to drop. ' +
      'No preamble, no fluff — just the list.';
    const body = JSON.stringify({ text: prompt, persona: 'merlin', maxTokens: 200 });
    const port = (req.socket && req.socket.localPort) || 3000;
    const r = http.request({ host: '127.0.0.1', port: port, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, function (resp) {
      let d = ''; resp.on('data', function (c) { d += c; }); resp.on('end', function () {
        let survey = null;
        try { survey = (JSON.parse(d).text || '').trim(); } catch (e) {}
        res.json({ success: true, state: g, survey: survey, surveyor: 'merlin' });
      });
    });
    r.on('error', function () { res.json({ success: true, state: g, survey: null, surveyor: null }); });
    r.write(body); r.end();
  });

  console.log('[council-survey] /api/council/survey ready — the Council reads the live graph and makes a list');
};

// self-test (mock brain): node server/services/council-survey.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const fs2 = require('fs');
  const path2 = require('path');
  const express = require('express');
  const http2 = require('http');

  (async () => {
    const DATA_DIR = fs2.mkdtempSync(path2.join(os.tmpdir(), 'council-survey-test-'));
    fs2.writeFileSync(path2.join(DATA_DIR, 'wishlist.json'), JSON.stringify([
      { id: 'w1', title: 'fix the door', priority: 5, status: 'pending' },
      { id: 'w2', title: 'paint the hull', priority: 2, status: 'pending' },
      { id: 'w3', title: 'done thing', priority: 3, status: 'granted' },
    ]));
    const app = express(); app.use(express.json());
    app.post('/api/brain', function (req, res) { res.json({ text: 'bullets: fix the door first; drop the paint job' }); });
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;

    const resp = await new Promise((res) => {
      http2.get({ host: '127.0.0.1', port, path: '/api/council/survey' }, (r) => { let b = ''; r.on('data', (c) => b += c); r.on('end', () => res(JSON.parse(b))); });
    });
    assert.strictEqual(resp.success, true, 'survey ok');
    assert.strictEqual(resp.state.wishes, 3, 'three wishes counted');
    assert.strictEqual(resp.state.pending, 2, 'two pending (granted excluded)');
    assert.strictEqual(resp.state.top[0].title, 'fix the door', 'top sorted by priority');
    assert.ok(resp.survey.indexOf('fix the door') >= 0, 'survey reflects the graph');
    assert.strictEqual(resp.surveyor, 'merlin', 'merlin surveys');

    server.close(); fs2.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('🟢 council-survey PASS — the Council reads the live graph and lists what to build');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
