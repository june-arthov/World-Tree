// hypersigil.js — Hypersigil v1 store (rnd/MIRROR-PATHWORKING-PLAN.md, bd dashboard_v3-y0vo.7):
// the personal identity container (Ren/Bija/Tonal/Telos), forged from the Unconcealing fast pass.
// Deliberately NOT named sigil.js/mounted at /api/sigil/* — server/services/sigil.js already
// exists for a different, unrelated feature (project/guild emblems). See
// rnd/MIRROR-PATHWORKING-PLAN.md's "Terminology + brand asset" section.
//
//   POST /api/hypersigil/forge  { pub, name, statement, ts, sig }  statement = {"ren":"...","telos":"..."}
//   GET  /api/hypersigil/:name  -> the forged Hypersigil, or 404 if none yet
//   GET  /api/hypersigil        -> the roll (public, PII-free)
'use strict';
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');
const hypersigil = require('../../public/farmforge/lib/hypersigil.js');

const CLEAN = (s, n) => String(s == null ? '' : s).slice(0, n || 200);

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'hypersigils.json');
  let sigils = {};
  try { sigils = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { sigils = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(sigils, null, 2)); } catch (e) {} }

  app.post('/api/hypersigil/forge', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ error: 'pub, name, statement, ts, sig required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key' });
    let prof; try { prof = JSON.parse(b.statement); } catch (e) { return res.status(400).json({ error: 'statement must be JSON {"ren":"...","telos":"..."}' }); }
    const ren = CLEAN(prof.ren, 60);
    const telos = CLEAN(prof.telos, 300);
    if (!ren || !telos) return res.status(400).json({ error: 'ren and telos are both required to forge a Hypersigil' });
    let pubRaw;
    try { pubRaw = Array.from(Buffer.from(String(b.pub), 'base64')); } catch (e) { return res.status(400).json({ error: 'bad pubkey encoding' }); }
    const existing = sigils[b.name];
    const doc = {
      wt1: b.name,
      ren, telos,
      bija: hypersigil.bijaFor(ren, telos, pubRaw),
      tonal: hypersigil.tonalFor(pubRaw),
      glyphSeed: hypersigil.glyphSeedFor(pubRaw),
      forgedAt: (existing && existing.forgedAt) || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    sigils[b.name] = doc;
    save();
    res.json({ success: true, hypersigil: doc });
  });

  app.get('/api/hypersigil/:name', (req, res) => {
    const doc = sigils[String(req.params.name)];
    if (!doc) return res.status(404).json({ error: 'no Hypersigil forged for that key yet' });
    res.json({ success: true, hypersigil: doc });
  });

  app.get('/api/hypersigil', (req, res) => {
    const all = Object.keys(sigils).map((k) => sigils[k]);
    res.json({ success: true, count: all.length, hypersigils: all.slice(-50) });
  });

  console.log('[hypersigil] /api/hypersigil ready — ' + Object.keys(sigils).length + ' forged');
};

// self-test: node server/services/hypersigil.js
if (require.main === module) {
  const assert = require('assert');
  const os = require('os');
  const express = require('express');
  const http = require('http');

  (async () => {
    const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'hypersigil-test-'));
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
    const eve = await makeKey();
    await request('POST', '/api/identikey/announce', await alice.sign('hi'));

    // 1. missing telos rejected
    let r = await request('POST', '/api/hypersigil/forge', await alice.sign(JSON.stringify({ ren: 'Alice' })));
    assert.strictEqual(r.status, 400, 'missing telos rejected');

    // 2. forge with both fields
    r = await request('POST', '/api/hypersigil/forge', await alice.sign(JSON.stringify({ ren: 'Alice the Bold', telos: 'to build things that outlast me' })));
    assert.strictEqual(r.status, 200, 'forge ok');
    assert.strictEqual(r.body.hypersigil.ren, 'Alice the Bold');
    assert.strictEqual(r.body.hypersigil.bija.length, 6, 'bija is 6 chars');
    assert.ok(r.body.hypersigil.tonal && r.body.hypersigil.tonal.name, 'tonal assigned');
    assert.ok(r.body.hypersigil.glyphSeed && typeof r.body.hypersigil.glyphSeed.hue === 'number', 'glyph seed assigned');
    const forgedAt = r.body.hypersigil.forgedAt;

    // 3. re-forge (evolving Telos, per the "ongoing practice" decision) preserves forgedAt, updates content
    await new Promise((res2) => setTimeout(res2, 5));
    r = await request('POST', '/api/hypersigil/forge', await alice.sign(JSON.stringify({ ren: 'Alice the Bold', telos: 'a new north star' })));
    assert.strictEqual(r.body.hypersigil.telos, 'a new north star', 're-forge updates telos');
    assert.strictEqual(r.body.hypersigil.forgedAt, forgedAt, 're-forge preserves original forgedAt');

    // 4. someone else cannot forge under alice's name (signature/name mismatch)
    const forged = await eve.sign(JSON.stringify({ ren: 'Eve', telos: 'x' }));
    forged.name = alice.name;   // attempt impersonation
    r = await request('POST', '/api/hypersigil/forge', forged);
    assert.strictEqual(r.status, 400, 'cannot claim a name your key does not derive');

    // 5. public read
    r = await request('GET', '/api/hypersigil/' + alice.name);
    assert.strictEqual(r.status, 200, 'public read ok');
    assert.strictEqual(r.body.hypersigil.ren, 'Alice the Bold');

    // 6. 404 for a key that never forged
    r = await request('GET', '/api/hypersigil/' + eve.name);
    assert.strictEqual(r.status, 404, 'no hypersigil yet -> 404');

    server.close();
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    console.log('hypersigil(server) self-test: 6/6 OK');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
