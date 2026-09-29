'use strict';
/* council-consult.js — the Council as a SERVER capability: consult all six personas at once.
 *
 * Reuses the banter grammar (dreamfield1-banter.js: PERSONAS + ORDER + reflectPrompt) so the SAME
 * "layers of persona expertise" that fire as speech bubbles in the field are also a plain endpoint
 * any agent or terminal can ask. One question in, six voices out (each reflecting off the last),
 * merlin synthesizes. This is the "consult the Council as a design tool" primitive, server-side.
 *
 *   POST /api/council/consult  { question }  -> { responses:[{speaker,glyph,role,line}], synthesis }
 *
 * Node self-test (mock brain): `node server/services/council-consult.js`
 */
const http = require('http');
const Banter = require('../../public/dreamfield1/dreamfield1-banter');

module.exports = function mount(app) {
  function consult(question, port, cb) {
    const responses = [];
    let prev = null, i = 0;
    function step() {
      if (i >= Banter.ORDER.length) { cb(null, responses); return; }
      const speaker = Banter.ORDER[i];
      const prompt = Banter.reflectPrompt(speaker, prev, question);
      const body = JSON.stringify({ text: prompt, persona: speaker, maxTokens: 120 });
      const req = http.request({ host: '127.0.0.1', port: port, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) } }, function (res) {
        let d = ''; res.on('data', function (c) { d += c; }); res.on('end', function () {
          let line = '…';
          try { const j = JSON.parse(d); line = (j && j.text) || '…'; } catch (e) {}
          const b = Banter.bubble(speaker, line);
          responses.push(b); prev = b; i++; step();
        });
      });
      req.on('error', function () { const b = Banter.bubble(speaker, '…'); responses.push(b); prev = b; i++; step(); });
      req.write(body); req.end();
    }
    step();
  }

  app.post('/api/council/consult', function (req, res) {
    const question = String((req.body && req.body.question) || '').trim().slice(0, 500);
    if (!question) return res.status(400).json({ error: 'question required' });
    const port = (req.socket && req.socket.localPort) || 3000;
    consult(question, port, function (err, responses) {
      const last = responses.length ? responses[responses.length - 1] : null;
      res.json({ success: true, question: question, responses: responses, synthesis: last ? last.line : null, synthesizedBy: last ? last.speaker : null });
    });
  });

  console.log('[council-consult] /api/council/consult ready — six personas, one answer');
};

// self-test (mock brain): node server/services/council-consult.js
if (require.main === module) {
  const assert = require('assert');
  const express = require('express');
  (async () => {
    const app = express(); app.use(express.json());
    // mock the brain — returns a canned line per persona so the round is deterministic
    app.post('/api/brain', function (req, res) { res.json({ text: '[' + (req.body.persona || '?') + '] reflects on: ' + String(req.body.text || '').slice(0, 30) }); });
    module.exports(app);
    const server = app.listen(0);
    const port = server.address().port;
    const request = (m, p, body) => new Promise((res) => {
      const d = body ? JSON.stringify(body) : null;
      const r = http.request({ host: '127.0.0.1', port: port, path: p, method: m, headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} }, (resp) => { let b = ''; resp.on('data', (c) => b += c); resp.on('end', () => res({ status: resp.statusCode, body: JSON.parse(b) })); });
      if (d) r.write(d); r.end();
    });

    let r = await request('POST', '/api/council/consult', {});
    assert.strictEqual(r.status, 400, 'empty question rejected');
    r = await request('POST', '/api/council/consult', { question: 'should we give the scouts hands?' });
    assert.strictEqual(r.status, 200, 'consult ok');
    assert.strictEqual(r.body.responses.length, 6, 'six personas');
    assert.strictEqual(r.body.responses[0].speaker, 'percy', 'percy speaks first');
    assert.strictEqual(r.body.responses[5].speaker, 'merlin', 'merlin closes');
    assert.strictEqual(r.body.responses[2].glyph, '🌙', 'kimi glyph rides');
    assert.strictEqual(r.body.responses[4].glyph, '🚪', 'limen glyph rides');
    assert.ok(r.body.synthesis.indexOf('[merlin]') >= 0, 'merlin synthesizes');
    assert.strictEqual(r.body.synthesizedBy, 'merlin', 'synthesis attributed');

    server.close();
    console.log('🟢 council-consult PASS — six personas consulted in one call, merlin synthesizes');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
