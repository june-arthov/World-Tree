'use strict';
/* identity.js — 🔑 Phase A spine of the store marketplace: a durable SERVER account bound to a
 * browser-held Ed25519 did:key. Today the store account (public/assets/account.js) lives only in
 * localStorage + IndexedDB — clear the browser and the account, its listings, and its maker DID
 * are gone. This service makes the account survive: the server stores a profile keyed by the
 * did:key, and the browser proves ownership by signing.
 *
 * Conventions — MIRROR account.js EXACTLY (these are the bytes the browser signs):
 *   - DID  = 'did:key:z' + base58( [0xed, 0x01] || raw32 )   (Ed25519 multicodec)
 *   - sign = Ed25519 over sha256( 0x00 || canon(obj) )        (the Wishing Tree leaf convention)
 *   - canon = sorted-key, recursive, no-whitespace JSON
 * This is the SAME scheme esp.js and compose.html use. It is NOT the identikey.js scheme (wt1
 * base32 names) — do not mix them.
 *
 *   POST /api/identity/register   { did, handle, email, ts, sig }  -> bind did to a server account
 *   GET  /api/identity/:did                                        -> public profile (PII-free view)
 *   POST /api/identity/update     { did, profile, ts, sig }        -> update profile (signed)
 *   POST /api/identity/challenge  { did }                          -> issue a nonce to prove ownership
 *
 * NOT here (Phase A.2, honest scope): cross-device recovery. A non-extractable browser key cannot
 * travel to a fresh device, so "sign in on device B" needs a WebAuthn passkey or a seed phrase —
 * neither is a one-liner. This file makes the account durable and proves a browser holds the key;
 * recovery is a separate, deliberate build.
 */
const fs = require('fs');
const path = require('path');
const { webcrypto } = require('crypto');

// ── base58 (Bitcoin alphabet, as in account.js) ──────────────────────────────
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const B58MAP = new Map([...B58].map((c, i) => [c, i]));
function b58encode(bytes) {
  bytes = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let zeros = 0; while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [0];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) { carry += digits[j] << 8; digits[j] = carry % 58; carry = (carry / 58) | 0; }
    while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  let out = '1'.repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}
function b58decode(str) {
  let zeros = 0; while (zeros < str.length && str[zeros] === '1') zeros++;
  const bytes = [];
  for (let i = zeros; i < str.length; i++) {
    const v = B58MAP.get(str[i]); if (v === undefined) throw new Error('bad base58');
    let carry = v;
    for (let j = 0; j < bytes.length; j++) { carry += bytes[j] * 58; bytes[j] = carry & 0xff; carry >>= 8; }
    while (carry) { bytes.push(carry & 0xff); carry >>= 8; }
  }
  const body = bytes.reverse();
  const out = new Uint8Array(zeros + body.length);
  out.set(body, zeros);
  return out;
}

// ── did:key ↔ raw pub ───────────────────────────────────────────────────────
function didFromRaw(raw) {
  const r = raw instanceof Uint8Array ? raw : new Uint8Array(raw);
  if (r.length !== 32) return '';
  const prefixed = new Uint8Array([0xed, 0x01, ...r]);
  return 'did:key:z' + b58encode(prefixed);
}
function pubFromDid(did) {
  const s = String(did || '').replace(/^did:key:z/, '');
  if (!s) return null;
  try {
    const d = b58decode(s);
    if (d[0] !== 0xed || d[1] !== 0x01) return null;
    const raw = d.subarray(2);
    return raw.length === 32 ? Buffer.from(raw) : null;
  } catch (e) { return null; }
}

// ── canonical json + digest (account.js / esp.js convention) ────────────────
function canon(v) {
  if (Array.isArray(v)) return '[' + v.map(canon).join(',') + ']';
  if (v && typeof v === 'object') {
    return '{' + Object.keys(v).sort().map((k) => JSON.stringify(k) + ':' + canon(v[k])).join(',') + '}';
  }
  return JSON.stringify(v);
}
async function digestOf(obj) {
  const payload = new Uint8Array([0, ...new TextEncoder().encode(canon(obj))]);
  return new Uint8Array(await webcrypto.subtle.digest('SHA-256', payload));
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

// ── verify: did signs obj ───────────────────────────────────────────────────
async function verify(did, obj, sigB64) {
  const raw = pubFromDid(did);
  if (!raw) return { ok: false, why: 'bad did' };
  if (raw.every((x) => x === 0)) return { ok: false, why: 'zero pubkey' };
  try {
    const sig = Buffer.from(String(sigB64 || ''), 'base64');
    if (sig.length !== 64) return { ok: false, why: 'bad sig length' };
    if (sig.every((x) => x === 0)) return { ok: false, why: 'zero signature' };
    const key = await webcrypto.subtle.importKey('raw', raw, { name: 'Ed25519' }, false, ['verify']);
    const d = await digestOf(obj);
    const ok = await webcrypto.subtle.verify({ name: 'Ed25519' }, key, sig, d);
    return { ok, why: ok ? '' : 'signature did not verify' };
  } catch (e) { return { ok: false, why: 'verify error' }; }
}

const MAX = 5000; // account roll cap, like identikey

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'identity.json');
  let accounts = {};
  try { accounts = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { accounts = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(accounts, null, 2)); } catch (e) {} }

  // a public, PII-free view of an account (a buyer sees this, not the email)
  const pubView = (a) => a && ({
    did: a.did, handle: a.handle, roles: a.roles || ['buyer'],
    avatar: a.avatar || null, bio: a.bio || null,
    createdAt: a.createdAt, updatedAt: a.updatedAt
  });

  app.post('/api/identity/register', async (req, res) => {
    const b = req.body || {};
    if (!b.did || !b.ts || !b.sig || typeof b.ts !== 'number') return res.status(400).json({ error: 'did, ts, sig required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    // sign ts too, so a captured signature cannot be replayed after the freshness window
    const doc = { did: b.did, handle: String(b.handle || '').slice(0, 40), email: String(b.email || '').toLowerCase().slice(0, 120), ts: b.ts };
    if (!doc.handle) return res.status(400).json({ error: 'handle required' });
    const v = await verify(b.did, doc, b.sig);
    if (!v.ok) return res.status(401).json({ error: v.why });
    if (pubFromDid(b.did) === null) return res.status(400).json({ error: 'did is not an Ed25519 did:key' });
    const now = new Date().toISOString();
    const existing = accounts[b.did];
    if (existing) { // idempotent re-register: update profile, keep roles + created
      existing.handle = doc.handle; existing.email = doc.email; existing.updatedAt = now;
      if (b.avatar) existing.avatar = String(b.avatar).slice(0, 400);
      if (b.bio) existing.bio = String(b.bio).slice(0, 1000);
      save();
      return res.json({ success: true, account: pubView(existing), created: false });
    }
    // an email may only bind to ONE did (anti-squat); a fresh did on a taken email is rejected
    const emailTaken = Object.values(accounts).some((a) => a.email && doc.email && a.email === doc.email);
    if (doc.email && emailTaken) return res.status(409).json({ error: 'email already bound to another account' });
    const acct = { did: b.did, handle: doc.handle, email: doc.email, roles: ['buyer'], avatar: b.avatar ? String(b.avatar).slice(0, 400) : null, bio: b.bio ? String(b.bio).slice(0, 1000) : null, createdAt: now, updatedAt: now };
    accounts[b.did] = acct;
    if (Object.keys(accounts).length > MAX) { const oldest = Object.keys(accounts).sort((x, y) => String(accounts[x].createdAt).localeCompare(accounts[y].createdAt))[0]; delete accounts[oldest]; }
    save();
    res.json({ success: true, account: pubView(acct), created: true });
  });

  app.get('/api/identity/:did', (req, res) => {
    const a = accounts[String(req.params.did)];
    if (!a) return res.status(404).json({ error: 'no such account' });
    res.json({ success: true, account: pubView(a) });
  });

  app.post('/api/identity/update', async (req, res) => {
    const b = req.body || {};
    if (!b.did || !b.ts || !b.sig || typeof b.ts !== 'number') return res.status(400).json({ error: 'did, ts, sig required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const a = accounts[b.did];
    if (!a) return res.status(404).json({ error: 'no such account — register first' });
    const doc = { did: b.did, profile: b.profile || {}, ts: b.ts };
    const v = await verify(b.did, doc, b.sig);
    if (!v.ok) return res.status(401).json({ error: v.why });
    if (b.profile) {
      if (typeof b.profile.bio === 'string') a.bio = b.profile.bio.slice(0, 1000);
      if (typeof b.profile.avatar === 'string') a.avatar = b.profile.avatar.slice(0, 400);
      if (typeof b.profile.handle === 'string' && b.profile.handle.trim()) a.handle = b.profile.handle.trim().slice(0, 40);
    }
    a.updatedAt = new Date().toISOString();
    save();
    res.json({ success: true, account: pubView(a) });
  });

  app.post('/api/identity/challenge', (req, res) => {
    const b = req.body || {};
    const did = String(b.did || '');
    if (!did) return res.status(400).json({ error: 'did required' });
    // A nonce the holder must sign to prove it still owns the key. In-memory only; 5m TTL.
    const challenge = hex(webcrypto.getRandomValues(new Uint8Array(16)));
    if (!app.locals) app.locals = {};
    app.locals.identityChallenges = app.locals.identityChallenges || {};
    app.locals.identityChallenges[did] = { challenge, at: Date.now() };
    res.json({ success: true, did, challenge, expiresMs: 5 * 60000 });
  });

  console.log('[identity] /api/identity ready — ' + Object.keys(accounts).length + ' server account(s)');
  return { didFromRaw, pubFromDid, canon, digestOf, verify };
};

module.exports.didFromRaw = didFromRaw;
module.exports.pubFromDid = pubFromDid;
module.exports.canon = canon;
module.exports.digestOf = digestOf;
module.exports.verify = verify;

// self-test: node server/services/identity.js
if (require.main === module) {
  const assert = require('assert');
  (async () => {
    const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const raw = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
    const did = didFromRaw(raw);
    assert.ok(did.startsWith('did:key:z'), 'did is multicodec did:key');
    assert.strictEqual(didFromRaw(raw), did, 'did derivation is stable');
    assert.deepStrictEqual(pubFromDid(did), Buffer.from(raw), 'pubFromDid round-trips');
    const doc = { did, handle: 'testmaker' };
    const d = await digestOf(doc);
    const sig = Buffer.from(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, d));
    const good = await verify(did, doc, sig.toString('base64'));
    assert.strictEqual(good.ok, true, 'valid signature verifies');
    const bad = await verify(did, { did, handle: 'OTHER' }, sig.toString('base64'));
    assert.strictEqual(bad.ok, false, 'tampered document fails');
    console.log('identity(server) self-test: OK — did:key round-trip + signed verify');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
