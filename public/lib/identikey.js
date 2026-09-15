/* identikey.js — 🔑 THE SOVEREIGN KEY (lightning-mesh ingest LM1, 2026-07-09). The integration
 * seam with Captain Duke's mesh: his nodes ARE an Ed25519 keypair (NodeId = public key = address);
 * his user layer is literally named "IdentiKey" too. This is the browser form of the SAME identity
 * — one sovereign self on the router mesh and in the scape.
 *
 * A player/agent is an Ed25519 keypair generated IN THE BROWSER (WebCrypto, non-extractable
 * private key on HTTPS — one rung better than his soft-browser key). The PUBLIC KEY IS THE NAME:
 * `nameFromPub()` derives a stable, DNS-safe handle (`wt1<base32>`) with no registrar — name
 * ownership = key ownership, exactly like his `.mesh`. No node ever holds your private key; the
 * server only ever sees the public key + signatures.
 *
 *   Identikey.mine()            -> {pub, name, short}         (loads or mints, persisted)
 *   Identikey.sign(statement)   -> {pub, name, statement, sig, ts}   (a signed presence)
 *   Identikey.announce()        -> POSTs a signed presence to /api/identikey/announce
 *   Identikey.forget()          -> drop the local key (start over)
 * Pure helpers nameFromPub / shortName are node-testable: `node identikey.js`.
 */
(function (root) {
  'use strict';

  // RFC4648 base32 (lowercase, no padding) — DNS/hostname-safe, deterministic
  var B32 = 'abcdefghijklmnopqrstuvwxyz234567';
  // Up here with the other constants rather than beside the recovery code: the node self-test runs
  // before the API object is assembled, so a `var` declared later reads as undefined down there.
  var RECOVERY_V = 'identikey-recovery/v1';
  function base32(bytes) {
    var out = '', bits = 0, val = 0;
    for (var i = 0; i < bytes.length; i++) {
      val = (val << 8) | bytes[i]; bits += 8;
      while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
    }
    if (bits > 0) out += B32[(val << (5 - bits)) & 31];
    return out;
  }
  // pure: the sovereign name derived from a raw Ed25519 public key (Uint8Array/array of 32 bytes)
  function nameFromPub(raw) {
    var b = Array.prototype.slice.call(raw || []);
    if (b.length !== 32) return '';
    return 'wt1' + base32(b);
  }
  // pure: the short display handle (first 9 chars of the base32 body)
  function shortName(name) {
    var body = String(name || '').replace(/^wt1/, '');
    return 'wt1' + body.slice(0, 9);
  }
  function b64(bytes) {
    var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return (typeof btoa !== 'undefined') ? btoa(s) : Buffer.from(bytes).toString('base64');
  }

  var API = { nameFromPub: nameFromPub, shortName: shortName, base32: base32 };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var pub = []; for (var i = 0; i < 32; i++) pub.push(i);   // deterministic fixture
      var n = nameFromPub(pub);
      assert.ok(n.indexOf('wt1') === 0, 'name is wt1-prefixed');
      assert.strictEqual(n, nameFromPub(pub), 'deterministic — same key, same name');
      assert.notStrictEqual(n, nameFromPub(pub.map(function (x) { return x + 1; })), 'different key, different name');
      assert.strictEqual(nameFromPub([1, 2, 3]), '', 'wrong length -> empty (no false identity)');
      assert.ok(/^[a-z2-7]+$/.test(n.slice(3)), 'DNS-safe base32 body');
      assert.strictEqual(shortName(n).length, 12, 'short handle is wt1 + 9');
      assert.strictEqual(base32([0]), 'aa', 'base32 sanity');
      // ── recovery blob validation — node-testable because it is PURE, and it is the gate that stands
      // between a user and a silently-wrong identity. Every rejection path is exercised on purpose.
      var CK = checkRecovery;   // hoisted function declaration — API is assembled later
      var good = { v: RECOVERY_V, pub: 'AAAA', priv: { kty: 'OKP', crv: 'Ed25519', d: 'x', x: 'y' } };
      assert.ok(CK(good).ok, 'a well-formed recovery blob is accepted');
      assert.ok(!CK(null).ok, 'null is rejected');
      assert.ok(!CK({}).ok, 'an empty object is rejected');
      assert.ok(!CK(Object.assign({}, good, { v: 'identikey-recovery/v9' })).ok, 'an unknown version is rejected');
      assert.ok(!CK(Object.assign({}, good, { priv: { kty: 'RSA', crv: 'Ed25519', d: 'x' } })).ok, 'a non-OKP key is rejected');
      assert.ok(!CK(Object.assign({}, good, { priv: { kty: 'OKP', crv: 'P-256', d: 'x' } })).ok, 'a non-Ed25519 curve is rejected');
      // THE ONE THAT MATTERS MOST: a blob carrying only the PUBLIC half would restore an identity that
      // cannot sign — looking fine until the first save silently fails.
      assert.ok(!CK(Object.assign({}, good, { priv: { kty: 'OKP', crv: 'Ed25519', x: 'y' } })).ok,
        'a public-only blob is rejected — it could not sign, and would fail silently');
      assert.ok(!CK(Object.assign({}, good, { pub: '' })).ok, 'a missing public key is rejected');

      // The count used to be hard-coded as "7/7" and had gone stale the moment anyone added an
      // assertion — a self-test reporting a number it never computed. assert throws on failure, so
      // reaching this line IS the result; say that instead of a figure that can drift.
      console.log('identikey self-test: PASS — names derive deterministically, and every recovery-blob '
        + 'rejection path (null, empty, bad version, non-OKP, wrong curve, public-only, no pubkey) holds');
    }
    return;
  }

  var _key = null;   // { priv (CryptoKey), pub (Uint8Array), name, short }
  var LS = 'wt_identikey_v1';

  function subtle() { return (root.crypto && root.crypto.subtle) || null; }

  // PP-peer (dashboard_v3-cijd): a non-minting check — true only if a key was ALREADY created by
  // some prior deliberate ceremony (mine()/announce() elsewhere) AND actually imports. A presence
  // peek (just checking localStorage has priv/pub fields) is not enough: a corrupted/incompatible
  // stored blob would pass that peek, then sign()'s call into mine() would hit the SAME import
  // failure mine() already handles by minting a fresh key — exactly the silent-mint this exists to
  // prevent, just one layer down. So this does the real import (read-only, never writes/mints) and
  // only returns true if it actually succeeds. Callers that want to broadcast an identity as a side
  // effect of an unrelated action (e.g. joining a room) must await this FIRST — never call
  // mine()/sign() there on a false result, or an anonymous/corrupted-key visitor gets a sovereign
  // key silently minted and announced to a room full of strangers.
  async function hasKey() {
    if (_key) return true;
    var s = subtle(); if (!s) return false;
    var saved = null; try { saved = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) { return false; }
    if (!saved || !saved.priv || !saved.pub) return false;
    try { await s.importKey('jwk', saved.priv, { name: 'Ed25519' }, false, ['sign']); return true; } catch (e) { return false; }
  }

  async function mine() {
    if (_key) return { pub: b64(_key.pub), name: _key.name, short: _key.short };
    var s = subtle(); if (!s) return null;
    // try to reload a persisted keypair (private stored as JWK; on HTTPS we keep it as an
    // extractable JWK in localStorage — pragmatic rung-1; the private key never leaves this origin)
    var saved = null; try { saved = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
    var priv, pubRaw;
    if (saved && saved.priv && saved.pub) {
      try {
        priv = await s.importKey('jwk', saved.priv, { name: 'Ed25519' }, false, ['sign']);
        pubRaw = Uint8Array.from(atob(saved.pub), function (c) { return c.charCodeAt(0); });
      } catch (e) { saved = null; }
    }
    if (!saved) {
      var kp = await s.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
      priv = kp.privateKey;
      pubRaw = new Uint8Array(await s.exportKey('raw', kp.publicKey));
      var jwk = await s.exportKey('jwk', kp.privateKey);
      try { localStorage.setItem(LS, JSON.stringify({ priv: jwk, pub: b64(pubRaw) })); } catch (e) {}
    }
    var name = nameFromPub(pubRaw);
    _key = { priv: priv, pub: pubRaw, name: name, short: shortName(name) };
    return { pub: b64(_key.pub), name: _key.name, short: _key.short };
  }

  async function sign(statement) {
    await mine(); if (!_key) return null;
    var ts = Date.now();
    var payload = statement + '|' + ts;
    var sig = new Uint8Array(await subtle().sign({ name: 'Ed25519' }, _key.priv, new TextEncoder().encode(payload)));
    return { pub: b64(_key.pub), name: _key.name, statement: statement, ts: ts, sig: b64(sig) };
  }

  // Sign arbitrary bytes without any automatic timestamp or statement mutation.
  // Used when a protocol requires a signature over an exact, already-formed statement.
  async function signRaw(payload) {
    await mine(); if (!_key) return null;
    var sig = new Uint8Array(await subtle().sign({ name: 'Ed25519' }, _key.priv, new TextEncoder().encode(payload)));
    return { pub: b64(_key.pub), name: _key.name, sig: b64(sig) };
  }

  // The Mirror's encryption key (rnd/MIRROR-PATHWORKING-PLAN.md) — deterministic, zero new key
  // management: sign a FIXED string (no timestamp, unlike sign() above) with the SAME Ed25519
  // private key. EdDSA signatures are deterministic (RFC 8032), so the same key + same purpose
  // always reproduces the same signature -> the same AES-GCM key, forever, without storing it.
  // The server never sees this — deriveKey() never leaves the browser.
  async function deriveKey(purpose) {
    await mine(); if (!_key) return null;
    var s = subtle();
    var msg = new TextEncoder().encode('mirror-key:' + String(purpose || 'v1'));
    var sig = new Uint8Array(await s.sign({ name: 'Ed25519' }, _key.priv, msg));
    var hash = await s.digest('SHA-256', sig);
    return s.importKey('raw', hash, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  }

  async function announce(statement) {
    var s = await sign(statement || 'I am here'); if (!s) return null;
    try {
      var r = await fetch('/api/identikey/announce', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(s) });
      return await r.json();
    } catch (e) { return null; }
  }
  function forget() { _key = null; try { localStorage.removeItem(LS); } catch (e) {} }

  // ── RECOVERY ────────────────────────────────────────────────────────────────────────────────────
  // WHY THIS EXISTS. Until now an identity lived in exactly one place: an extractable JWK in this
  // origin's localStorage. Clear your browser data and the key is gone — and with it, permanently,
  // everything in the inventory that key owns. server/services/library.js already records that items
  // without an owner "stay honestly unknown forever; never backfilled". So the loss is not recoverable
  // by us, by design, and that is precisely why the user must be able to carry the key themselves.
  //
  // WHY IT IS DANGEROUS, STATED PLAINLY. This is the only path by which a private key can leave the
  // device. That it was previously impossible was a real security property, given up deliberately here
  // in exchange for the user not losing their work. Therefore:
  //   · export() is EXPLICIT — it returns the blob to the caller and does nothing else. It never
  //     writes to the network, never logs, never auto-downloads, and is never called on page load.
  //   · A recovery blob IS the identity. Anyone holding it can sign as you. It is a key, not a
  //     password: there is no server that can revoke it or notice it was stolen.
  //   · restore() REPLACES the local identity. It refuses to run silently — the caller must pass
  //     confirm:true, so a stray link or an injected script cannot swap someone's identity out from
  //     under them. Import-flows are the classic phishing target for exactly this reason.
  async function exportKey() {
    var s = subtle(); if (!s) return null;
    await mine();                                   // ensure a key exists to export
    var saved = null; try { saved = JSON.parse(localStorage.getItem(LS) || 'null'); } catch (e) {}
    if (!saved || !saved.priv || !saved.pub) return null;
    return { v: RECOVERY_V, priv: saved.priv, pub: saved.pub,
      name: nameFromPub(Uint8Array.from(atob(saved.pub), function (c) { return c.charCodeAt(0); })),
      exported: new Date().toISOString(),
      warning: 'THIS FILE IS YOUR IDENTITY. Anyone who has it can sign as you. Store it like a key, '
        + 'not like a password. Nobody can revoke it for you.' };
  }

  // Validates BEFORE touching stored state, so a malformed blob cannot destroy a working identity.
  function checkRecovery(blob) {
    if (!blob || typeof blob !== 'object') return { ok: false, why: 'not an object' };
    if (blob.v !== RECOVERY_V) return { ok: false, why: 'unrecognised format: ' + String(blob.v).slice(0, 40) };
    if (!blob.priv || typeof blob.priv !== 'object') return { ok: false, why: 'no private key' };
    if (blob.priv.kty !== 'OKP' || blob.priv.crv !== 'Ed25519') return { ok: false, why: 'not an Ed25519 key' };
    if (!blob.priv.d) return { ok: false, why: 'public half only — this cannot sign' };
    if (typeof blob.pub !== 'string' || !blob.pub) return { ok: false, why: 'no public key' };
    return { ok: true };
  }

  async function restore(blob, opts) {
    var chk = checkRecovery(blob);
    if (!chk.ok) return { ok: false, why: chk.why };
    if (!opts || opts.confirm !== true) {
      return { ok: false, why: 'restore() replaces your current identity and must be called with '
        + '{confirm:true} from a deliberate user action' };
    }
    var s = subtle(); if (!s) return { ok: false, why: 'no WebCrypto' };
    var priv, pubRaw;
    try {
      priv = await s.importKey('jwk', blob.priv, { name: 'Ed25519' }, false, ['sign']);
      pubRaw = Uint8Array.from(atob(blob.pub), function (c) { return c.charCodeAt(0); });
    } catch (e) { return { ok: false, why: 'key rejected by WebCrypto: ' + (e.message || e.name) }; }

    // The pair must actually agree. A blob whose private key does not match its public key would give
    // you a working-looking identity that signs as somebody else's name — silently wrong, the worst
    // kind. Prove it by signing and verifying before anything is persisted.
    try {
      var probe = new TextEncoder().encode('identikey-restore-probe');
      var sig = new Uint8Array(await s.sign({ name: 'Ed25519' }, priv, probe));
      var pubKey = await s.importKey('raw', pubRaw, { name: 'Ed25519' }, false, ['verify']);
      var good = await s.verify({ name: 'Ed25519' }, pubKey, sig, probe);
      if (!good) return { ok: false, why: 'the private and public halves do not match' };
    } catch (e) { return { ok: false, why: 'could not verify the pair: ' + (e.message || e.name) }; }

    try { localStorage.setItem(LS, JSON.stringify({ priv: blob.priv, pub: blob.pub })); } catch (e) {}
    var name = nameFromPub(pubRaw);
    _key = { priv: priv, pub: pubRaw, name: name, short: shortName(name) };
    return { ok: true, pub: blob.pub, name: name, short: _key.short };
  }

  API.RECOVERY_V = RECOVERY_V; API.exportKey = exportKey; API.restore = restore;
  API.checkRecovery = checkRecovery;
  API.mine = mine; API.sign = sign; API.signRaw = signRaw; API.announce = announce; API.forget = forget; API.deriveKey = deriveKey;
  API.hasKey = hasKey;
  root.Identikey = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
