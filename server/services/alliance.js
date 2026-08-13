// alliance.js — Phase 1 of The Mirror (rnd/MIRROR-PATHWORKING-PLAN.md, bd dashboard_v3-y0vo.2):
// mutual-consent relationships between sovereign IdentiKeys. Membership state only — never
// reflection data (that stays in the Mirror, private, per the 2026-08-05 privacy decision).
// Reuses identikey's signature verification; no new crypto, no new store pattern.
//
//   POST /api/alliance/request  { pub, name, statement, ts, sig }  statement = {"to":"<wt1 name>"}
//   POST /api/alliance/accept   { pub, name, statement, ts, sig }  statement = {"id":"<alliance id>"}
//   POST /api/alliance/dissolve { pub, name, statement, ts, sig }  statement = {"id":"<alliance id>"}
//   GET  /api/alliance/:name    -> alliances involving that name (public membership state)
//   GET  /api/alliance          -> the roll (public, PII-free — just wt1 name pairs + status)
'use strict';
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'alliances.json');
  let alliances = [];
  try { alliances = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { alliances = []; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(alliances, null, 2)); } catch (e) {} }
  function newId() { return 'al_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  // status codes match the sibling pattern in identikey.js/passport.js exactly:
  // 400 = malformed/stale request, 401 = signature genuinely fails to verify.
  async function verified(b) {
    if (!b || !b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return { ok: false, status: 400, why: 'pub, name, statement, ts, sig required' };
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return { ok: false, status: 400, why: 'stale (ts skew > 5m)' };
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return { ok: false, status: 401, why: 'signature did not verify: ' + (v.why || '') };
    if (b.name !== v.name) return { ok: false, status: 400, why: 'name does not derive from key' };
    return { ok: true, name: v.name };
  }
  function parseStatement(raw) { try { return JSON.parse(raw); } catch (e) { return null; } }
  function pairKey(a, c) { return [a, c].sort().join('|'); }
  // requestedBy joins the projection here (bd dashboard_v3-cijd's Alliance UI follow-up, found live
  // 2026-08-13): it is one of the two already-public `members`, so exposing WHICH one initiated a
  // still-pending request leaks nothing new — but a client rendering "who sent this" (waiting-on-
  // them vs accept/decline-theirs) has no way to know without it. Omitting it doesn't make the
  // request more private; it just makes every client guess wrong about whose turn it is.
  function projected(a) { return { id: a.id, members: a.members, status: a.status, createdAt: a.createdAt, requestedBy: a.requestedBy || null }; }

  app.post('/api/alliance/request', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parseStatement(b.statement);
    if (!stmt || !stmt.to) return res.status(400).json({ error: 'statement must be JSON {"to":"<wt1 name>"}' });
    const to = String(stmt.to);
    if (to === v.name) return res.status(400).json({ error: 'cannot request an alliance with yourself' });
    const key = pairKey(v.name, to);
    const existing = alliances.find((a) => pairKey(a.members[0], a.members[1]) === key && a.status !== 'dissolved');
    if (existing) return res.status(409).json({ error: 'an alliance (or pending request) already exists between these two', alliance: projected(existing) });
    const rec = { id: newId(), members: [v.name, to], status: 'requested', requestedBy: v.name, createdAt: new Date().toISOString() };
    alliances.push(rec);
    save();
    res.json({ success: true, alliance: projected(rec) });
  });

  app.post('/api/alliance/accept', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parseStatement(b.statement);
    if (!stmt || !stmt.id) return res.status(400).json({ error: 'statement must be JSON {"id":"<alliance id>"}' });
    const rec = alliances.find((a) => a.id === stmt.id);
    if (!rec) return res.status(404).json({ error: 'no such alliance request' });
    if (rec.status !== 'requested') return res.status(409).json({ error: 'not pending (status: ' + rec.status + ')' });
    if (rec.members.indexOf(v.name) === -1) return res.status(403).json({ error: 'you are not a party to this request' });
    if (rec.requestedBy === v.name) return res.status(403).json({ error: 'only the invited party can accept — you sent this request' });
    rec.status = 'active';
    rec.acceptedAt = new Date().toISOString();
    save();
    res.json({ success: true, alliance: projected(rec) });
  });

  app.post('/api/alliance/dissolve', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parseStatement(b.statement);
    if (!stmt || !stmt.id) return res.status(400).json({ error: 'statement must be JSON {"id":"<alliance id>"}' });
    const rec = alliances.find((a) => a.id === stmt.id);
    if (!rec) return res.status(404).json({ error: 'no such alliance' });
    if (rec.members.indexOf(v.name) === -1) return res.status(403).json({ error: 'you are not a party to this alliance' });
    if (rec.status === 'dissolved') return res.json({ success: true, alliance: projected(rec) });
    rec.status = 'dissolved';
    rec.dissolvedAt = new Date().toISOString();
    rec.dissolvedBy = v.name;
    save();
    res.json({ success: true, alliance: projected(rec) });
  });

  app.get('/api/alliance/:name', (req, res) => {
    const name = String(req.params.name);
    const mine = alliances.filter((a) => a.members.indexOf(name) !== -1).map(projected);
    res.json({ success: true, name, alliances: mine });
  });

  app.get('/api/alliance', (req, res) => {
    res.json({ success: true, count: alliances.length, alliances: alliances.slice(-100).map(projected) });
  });

  console.log('[alliance] /api/alliance ready — ' + alliances.length + ' record(s)');
};

// self-test: node server/services/alliance.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');
  const http = require('http');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'alliance-test-'));
    const app = express();
    app.use(express.json());
    require('./identikey')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;

    function request(method, p, body) {
      return new Promise((resolve) => {
        const data = body ? JSON.stringify(body) : null;
        const r = http.request({ host: 'localhost', port, path: p, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
          (resp) => { let d = ''; resp.on('data', (c) => d += c); resp.on('end', () => resolve({ status: resp.statusCode, body: JSON.parse(d) })); });
        if (data) r.write(data);
        r.end();
      });
    }

    const { webcrypto } = require('crypto');
    async function makeKey() {
      const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
      const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
      const name = identikey.nameFromPub(pub);
      async function sign(statement) {
        const ts = Date.now();
        const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(statement + '|' + ts)));
        return { pub: pub.toString('base64'), name, statement, ts, sig: sig.toString('base64') };
      }
      return { name, sign };
    }

    const alice = await makeKey();
    const bob = await makeKey();
    const eve = await makeKey();
    await request('POST', '/api/identikey/announce', await alice.sign('hi'));
    await request('POST', '/api/identikey/announce', await bob.sign('hi'));
    await request('POST', '/api/identikey/announce', await eve.sign('hi'));

    // 1. self-request rejected
    let r = await request('POST', '/api/alliance/request', await alice.sign(JSON.stringify({ to: alice.name })));
    assert.strictEqual(r.status, 400, 'self-alliance rejected');

    // 2. request creates a pending record
    r = await request('POST', '/api/alliance/request', await alice.sign(JSON.stringify({ to: bob.name })));
    assert.strictEqual(r.status, 200, 'request ok');
    assert.strictEqual(r.body.alliance.status, 'requested');
    const id = r.body.alliance.id;

    // 3. requester cannot accept their own request
    r = await request('POST', '/api/alliance/accept', await alice.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 403, 'requester cannot self-accept');

    // 4. a non-party cannot accept
    r = await request('POST', '/api/alliance/accept', await eve.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 403, 'non-party cannot accept');

    // 5. the invited party accepts -> active
    r = await request('POST', '/api/alliance/accept', await bob.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 200, 'accept ok');
    assert.strictEqual(r.body.alliance.status, 'active');

    // 6. duplicate request while active is rejected
    r = await request('POST', '/api/alliance/request', await bob.sign(JSON.stringify({ to: alice.name })));
    assert.strictEqual(r.status, 409, 'duplicate active alliance rejected');

    // 7. public roll shows it, membership-scoped read works
    r = await request('GET', '/api/alliance/' + alice.name);
    assert.strictEqual(r.body.alliances.length, 1, 'alice sees her alliance');

    // 8. a non-party cannot dissolve
    r = await request('POST', '/api/alliance/dissolve', await eve.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 403, 'non-party cannot dissolve');

    // 9. either member can dissolve
    r = await request('POST', '/api/alliance/dissolve', await alice.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 200, 'dissolve ok');
    assert.strictEqual(r.body.alliance.status, 'dissolved');

    // 10. after dissolve, a fresh request between the same pair is allowed again
    r = await request('POST', '/api/alliance/request', await alice.sign(JSON.stringify({ to: bob.name })));
    assert.strictEqual(r.status, 200, 're-request after dissolve allowed');

    server.close();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('alliance self-test: 10/10 OK');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
