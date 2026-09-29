'use strict';
/* identikey.js — 🔑 the sovereign-key registry (lightning-mesh ingest LM1, 2026-07-09). The
 * server half of the IdentiKey seam with Duke's mesh: a browser mints an Ed25519 keypair, the
 * public key IS the name (derived, no registrar), and here we VERIFY signed presences and keep a
 * public-key → name binding. We only ever store PUBLIC keys — no node holds a private key
 * (Duke's invariant, honored). Additive: sits alongside Supabase, replaces nothing.
 *
 *   POST /api/identikey/announce  { pub, name, statement, ts, sig }  -> verifies the Ed25519 sig
 *        over "statement|ts" with the raw pub; checks name === nameFromPub(pub) (a key can only
 *        claim ITS derived name — no impersonation); first-writer-wins on the name (a later key
 *        can't steal an existing name). Records {name, pub, firstSeen, lastSeen, count}.
 *   GET  /api/identikey/:name     -> the public binding (who is this key) or 404
 *   GET  /api/identikey           -> the roll of sovereign keys seen (public, PII-free)
 */
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');

// mirror the client's pure derivation EXACTLY (identikey.js) — same name from same key, both sides
const B32 = 'abcdefghijklmnopqrstuvwxyz234567';
function base32(bytes) {
  let out = '', bits = 0, val = 0;
  for (let i = 0; i < bytes.length; i++) { val = (val << 8) | bytes[i]; bits += 8; while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; } }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
function nameFromPub(raw) { const b = Array.from(raw || []); return b.length === 32 ? 'wt1' + base32(b) : ''; }

async function verifySig(pubB64, statement, ts, sigB64) {
  try {
    const pubRaw = Buffer.from(String(pubB64), 'base64');
    if (pubRaw.length !== 32) return { ok: false, why: 'bad pubkey length' };
    if (nameFromPub(pubRaw) === '') return { ok: false, why: 'bad pubkey' };
    if (pubRaw.every((x) => x === 0)) return { ok: false, why: 'zero pubkey (small-order point)' };
    const sig = Buffer.from(String(sigB64), 'base64');
    if (sig.length !== 64) return { ok: false, why: 'bad sig length' };
    if (sig.every((x) => x === 0)) return { ok: false, why: 'zero signature' };
    const key = await webcrypto.subtle.importKey('raw', pubRaw, { name: 'Ed25519' }, false, ['verify']);
    // The caller may pass either a plain statement (legacy) or the full signed statement that
    // already embeds the timestamp. Preserve backwards compatibility by appending |ts only when
    // it is not already present.
    const s = String(statement || '');
    const full = s.endsWith('|' + ts) ? s : s + '|' + ts;
    const payload = new TextEncoder().encode(full);
    const ok = await webcrypto.subtle.verify({ name: 'Ed25519' }, key, sig, payload);
    return { ok, name: nameFromPub(pubRaw) };
  } catch (e) { return { ok: false, why: 'verify error' }; }
}

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'identikeys.json');
  let keys = {};
  try { keys = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { keys = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(keys, null, 2)); } catch (e) {} }

  app.post('/api/identikey/announce', async (req, res) => {
    const b = req.body || {};
    if (!b.pub || !b.name || !b.sig || !b.statement || typeof b.ts !== 'number') return res.status(400).json({ error: 'pub, name, statement, ts, sig required' });
    // freshness: reject a presence more than 5 minutes skewed (replay bound)
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale presence (ts skew > 5m)' });
    const v = await verifySig(b.pub, b.statement, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: 'signature did not verify', why: v.why });
    // a key may ONLY claim the name derived from itself — no impersonation
    if (b.name !== v.name) return res.status(400).json({ error: 'name does not derive from key' });
    const now = new Date().toISOString();
    const existing = keys[b.name];
    // first-writer-wins on the name: a different key cannot take an existing name
    if (existing && existing.pub !== b.pub) return res.status(409).json({ error: 'name held by another key (first-writer-wins)' });
    if (existing) { existing.lastSeen = now; existing.count = (existing.count || 1) + 1; existing.statement = String(b.statement).slice(0, 200); }
    else { keys[b.name] = { name: b.name, pub: b.pub, firstSeen: now, lastSeen: now, count: 1, statement: String(b.statement).slice(0, 200) }; }
    if (Object.keys(keys).length > 5000) { const oldest = Object.keys(keys).sort((a, c) => String(keys[a].firstSeen).localeCompare(keys[c].firstSeen))[0]; delete keys[oldest]; }
    save();
    res.json({ success: true, name: b.name, sovereign: true, seen: keys[b.name].count });
  });

  app.get('/api/identikey/:name', (req, res) => {
    const k = keys[String(req.params.name)];
    if (!k) return res.status(404).json({ error: 'no such sovereign key' });
    res.json({ success: true, key: k });
  });

  app.get('/api/identikey', (req, res) => {
    res.json({ success: true, count: Object.keys(keys).length, keys: Object.values(keys).slice(-50).map(k => ({ name: k.name, short: 'wt1' + k.name.replace(/^wt1/, '').slice(0, 9), firstSeen: k.firstSeen, lastSeen: k.lastSeen, seen: k.count, statement: k.statement })) });
  });

  console.log('[identikey] /api/identikey ready — ' + Object.keys(keys).length + ' sovereign key(s)');
  return { nameFromPub, verifySig };
};

module.exports.nameFromPub = nameFromPub;
module.exports.verifySig = verifySig;

// self-test: node server/services/identikey.js
if (require.main === module) {
  const assert = require('assert');
  (async () => {
    const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const pub = Buffer.from(await webcrypto.subtle.exportKey('raw', kp.publicKey));
    const name = nameFromPub(pub);
    const ts = Date.now();
    const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, new TextEncoder().encode('hello|' + ts)));
    const good = await verifySig(pub.toString('base64'), 'hello', ts, sig.toString('base64'));
    assert.ok(good.ok && good.name === name, 'valid signed presence verifies');
    const tampered = await verifySig(pub.toString('base64'), 'HELLO', ts, sig.toString('base64'));
    assert.strictEqual(tampered.ok, false, 'tampered statement fails');
    const badpub = await verifySig(Buffer.alloc(32, 9).toString('base64'), 'hello', ts, sig.toString('base64'));
    assert.strictEqual(badpub.ok, false, 'wrong key fails');
    assert.strictEqual((await verifySig('AAA', 'x', ts, sig.toString('base64'))).ok, false, 'short pubkey fails');
    console.log('identikey(server) self-test: 4/4 OK');
  })().catch(e => { console.error('FAIL', e); process.exit(1); });
}
