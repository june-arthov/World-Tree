// mirror.js — the Mirror: always-private ReflectionEntry store (rnd/MIRROR-PATHWORKING-PLAN.md,
// bd dashboard_v3-y0vo.7). Reflections are unconditionally private (Decision 3, 2026-08-05) — no
// visibility tier exists or is ever needed. The server only ever sees `ciphertext` (client-side
// AES-GCM, key derived from the IdentiKey private key via Identikey.deriveKey — see
// public/farmforge/lib/identikey.js) and cannot decrypt it.
//
// Unlike identikey/passport/hypersigil (public reads by name), listing here is a SIGNED POST, not
// a plain GET — even though the server can't read the ciphertext, an unauthenticated GET-by-name
// would still leak metadata (entry count, domains touched, write cadence) to anyone. Proof of
// identity is required to read your own list, same signature mechanism as writing.
//
//   POST /api/mirror/reflect  { pub, name, statement, ts, sig }
//        statement = {"domain":"origin|shadow|polarities|vessel|flow|fire|values|capabilities|telos",
//                      "ciphertext":"base64","keyVersion":1}
//        Always appends a NEW entry (a journal, never overwrites) — per the "ongoing practice,
//        versioned entries" decision.
//   POST /api/mirror/list     { pub, name, statement, ts, sig }  statement = "list-mirror"
//        -> the caller's own entries (still ciphertext; only the owner's client can decrypt)
//   POST /api/mirror/coherence  { pub, name, statement, ts, sig }  statement = "coherence"
//        -> Phase 5's honest, PRIVATE, self-facing "diminish entropy" score (never public — it's
//        derived from your own Mirror cadence, which nobody but you can even ask about). See
//        public/farmforge/lib/coherence.js for the pure scoring function.
'use strict';
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
const coherence = require('../../public/farmforge/lib/coherence.js');

const DOMAINS = ['origin', 'shadow', 'polarities', 'vessel', 'flow', 'fire', 'values', 'capabilities', 'telos'];
const MAX_CIPHERTEXT_B64 = 40000;   // ~30KB raw — generous for a journal entry, bounded against abuse

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'mirror.json');
  let entries = [];
  try { entries = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { entries = []; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(entries, null, 2)); } catch (e) {} }
  function newId() { return 're_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }

  // status codes match the sibling pattern (identikey.js/passport.js/alliance.js) exactly:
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
  // NEVER include ciphertext-adjacent secrets beyond what's already public knowledge (none) —
  // this projection is what /list returns; kept as its own function so a future field can't leak
  // by accident if the raw stored record grows extra bookkeeping.
  function projected(e) { return { id: e.id, domain: e.domain, ciphertext: e.ciphertext, keyVersion: e.keyVersion, createdAt: e.createdAt, updatedAt: e.updatedAt }; }

  app.post('/api/mirror/reflect', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const stmt = parseStatement(b.statement);
    if (!stmt || !stmt.domain || !stmt.ciphertext) return res.status(400).json({ error: 'statement must be JSON {"domain":"...","ciphertext":"base64","keyVersion":1}' });
    if (DOMAINS.indexOf(stmt.domain) === -1) return res.status(400).json({ error: 'domain must be one of: ' + DOMAINS.join('|') });
    const ciphertext = String(stmt.ciphertext);
    if (ciphertext.length > MAX_CIPHERTEXT_B64) return res.status(413).json({ error: 'reflection too large (cap ' + MAX_CIPHERTEXT_B64 + ' base64 chars)' });
    const keyVersion = Number.isInteger(stmt.keyVersion) ? stmt.keyVersion : 1;
    const now = new Date().toISOString();
    const rec = { id: newId(), wt1: v.name, domain: stmt.domain, ciphertext, keyVersion, createdAt: now, updatedAt: now };
    entries.push(rec);
    save();
    res.json({ success: true, entry: projected(rec) });
  });

  app.post('/api/mirror/list', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const mine = entries.filter((e) => e.wt1 === v.name).map(projected);
    res.json({ success: true, count: mine.length, entries: mine });
  });

  app.post('/api/mirror/coherence', async (req, res) => {
    const b = req.body || {};
    const v = await verified(b);
    if (!v.ok) return res.status(v.status).json({ error: v.why });
    const cutoff = Date.now() - 28 * 24 * 60 * 60 * 1000;
    const days = new Set();
    entries.filter((e) => e.wt1 === v.name).forEach((e) => {
      const t = new Date(e.createdAt).getTime();
      if (t >= cutoff) days.add(new Date(e.createdAt).toISOString().slice(0, 10));   // one calendar day, however many entries that day
    });
    let alliances = [];
    try { alliances = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'alliances.json'), 'utf8')); } catch (e) { alliances = []; }
    const mineAlliances = alliances.filter((a) => a.members.indexOf(v.name) !== -1);
    const active = mineAlliances.filter((a) => a.status === 'active').length;
    const dissolved = mineAlliances.filter((a) => a.status === 'dissolved').length;
    res.json({ success: true, coherence: coherence.coherenceFor({ daysActive28: days.size, alliancesActive: active, alliancesDissolved: dissolved }) });
  });

  console.log('[mirror] /api/mirror ready — ' + entries.length + ' reflection(s), all private');
};

// self-test: node server/services/mirror.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');
  const http = require('http');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'mirror-test-'));
    const app = express();
    app.use(express.json({ limit: '2mb' }));
    require('./identikey')(app, DATA_DIR);
    module.exports(app, DATA_DIR);
    const server = app.listen(0);
    const port = server.address().port;

    function request(method, p, body) {
      return new Promise((resolve) => {
        const data = body ? JSON.stringify(body) : null;
        const r = http.request({ host: 'localhost', port, path: p, method, headers: data ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } : {} },
          (resp) => { let d = ''; resp.on('data', (c) => d += c); resp.on('end', () => { let parsed; try { parsed = JSON.parse(d); } catch (e) { parsed = null; } resolve({ status: resp.statusCode, body: parsed }); }); });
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
    await request('POST', '/api/identikey/announce', await alice.sign('hi'));
    await request('POST', '/api/identikey/announce', await bob.sign('hi'));

    // 1. bad domain rejected
    let r = await request('POST', '/api/mirror/reflect', await alice.sign(JSON.stringify({ domain: 'nonsense', ciphertext: 'AAAA' })));
    assert.strictEqual(r.status, 400, 'unknown domain rejected');

    // 2. oversized ciphertext rejected
    r = await request('POST', '/api/mirror/reflect', await alice.sign(JSON.stringify({ domain: 'shadow', ciphertext: 'A'.repeat(50000) })));
    assert.strictEqual(r.status, 413, 'oversized reflection rejected');

    // 3. a real write
    r = await request('POST', '/api/mirror/reflect', await alice.sign(JSON.stringify({ domain: 'telos', ciphertext: 'c1phert3xt==', keyVersion: 1 })));
    assert.strictEqual(r.status, 200, 'reflect ok');
    assert.strictEqual(r.body.entry.domain, 'telos');
    assert.strictEqual(r.body.entry.ciphertext, 'c1phert3xt==', 'server stores ciphertext opaquely, unmodified');

    // 4. a second write to the SAME domain — journal, not overwrite
    r = await request('POST', '/api/mirror/reflect', await alice.sign(JSON.stringify({ domain: 'telos', ciphertext: 'c1phert3xt2==', keyVersion: 1 })));
    assert.strictEqual(r.status, 200, 'second reflect ok');

    // 5. alice's list shows both entries — a journal, not a single overwritten slot
    r = await request('POST', '/api/mirror/list', await alice.sign('list-mirror'));
    assert.strictEqual(r.status, 200, 'list ok');
    assert.strictEqual(r.body.entries.length, 2, 'both entries present — append-only journal');

    // 6. bob's list is empty — no cross-contamination between owners
    r = await request('POST', '/api/mirror/list', await bob.sign('list-mirror'));
    assert.strictEqual(r.body.entries.length, 0, "bob sees none of alice's entries");

    // 7. no public/unauthenticated read path exists at all (unlike identikey/passport/hypersigil)
    r = await request('GET', '/api/mirror/' + alice.name);
    assert.strictEqual(r.status, 404, 'no such GET route exists — mirror has no public read path');

    // 8. coherence — alice has 2 entries but both TODAY -> 1 distinct day, no alliances yet
    r = await request('POST', '/api/mirror/coherence', await alice.sign('coherence'));
    assert.strictEqual(r.status, 200, 'coherence ok');
    assert.strictEqual(r.body.coherence.breakdown.allianceHealth, null, 'no alliances -> health is null');
    assert.strictEqual(r.body.coherence.score, Math.round((1 / 28) * 100), '1 distinct day of 28, no alliance component');

    // 9. bob has never written -> 0
    r = await request('POST', '/api/mirror/coherence', await bob.sign('coherence'));
    assert.strictEqual(r.body.coherence.score, 0, 'no activity at all -> 0');

    // 10. once an active alliance exists, the blend kicks in — write it directly (alliance.js's
    // own store, not mounted in this isolated test) to prove mirror.js reads the SAME file shape
    fs.writeFileSync(path.join(DATA_DIR, 'alliances.json'), JSON.stringify([{ id: 'al_1', members: [alice.name, bob.name], status: 'active' }]));
    r = await request('POST', '/api/mirror/coherence', await alice.sign('coherence'));
    assert.strictEqual(r.body.coherence.breakdown.allianceHealth, 1, 'one alliance, all active -> health 1.0');
    assert.strictEqual(r.body.coherence.score, Math.round(((1 / 28) * 0.6 + 1 * 0.4) * 100), 'blended score once an alliance exists');

    server.close();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('mirror self-test: 10/10 OK');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
