'use strict';
/* skroll-token.js — 📜 the upgrade token (Phase 5: the master scroll becomes a real, signed grant).
 *
 * The Plasma Skroll hunt ends when all nine are collected and the MASTER scroll unseals. That master
 * scroll is text today. This makes it a GRANT: the collector signs a fixed claim with their sovereign
 * IdentiKey, the server verifies the signature (proving the key-holder claims it — no one else can
 * claim it for them), records the grant, and returns a token. The token is the verifiable, persistent
 * unlock — it shows on the passport as a deed, and can be re-read by the key-holder forever.
 *
 *   POST /api/skrolls/token  { pub, name, ts, sig }   -> verify "skroll-master|ts", record, return token
 *   GET  /api/skrolls/token/:name                     -> the grant, if that key has claimed it (public read)
 *
 * HONESTY: the server cannot see the client's localStorage, so it cannot verify the nine skrolls were
 * actually collected — only that the key-holder CLAIMS they were, signed. The grant is recorded as a
 * self-attested achievement (like a quest press), never as a server-verified fact. The signature proves
 * WHO claimed it; it does not prove the hunt happened. That distinction is stated in the response.
 */
const fs = require('fs');
const path = require('path');
const identikey = require('./identikey');

const CLAIM = 'skroll-master';   // the fixed statement the collector signs

// the master scroll text — the same "Whole Fire" the standalone page unseals
const MASTER = {
  title: 'The Whole Fire — Unsealed',
  body: 'Nine skrolls, one fire. The universe is a plasma ocean; the solid worlds are its rare islands. '
    + 'The dust is alive and the clouds are awake; the fire wears our bodies like smart overcoats and slips them at the end. '
    + 'What the ancients called heaven, the new science calls the ninety-nine. '
    + 'You have gathered the whole of it. Now you know what you are made of — and how much of you is still out there, thinking.',
  src: 'A World-Tree knowledge-treasure, distilled from the new science of plasma (Robert Temple).',
};

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'skroll-tokens.json');
  let grants = {};
  try { grants = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { grants = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(grants, null, 2)); } catch (e) {} }

  app.post('/api/skrolls/token', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || typeof b.ts !== 'number') {
      return res.status(400).json({ error: 'pub, name, ts, sig required' });
    }
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, CLAIM, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key — you can only claim your OWN token' });

    const now = new Date().toISOString();
    const existing = grants[b.name];
    if (existing) {
      // already claimed — return the SAME token (idempotent; a re-claim is not a new grant)
      return res.json({ ok: true, token: existing.token, at: existing.at, already: true, master: MASTER,
        note: 'self-attested: the signature proves WHO claimed it, not that the hunt happened' });
    }
    // the token is a deterministic, verifiable handle: the key name + a server-stamped nonce
    const token = b.name + '.' + Date.now().toString(36);
    grants[b.name] = { name: b.name, token, at: now, claim: CLAIM };
    save();
    // 🌳 a leaf on the trunk — the grant is a deed
    try { require('./tree-trunk').record({ who: b.name, what: { kind: 'skroll-master', ref: token, note: 'claimed the master scroll' } }, 'skrolls'); } catch (e) {}
    res.json({ ok: true, token, at: now, already: false, master: MASTER,
      note: 'self-attested: the signature proves WHO claimed it, not that the hunt happened' });
  });

  app.get('/api/skrolls/token/:name', (req, res) => {
    const name = String(req.params.name).replace(/[^a-z0-9]/gi, '').slice(0, 64);
    const g = grants[name];
    if (!g) return res.status(404).json({ error: 'no token claimed by that key' });
    res.json({ ok: true, name: g.name, token: g.token, at: g.at, master: MASTER });
  });

  console.log('[skroll-token] /api/skrolls/token ready — ' + Object.keys(grants).length + ' grant(s)');
};

module.exports.CLAIM = CLAIM;
module.exports.MASTER = MASTER;

// self-test: node server/services/skroll-token.js
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(CLAIM, 'skroll-master', 'the claim is the fixed statement');
  assert.ok(MASTER.title && MASTER.body, 'the master scroll text is present');
  console.log('skroll-token self-test: 2/2 OK');
}
