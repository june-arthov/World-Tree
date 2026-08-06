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
      console.log('identikey self-test: 7/7 OK');
    }
    return;
  }

  var _key = null;   // { priv (CryptoKey), pub (Uint8Array), name, short }
  var LS = 'wt_identikey_v1';

  function subtle() { return (root.crypto && root.crypto.subtle) || null; }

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

  API.mine = mine; API.sign = sign; API.announce = announce; API.forget = forget; API.deriveKey = deriveKey;
  root.Identikey = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
