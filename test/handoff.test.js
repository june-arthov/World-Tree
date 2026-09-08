// Tests for server/services/handoff.js — the dreamballz ⇄ myscape handoff door (Phase 0b).
// Mounts the service against a temp DATA_DIR and exercises the full mint → burn → replay
// round-trip plus the security bounds: owner gate, dest/door validation, no private-key leak.

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const crypto = require('node:crypto');
const { webcrypto } = require('node:crypto');

const ROOT = path.resolve(__dirname, '..');
const OWNER = 'test-owner-token';
const DOOR = 'scape';
const DEST = 'https://myscape.fun';

async function dreamerKeypair() {
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pub = Buffer.from(new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey))).toString('base64');
  return { kp, pub };
}

async function signCore(kp, door, dest, nonce, exp, ts) {
  const core = `handoff|${door}|${nonce}|${dest}|${exp}`;
  const sig = Buffer.from(new Uint8Array(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode(core + '|' + ts)))).toString('base64');
  return { core, sig };
}

describe('handoff service — Phase 0b mint/burn', () => {
  let app, server, base, DATA_DIR;
  let prevHandoff, prevOwner;

  before(async () => {
    prevHandoff = process.env.HANDOFF;
    prevOwner = process.env.AGENT_OWNER_TOKEN;
    process.env.HANDOFF = '1';
    process.env.AGENT_OWNER_TOKEN = OWNER;

    DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'handoff-test-'));
    app = express();
    app.use(express.json());
    require(path.join(ROOT, 'server/services/handoff'))(app, DATA_DIR);

    await new Promise((resolve) => {
      server = app.listen(0, '127.0.0.1', () => { base = `http://127.0.0.1:${server.address().port}`; resolve(); });
    });
  });

  after(() => {
    if (server) server.close();
    try { fs.rmSync(DATA_DIR, { recursive: true, force: true }); } catch (_) {}
    process.env.HANDOFF = prevHandoff;
    process.env.AGENT_OWNER_TOKEN = prevOwner;
  });

  async function call(method, p, body, headers) {
    const init = { method, headers: Object.assign({ 'content-type': 'application/json' }, headers || {}) };
    if (body) init.body = JSON.stringify(body);
    const r = await fetch(base + p, init);
    const text = await r.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) { json = text; }
    return { status: r.status, body: json };
  }
  const owner = { 'x-agent-owner': OWNER };

  test('generates a source key only for the owner, and never returns the private half', async () => {
    let r = await call('POST', '/api/handoff/source-key/generate', {});
    assert.strictEqual(r.status, 401, 'generate without owner is 401');
    r = await call('POST', '/api/handoff/source-key/generate', {}, owner);
    assert.strictEqual(r.status, 200);
    assert.ok(r.body.pub, 'pub returned');
    assert.ok(r.body.name, 'derived wt1 name returned');
    assert.ok(!r.body.priv, 'priv never returned');
  });

  test('config saves enabled + a door', async () => {
    const r = await call('POST', '/api/handoff/config', { mode: 'A', enabled: true, ttlMs: 60000, doors: [{ id: DOOR, dest: DEST, label: 'scape' }] }, owner);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.body.config.enabled, true);
  });

  test('mint → burn → replay round-trip (schema field, co-sign, single-use)', async () => {
    const { kp, pub } = await dreamerKeypair();
    const nonce = crypto.randomBytes(16).toString('hex');
    const exp = Date.now() + 60000;
    const ts = Date.now();
    const { sig } = await signCore(kp, DOOR, DEST, nonce, exp, ts);

    const mint = await call('POST', '/api/handoff/mint', { door: DOOR, dest: DEST, exp, nonce, ts, user: { pub, sig } });
    assert.strictEqual(mint.status, 200);
    assert.strictEqual(mint.body.ticket.schema, 'handoff-ticket/1', 'ticket carries the schema version');
    assert.strictEqual(mint.body.ticket.src.ts, ts, 'src co-signs → src.ts === user.ts');
    assert.ok(mint.body.ticket.src.sig, 'src witness signature present');

    const v1 = await call('GET', `/api/handoff/verify?nonce=${nonce}`);
    assert.strictEqual(v1.body.ok, true, 'first burn ok');
    assert.strictEqual(v1.body.burned, true);
    assert.ok(v1.body.name, 'burn returns the proven name');

    const v2 = await call('GET', `/api/handoff/verify?nonce=${nonce}`);
    assert.strictEqual(v2.body.ok, false, 'replay is not ok');
    assert.strictEqual(v2.body.burned, true, 'replay flagged burned');

    const v3 = await call('GET', '/api/handoff/verify?nonce=deadbeefdeadbeefdeadbeefdeadbeef');
    assert.strictEqual(v3.body.ok, false);
    assert.strictEqual(v3.body.reason, 'unknown nonce');
  });

  test('rejects a dest that does not match the configured door', async () => {
    const { kp, pub } = await dreamerKeypair();
    const nonce = crypto.randomBytes(16).toString('hex');
    const exp = Date.now() + 60000;
    const ts = Date.now();
    const { sig } = await signCore(kp, DOOR, 'https://evil.example', nonce, exp, ts);
    const mint = await call('POST', '/api/handoff/mint', { door: DOOR, dest: 'https://evil.example', exp, nonce, ts, user: { pub, sig } });
    assert.strictEqual(mint.status, 400, 'mismatched dest is 400');
  });

  test('rejects an unconfigured door', async () => {
    const { kp, pub } = await dreamerKeypair();
    const nonce = crypto.randomBytes(16).toString('hex');
    const exp = Date.now() + 60000;
    const ts = Date.now();
    const { sig } = await signCore(kp, 'forge', 'https://myscape.fun/forge', nonce, exp, ts);
    const mint = await call('POST', '/api/handoff/mint', { door: 'forge', dest: 'https://myscape.fun/forge', exp, nonce, ts, user: { pub, sig } });
    assert.strictEqual(mint.status, 404, 'unconfigured door is 404');
  });

  test('refuses to mint when the console door is disabled', async () => {
    await call('POST', '/api/handoff/config', { enabled: false }, owner);
    const { kp, pub } = await dreamerKeypair();
    const nonce = crypto.randomBytes(16).toString('hex');
    const exp = Date.now() + 60000;
    const ts = Date.now();
    const { sig } = await signCore(kp, DOOR, DEST, nonce, exp, ts);
    const mint = await call('POST', '/api/handoff/mint', { door: DOOR, dest: DEST, exp, nonce, ts, user: { pub, sig } });
    assert.strictEqual(mint.status, 403, 'disabled door refuses mint');
  });

  test('status never leaks the private key', async () => {
    const s = await call('GET', '/api/handoff/status');
    assert.strictEqual(s.body.key.present, true);
    assert.ok(!('priv' in s.body.key), 'status omits priv');
    const sp = await call('GET', '/api/handoff/source-pub', null, owner);
    assert.ok(sp.body.pub, 'source-pub returns the pub');
    assert.ok(!sp.body.priv, 'source-pub omits priv');
  });
});
