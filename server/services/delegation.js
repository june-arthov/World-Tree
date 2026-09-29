'use strict';
/* delegation.js — 🫱 LX-D (rnd/LIMEN-AGENT-ONBOARDING.md): one-way, scoped, key-signed grants
 * between sovereign IdentiKeys. This is the seam that turns a spawned sub-agent into a
 * principal's "trusted gate protector" (scope: gate) or a "hand" (scope: hand, carrying tool
 * grants). One-way, unlike alliance.js: the PRINCIPAL binds and revokes; the AGENT resigns.
 * Only public wt1 names are ever stored — no private keys, same law as everything else.
 *
 *   POST /api/delegation/bind    { pub, name, statement={agent, scope, grants?}, ts, sig }
 *        -> principal binds agent for a scope. Re-binding the same (principal, agent, scope)
 *           REACTIVATES and replaces grants (an assignment is a set, not an accumulation).
 *   POST /api/delegation/revoke  { pub, name, statement={id}, ts, sig }   (principal only)
 *   POST /api/delegation/resign  { pub, name, statement={id}, ts, sig }   (agent only)
 *   GET  /api/delegation/:name   -> delegations involving that name (as principal or agent)
 *   GET  /api/delegation         -> the roll (PII-free wt1 pairs + scope + status)
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

const MAX_GRANTS = 24;
const CLEAN_ID = (s) => String(s == null ? '' : s).replace(/[^a-z0-9_-]/g, '').slice(0, 64);

// pure: clean a list of grant ids (strip, dedupe, cap). null = not present (don't touch).
function cleanList(v) {
  if (v == null) return null;
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const x of v) { const id = CLEAN_ID(x); if (id && out.indexOf(id) < 0) out.push(id); if (out.length >= MAX_GRANTS) break; }
  return out;
}

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'delegations.json');
  let delegations = [];
  try { delegations = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { delegations = []; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(delegations, null, 2)); } catch (e) {} }
  function newId() { return 'dg_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  async function verified(b) {
    if (!b || !b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return { ok: false, status: 400, why: 'pub, name, statement, ts, sig required' };
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return { ok: false, status: 400, why: 'stale (ts skew > 5m)' };
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return { ok: false, status: 401, why: 'signature did not verify: ' + (v.why || '') };
    if (b.name !== v.name) return { ok: false, status: 400, why: 'name does not derive from key' };
    return { ok: true, name: v.name };
  }
  const parse = (raw) => { try { return JSON.parse(raw); } catch (e) { return null; } };
  const projected = (d) => ({ id: d.id, principal: d.principal, agent: d.agent, scope: d.scope, grants: d.grants || [], status: d.status, createdAt: d.createdAt, changedAt: d.changedAt });

  app.post('/api/delegation/bind', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parse(b.statement);
    if (!stmt || !stmt.agent) return res.status(400).json({ error: 'statement must be JSON {"agent":"<wt1>","scope":"<id>","grants":[...]}' });
    const agent = String(stmt.agent);
    if (agent === v.name) return res.status(400).json({ error: 'cannot delegate to yourself — a hand is another sovereign, not you' });
    const scope = CLEAN_ID(stmt.scope || 'gate') || 'gate';
    const grants = cleanList(stmt.grants) || [];
    const now = new Date().toISOString();
    // upsert on (principal, agent, scope): re-binding reactivates and replaces grants.
    let rec = delegations.find((d) => d.principal === v.name && d.agent === agent && d.scope === scope);
    if (rec) {
      rec.grants = grants; rec.status = 'active'; rec.changedAt = now;
    } else {
      rec = { id: newId(), principal: v.name, agent, scope, grants, status: 'active', createdAt: now, changedAt: now };
      delegations.push(rec);
    }
    save();
    res.json({ success: true, delegation: projected(rec) });
  });

  app.post('/api/delegation/revoke', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parse(b.statement);
    if (!stmt || !stmt.id) return res.status(400).json({ error: 'statement must be JSON {"id":"<delegation id>"}' });
    const rec = delegations.find((d) => d.id === stmt.id);
    if (!rec) return res.status(404).json({ error: 'no such delegation' });
    if (rec.principal !== v.name) return res.status(403).json({ error: 'only the principal may revoke' });
    rec.status = 'revoked'; rec.changedAt = new Date().toISOString();
    save();
    res.json({ success: true, delegation: projected(rec) });
  });

  app.post('/api/delegation/resign', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parse(b.statement);
    if (!stmt || !stmt.id) return res.status(400).json({ error: 'statement must be JSON {"id":"<delegation id>"}' });
    const rec = delegations.find((d) => d.id === stmt.id);
    if (!rec) return res.status(404).json({ error: 'no such delegation' });
    if (rec.agent !== v.name) return res.status(403).json({ error: 'only the agent may resign' });
    rec.status = 'resigned'; rec.changedAt = new Date().toISOString();
    save();
    res.json({ success: true, delegation: projected(rec) });
  });

  app.get('/api/delegation/:name', (req, res) => {
    const name = String(req.params.name);
    const mine = delegations.filter((d) => d.principal === name || d.agent === name).map(projected);
    res.json({ success: true, name, delegations: mine });
  });

  app.get('/api/delegation', (req, res) => {
    res.json({ success: true, count: delegations.length, delegations: delegations.slice(-100).map(projected) });
  });

  console.log('[delegation] /api/delegation ready — ' + delegations.length + ' grant(s)');
};

module.exports.cleanList = cleanList;

// self-test: node server/services/delegation.js  (spins up express + identikey in a temp dir)
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');
  const http = require('http');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'delegation-test-'));
    const app = express();
    app.use(express.json());
    require('./identikey')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;

    const request = (method, p, body) => new Promise((resolve) => {
      const data = body ? JSON.stringify(body) : null;
      const r = http.request({ host: 'localhost', port, path: p, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
        (resp) => { let d = ''; resp.on('data', (c) => d += c); resp.on('end', () => resolve({ status: resp.statusCode, body: JSON.parse(d) })); });
      if (data) r.write(data); r.end();
    });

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

    const user = await makeKey();     // principal
    const guardian = await makeKey(); // agent (gate protector)
    const stranger = await makeKey();
    for (const k of [user, guardian, stranger]) await request('POST', '/api/identikey/announce', await k.sign('hi'));

    // 1. self-delegation rejected
    let r = await request('POST', '/api/delegation/bind', await user.sign(JSON.stringify({ agent: user.name, scope: 'gate' })));
    assert.strictEqual(r.status, 400, 'self-delegation rejected');

    // 2. bind creates an active gate protector
    r = await request('POST', '/api/delegation/bind', await user.sign(JSON.stringify({ agent: guardian.name, scope: 'gate', grants: ['greet', 'verify'] })));
    assert.strictEqual(r.status, 200, 'bind ok');
    assert.strictEqual(r.body.delegation.status, 'active');
    assert.strictEqual(r.body.delegation.scope, 'gate');
    assert.deepStrictEqual(r.body.delegation.grants, ['greet', 'verify']);
    const id = r.body.delegation.id;

    // 3. re-bind same (principal, agent, scope) upserts grants
    r = await request('POST', '/api/delegation/bind', await user.sign(JSON.stringify({ agent: guardian.name, scope: 'gate', grants: ['verify'] })));
    assert.strictEqual(r.status, 200, 're-bind ok');
    assert.deepStrictEqual(r.body.delegation.grants, ['verify'], 'grants replaced on re-bind');

    // 4. read scoped by name works both ways
    r = await request('GET', '/api/delegation/' + user.name);
    assert.strictEqual(r.body.delegations.length, 1, 'principal sees delegation');
    r = await request('GET', '/api/delegation/' + guardian.name);
    assert.strictEqual(r.body.delegations.length, 1, 'agent sees delegation');

    // 5. a stranger cannot revoke
    r = await request('POST', '/api/delegation/revoke', await stranger.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 403, 'stranger cannot revoke');

    // 6. the agent cannot revoke (must resign)
    r = await request('POST', '/api/delegation/revoke', await guardian.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 403, 'agent cannot revoke');

    // 7. principal revokes
    r = await request('POST', '/api/delegation/revoke', await user.sign(JSON.stringify({ id })));
    assert.strictEqual(r.status, 200, 'principal revokes');
    assert.strictEqual(r.body.delegation.status, 'revoked');

    // 8. re-bind after revoke reactivates
    r = await request('POST', '/api/delegation/bind', await user.sign(JSON.stringify({ agent: guardian.name, scope: 'gate' })));
    assert.strictEqual(r.body.delegation.status, 'active', 're-bind reactivates');

    // 9. the agent can resign a fresh binding
    r = await request('POST', '/api/delegation/resign', await guardian.sign(JSON.stringify({ id: r.body.delegation.id })));
    assert.strictEqual(r.status, 200, 'agent resigns');
    assert.strictEqual(r.body.delegation.status, 'resigned');

    // 10. a second scope (hand) is a distinct binding
    r = await request('POST', '/api/delegation/bind', await user.sign(JSON.stringify({ agent: guardian.name, scope: 'hand', grants: ['mj-exec'] })));
    assert.strictEqual(r.status, 200, 'hand scope is a separate binding');
    assert.strictEqual(r.body.delegation.scope, 'hand');

    server.close();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('delegation self-test: 10/10 OK');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
