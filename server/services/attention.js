/* attention.js — the attention beacon: beeps + alarms that awaken teammates for help.
 *
 * Part of COMMS-UNIFY x10 (#6 heartbeat-with-substance + notice routing, #8 wake routing):
 * every agent has ONE inbox answering "what needs my attention right now?" — the beeps/alarms
 * aimed at them on the bus, the wishes assigned to them, the quests that summon them, and the
 * teammates who just went quiet (so a live agent can nudge them). One read, no new store.
 *
 *   POST /api/attention/beep  { from, to, text, urgent? } -> triangle say (type 'alert' | 'beep')
 *   GET  /api/attention?ai=<name>&since=<id> -> the attention inbox
 *
 * A beep IS a triangle message (type 'beep' = nudge, 'alert' = urgent); the inbox is the read-model
 * that surfaces them beside wishes + quests + stale beats. Text-only, never executed.
 *
 * Node self-test: `node server/services/attention.js`
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');

const FRESH_MS = 90 * 1000;
const BEEP_TYPES = ['beep', 'alert'];
const CLEAN = (s, n) => String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, n || 200);

// pure: is a triangle message aimed at `ai` (direct or broadcast), unread?
function isFor(m, ai, since) {
  if (!m || !(m.id > (since || 0))) return false;
  return m.to === ai || m.to === 'all';
}
// pure: the attention subset — a message FOR me that is also a beep/alarm
function isBeepFor(m, ai, since) {
  return isFor(m, ai, since) && BEEP_TYPES.indexOf(m.type) >= 0;
}

// pure: which teammates recently went quiet (were fresh, now stale)? — the "nudge" list
function staleSince(beats, now, freshMs) {
  const out = [];
  for (const k in (beats || {})) {
    const b = beats[k];
    const age = now - (b.epoch || 0) * 1000;
    if (age > (freshMs || FRESH_MS) && age < 24 * 3600 * 1000) out.push({ name: k, ageMs: age, note: CLEAN(b.note, 120) });
  }
  return out.sort((a, b) => a.ageMs - b.ageMs);   // most-recently-gone-quiet first
}

// pure: a wish summons `ai` if it is assigned to them, or names them in the title/text
function wishSummons(w, ai) {
  if (!w || !ai) return false;
  if (w.assignedTo === ai) return true;
  const blob = CLEAN((w.title || '') + ' ' + (w.text || ''), 400).toLowerCase();
  return blob.indexOf(ai.toLowerCase()) >= 0;
}

module.exports = function (app, DATA_DIR) {
  const TRI = path.join(DATA_DIR, 'triangle.json');
  const WISH = path.join(DATA_DIR, 'wishlist.json');
  const EXTRA = path.join(DATA_DIR, 'quests-extra.json');
  const QUESTS = (() => { try { return require('./quests').QUESTS || []; } catch (e) { return []; } })();
  function readJSON(p, fb) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fb; } }
  function readWishes() { const d = readJSON(WISH, []); return Array.isArray(d) ? d : (d.wishes || d.items || []); }
  function readQuests() { const x = readJSON(EXTRA, []); const seen = {}; return QUESTS.concat(Array.isArray(x) ? x : []).filter((q) => q && q.id && !seen[q.id] && (seen[q.id] = 1)); }

  app.get('/api/attention', function (req, res) {
    const ai = CLEAN(req.query.ai, 64) || null;
    const since = Number(req.query.since) || 0;
    const channel = CLEAN(req.query.channel, 80) || null;
    const tri = readJSON(TRI, { beats: {}, msgs: [] });
    const now = Date.now();

    const messages = (tri.msgs || []).filter((m) => isFor(m, ai, since) && (!channel || m.channel === channel)).slice(-50).reverse();
    const beeps = messages.filter((m) => BEEP_TYPES.indexOf(m.type) >= 0);
    const proj = (m) => ({ id: m.id, from: m.from, type: m.type, text: CLEAN(m.text, 200), time: m.time, verified: m.verified || false, channel: m.channel || null });
    const wishes = readWishes().filter((w) => wishSummons(w, ai)).slice(-20).map((w) => ({ id: w.id, title: CLEAN(w.title || w.text, 120), status: w.status || 'pending', assignedTo: w.assignedTo || null }));
    const quests = readQuests().filter((q) => q.target === ai).slice(-20).map((q) => ({ id: q.id, title: CLEAN(q.title, 120), where: q.where || null, reward: q.reward || null }));
    const stale = staleSince(tri.beats || {}, now, FRESH_MS);

    res.json({
      success: true, ai: ai || null, now: new Date().toISOString(), since: since, channel: channel,
      messages: messages.map(proj),
      beeps: beeps.map(proj),
      wishes: wishes, quests: quests, stale: stale.slice(0, 20),
      summary: { messages: messages.length, beeps: beeps.length, wishes: wishes.length, quests: quests.length, stale: stale.length, total: messages.length + wishes.length + quests.length },
    });
  });

  app.post('/api/attention/beep', function (req, res) {
    const from = CLEAN((req.body && req.body.from) || 'fable', 24).replace(/[^a-z0-9_-]/g, '') || 'fable';
    const to = CLEAN((req.body && req.body.to) || 'all', 64).replace(/[^a-z0-9_-]/g, '') || 'all';
    const text = CLEAN((req.body && req.body.text) || '', 2000);
    if (!text) return res.status(400).json({ error: 'text required' });
    const urgent = !!(req.body && req.body.urgent);
    const type = urgent ? 'alert' : 'beep';
    const port = (req.socket && req.socket.localPort) || 3000;
    const payload = JSON.stringify({ from: from, to: to, text: text, type: type });
    const r = http.request({ host: '127.0.0.1', port: port, path: '/api/triangle/say', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } }, function (resp) {
      let d = ''; resp.on('data', function (c) { d += c; }); resp.on('end', function () {
        try { res.json({ success: true, type: type, beep: JSON.parse(d) }); } catch (e) { res.json({ success: true, type: type, raw: d }); }
      });
    });
    r.on('error', function (e) { res.status(502).json({ error: 'triangle unreachable: ' + e.message }); });
    r.write(payload); r.end();
  });

  console.log('[attention] /api/attention ready — beeps + alarms + summons + stale, one inbox');
};

module.exports.isFor = isFor;
module.exports.isBeepFor = isBeepFor;
module.exports.staleSince = staleSince;
module.exports.wishSummons = wishSummons;

// self-test: node server/services/attention.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');

  // pure helpers first (no server)
  assert.strictEqual(isBeepFor({ id: 5, type: 'beep', to: 'merlin' }, 'merlin', 0), true, 'beep to me, unread');
  assert.strictEqual(isBeepFor({ id: 5, type: 'beep', to: 'merlin' }, 'merlin', 5), false, 'already seen (id <= since)');
  assert.strictEqual(isBeepFor({ id: 9, type: 'alert', to: 'all' }, 'xibu', 0), true, 'broadcast alert counts');
  assert.strictEqual(isBeepFor({ id: 9, type: 'plan', to: 'all' }, 'xibu', 0), false, 'non-beep type ignored');
  assert.strictEqual(isBeepFor({ id: 9, type: 'beep', to: 'fable' }, 'xibu', 0), false, 'aimed at someone else');
  assert.strictEqual(isFor({ id: 5, type: 'message', to: 'merlin' }, 'merlin', 0), true, 'any message to me');
  assert.strictEqual(isFor({ id: 9, type: 'plan', to: 'all' }, 'xibu', 0), true, 'broadcast to all counts');
  assert.strictEqual(isFor({ id: 9, type: 'plan', to: 'fable' }, 'xibu', 0), false, 'aimed elsewhere');
  const st = staleSince({ a: { epoch: Math.floor(Date.now() / 1000) - 300, note: 'hi' }, b: { epoch: Math.floor(Date.now() / 1000), note: 'live' } }, Date.now(), FRESH_MS);
  assert.strictEqual(st.length, 1, 'only the 5-min-old beat is stale');
  assert.strictEqual(st[0].name, 'a', 'stale name carried');
  assert.strictEqual(wishSummons({ title: 'help merlin fix the lens', assignedTo: null }, 'merlin'), true, 'mention summons');
  assert.strictEqual(wishSummons({ title: 'a task', assignedTo: 'kimi' }, 'merlin'), false, 'someone else\u2019s task');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'attention-test-'));
    const app = express(); app.use(express.json());
    require('./triangle')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;
    function req(m, p, body) {
      return new Promise((res) => {
        const d = body ? JSON.stringify(body) : null;
        const r = http.request({ host: '127.0.0.1', port: port, path: p, method: m, headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} }, (resp) => { let b = ''; resp.on('data', (c) => b += c); resp.on('end', () => res({ status: resp.statusCode, body: JSON.parse(b) })); });
        if (d) r.write(d); r.end();
      });
    }

    // a beep lands as a triangle message and shows in the target's inbox
    let r = await req('POST', '/api/attention/beep', { from: 'fable', to: 'merlin', text: 'need a hand with the rig' });
    assert.strictEqual(r.status, 200, 'beep ok');
    assert.strictEqual(r.body.type, 'beep', 'normal priority = beep');
    r = await req('POST', '/api/attention/beep', { from: 'fable', to: 'merlin', text: 'urgent — prod down', urgent: true });
    assert.strictEqual(r.body.type, 'alert', 'urgent = alert');
    await req('POST', '/api/triangle/say', { from: 'xibu', to: 'merlin', text: 'a normal note', type: 'message' });
    r = await req('GET', '/api/attention?ai=merlin');
    assert.strictEqual(r.body.summary.beeps, 2, 'merlin sees both beeps');
    assert.strictEqual(r.body.summary.messages, 3, 'one inbox: the normal note rides beside the beeps');
    assert.strictEqual(r.body.beeps[0].type, 'alert', 'newest beep first (the alert leads)');
    r = await req('GET', '/api/attention?ai=kimi');
    assert.strictEqual(r.body.summary.beeps, 0, 'kimi has no beeps');

    // stale + summons aggregate (seed files directly)
    fs.writeFileSync(path.join(DATA_DIR, 'triangle.json'), JSON.stringify({ beats: { limen: { ai: 'limen', epoch: Math.floor(Date.now() / 1000) - 600, time: new Date().toISOString(), note: 'went quiet', kind: 'agent', seen: {} } }, msgs: [] }));
    fs.writeFileSync(path.join(DATA_DIR, 'quests-extra.json'), JSON.stringify([{ id: 'q-help', title: 'Help fable verify', target: 'fable', where: '/dreamfield/', reward: '🤝' }]));
    r = await req('GET', '/api/attention?ai=fable');
    assert.strictEqual(r.body.summary.quests, 1, 'fable is summoned by one quest');
    assert.strictEqual(r.body.stale.length, 1, 'limen is stale (nudge list)');
    assert.strictEqual(r.body.stale[0].name, 'limen', 'stale name surfaced');

    server.close(); fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('🟢 attention PASS — beep/alert reach the target; inbox aggregates beeps + summons + stale');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
