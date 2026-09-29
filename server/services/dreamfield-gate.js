/* dreamfield-gate.js — Plan 18: the birth canal into Dreamfield1.
 *
 * /api/dreamfield/gate/enter  — POST {pub, name, sig, ts, slot?} -> spawn + spatial address
 * /api/dreamfield/gate/anchor — POST {pub, name, sig, ts}       -> convert claimed mark to verified
 * /api/dreamfield/gate/pubkey — GET                              -> the server's gate signing pubkey
 *
 * The gate mints a random spawn point along the Earth–Moon orbital diameter
 * (~173,800 km from Earth center) and a human-readable spatial address bound
 * to the user's IdentiKey. Reuses identikey.js for signature verification
 * and spawn-mark.js for the birth-record ledger.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const identikey = require('./identikey');

const DATA_DIR = '/root/dashboard_v3/data'; // fallback; actual passed in mount
const SPAWN_FILE = (d) => path.join(d || DATA_DIR, 'spawn-marks.json');
const HARNESS_FILE = (d) => path.join(d || DATA_DIR, 'dreamfield-harness.json');
const GATE_KEY_FILE = (d) => path.join(d || DATA_DIR, 'gate-key.json');

// Field scale: 1 scene unit = 63.71 km (matches dreamfield1 lexicon)
const KM_PER_UNIT = 63.71;
const GATE_DISTANCE_KM = 173800; // ~108,000 miles from Earth center
const SECTOR_COUNT = 12;

// Deterministic seeded RNG (Mulberry32) so re-rolls are reproducible for a given seed.
function mulberry32(seed) {
  let t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), t | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function seedFrom(name, now) {
  const h = crypto.createHash('sha256').update(String(name) + String(now)).digest();
  return h.readUInt32LE(0);
}
function gateSpawn(name) {
  const now = Date.now();
  const rng = mulberry32(seedFrom(name, now));
  const sector = Math.floor(rng() * SECTOR_COUNT);
  const angle = (sector + rng()) * (Math.PI * 2 / SECTOR_COUNT);
  const distanceKm = GATE_DISTANCE_KM + (rng() - 0.5) * 20000; // ±10,000 km jitter
  const heightKm = (rng() - 0.5) * 10000;
  const unitsPerKm = 1 / KM_PER_UNIT;
  return {
    x: Math.cos(angle) * distanceKm * unitsPerKm,
    y: heightKm * unitsPerKm,
    z: Math.sin(angle) * distanceKm * unitsPerKm,
    sector,
    ring: 2,
    distanceKm,
    facing: 'earth',
  };
}
function spatialAddress(name, spawn) {
  return `df1:gate:${name}:sector-${spawn.sector}-ring-${spawn.ring}`;
}

// Load or create a server gate signing key (Ed25519). We reuse webcrypto for portability.
async function loadOrCreateGateKey(file) {
  try {
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
      const pub = Buffer.from(raw.pub, 'base64');
      const priv = await require('crypto').webcrypto.subtle.importKey('jwk', raw.priv, { name: 'Ed25519' }, false, ['sign']);
      return { pub, pubB64: raw.pub, priv };
    }
  } catch (e) {}
  const { webcrypto } = require('crypto');
  const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
  const pubRaw = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
  const privJwk = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
  const pubB64 = Buffer.from(pubRaw).toString('base64');
  const record = { pub: pubB64, priv: privJwk, created: new Date().toISOString() };
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, JSON.stringify(record, null, 2), { mode: 0o600 });
  } catch (e) {}
  const priv = await webcrypto.subtle.importKey('jwk', privJwk, { name: 'Ed25519' }, false, ['sign']);
  return { pub: pubRaw, pubB64, priv };
}

async function serverSign(gateKey, payload) {
  const { webcrypto } = require('crypto');
  const enc = new TextEncoder().encode(payload);
  const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'Ed25519' }, gateKey.priv, enc));
  return Buffer.from(sig).toString('base64');
}

module.exports = function mount(app, DATA_DIR) {
  const spawnFile = SPAWN_FILE(DATA_DIR);
  const harnessFile = HARNESS_FILE(DATA_DIR);
  const gateKeyFile = GATE_KEY_FILE(DATA_DIR);
  let gateKey = null;
  loadOrCreateGateKey(gateKeyFile).then(k => { gateKey = k; }).catch(() => {});

  // Triangle bus integration: announce first entries so XELA and other systems can witness.
  function announceBirth(name, address, spawn) {
    try {
      const payload = JSON.stringify({ name, address, sector: spawn.sector, ring: spawn.ring, position: [spawn.x, spawn.y, spawn.z], at: new Date().toISOString() });
      const http = require('http');
      const data = JSON.stringify({ from: 'gate', to: 'all', text: payload, channel: 'dreamfield:birth', type: 'birth' });
      const req = http.request({ hostname: '127.0.0.1', port: 3000, path: '/api/triangle/say', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) } }, () => {});
      req.write(data); req.end();
    } catch (e) {}
  }

  function loadSpawns() {
    try { if (fs.existsSync(spawnFile)) return JSON.parse(fs.readFileSync(spawnFile, 'utf8')) || {}; } catch (e) {}
    return {};
  }
  function saveSpawns(marks) {
    try {
      fs.mkdirSync(path.dirname(spawnFile), { recursive: true });
      fs.writeFileSync(spawnFile, JSON.stringify(marks, null, 2));
    } catch (e) {}
  }

  function loadHarness() {
    try { if (fs.existsSync(harnessFile)) return JSON.parse(fs.readFileSync(harnessFile, 'utf8')) || {}; } catch (e) {}
    return {};
  }
  function saveHarness(h) {
    try {
      fs.mkdirSync(path.dirname(harnessFile), { recursive: true });
      fs.writeFileSync(harnessFile, JSON.stringify(h, null, 2));
    } catch (e) {}
  }
  function touchHarness(h, name) {
    if (!h[name]) {
      h[name] = {
        createdAt: new Date().toISOString(),
        spawn: null,
        profile: { displayName: '', avatar: '', bio: '' },
        inventory: { version: 1, items: [] },
        ledger: [],
        social: { friends: [], blocked: [], invites: [] },
        prefs: { spawnOnLogin: 'last', hud: 'default' },
      };
    }
    return h[name];
  }

  async function verifyGateBody(b) {
    if (!b || !b.pub || !b.name || !b.sig || typeof b.ts !== 'number') return { ok: false, why: 'pub, name, sig, ts required' };
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return { ok: false, why: 'stale (ts skew > 5m)' };
    const v = await identikey.verifySig(b.pub, 'gate-enter|' + b.name + '|' + b.ts, b.ts, b.sig);
    if (!v.ok) return { ok: false, why: v.why || 'signature did not verify' };
    if (v.name !== b.name) return { ok: false, why: 'signature owns ' + v.name + ', not ' + b.name };
    return { ok: true, name: b.name, pub: b.pub };
  }

  // ── Public server gate pubkey ───────────────────────────────────────────────
  app.get('/api/dreamfield/gate/pubkey', async (req, res) => {
    if (!gateKey) {
      try { gateKey = await loadOrCreateGateKey(gateKeyFile); } catch (e) {}
    }
    if (!gateKey) return res.status(503).json({ error: 'gate key not ready' });
    res.json({ ok: true, pub: gateKey.pubB64 });
  });

  // ── Enter the gate ─────────────────────────────────────────────────────────
  app.post('/api/dreamfield/gate/enter', require('express').json({ limit: '16kb' }), async (req, res) => {
    const v = await verifyGateBody(req.body || {});
    if (!v.ok) return res.status(401).json({ error: v.why });
    const { name } = v;

    const spawns = loadSpawns();
    const harness = loadHarness();
    const harnessRec = touchHarness(harness, name);

    let mark = spawns[name];
    let firstEntry = false;

    if (!mark) {
      firstEntry = true;
      const spawn = gateSpawn(name);
      const address = spatialAddress(name, spawn);
      mark = {
        wt1: name,
        shell: 'gate',
        shellIndex: -1,
        bearing: 0,
        pitch: -15,
        range: Math.round(spawn.distanceKm / KM_PER_UNIT),
        at: new Date().toISOString(),
        verified: true,
        verifyWhy: 'verified at gate entry',
        gate: true,
        spawn,
        address,
      };
      spawns[name] = mark;
      saveSpawns(spawns);
      harnessRec.spawn = { address, position: [spawn.x, spawn.y, spawn.z], sector: spawn.sector, ring: spawn.ring, at: mark.at };
      harnessRec.ledger.push({ at: mark.at, event: 'first-entry', address });
      saveHarness(harness);
      announceBirth(name, address, spawn);
    } else {
      harnessRec.ledger.push({ at: new Date().toISOString(), event: 're-entry', address: mark.address });
      saveHarness(harness);
    }

    if (!gateKey) {
      try { gateKey = await loadOrCreateGateKey(gateKeyFile); } catch (e) {}
    }
    const signed = gateKey
      ? await serverSign(gateKey, JSON.stringify({ name, address: mark.address, at: mark.at }))
      : null;

    res.json({
      ok: true,
      name,
      firstEntry,
      spawn: Object.assign({}, mark.spawn || {}, {
        address: mark.address,
        bearing: mark.bearing,
        pitch: mark.pitch,
        range: mark.range,
        signed,
      }),
      harnessUrl: '/api/dreamfield/harness/' + encodeURIComponent(name),
    });
  });

  // ── Anchor / re-sign an existing mark ──────────────────────────────────────
  app.post('/api/dreamfield/gate/anchor', require('express').json({ limit: '16kb' }), async (req, res) => {
    const b = req.body || {};
    if (!b || !b.pub || !b.name || !b.sig || typeof b.ts !== 'number') return res.status(400).json({ error: 'pub, name, sig, ts required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const v = await identikey.verifySig(b.pub, 'gate-anchor|' + b.name + '|' + b.ts, b.ts, b.sig);
    if (!v.ok) return res.status(401).json({ error: v.why || 'signature did not verify' });
    if (v.name !== b.name) return res.status(403).json({ error: 'signature owns ' + v.name + ', not ' + b.name });

    const spawns = loadSpawns();
    const mark = spawns[b.name];
    if (!mark) return res.status(404).json({ error: 'no spawn mark to anchor' });
    mark.verified = true;
    mark.verifyWhy = 'anchored by re-signature at ' + new Date().toISOString();
    saveSpawns(spawns);
    res.json({ ok: true, mark });
  });

  // ════════════════════════════════════════════════════════════════════════════
  // Plan 24: GOOGLE OAuth BRIDGE + IDENTITY RECOVERY
  //
  // The idea: Google vouches for the human (OAuth), we derive a deterministic
  // Ed25519 keypair from their Google `sub` claim + a server-side salt. The
  // keypair IS the IdentiKey — same name derivation, same gate flow. Google is
  // a trust anchor, not a key escrow: we send the derived JWK to the browser
  // once, the browser imports it, and from then on the user owns it.
  //
  // GET  /api/dreamfield/gate/google        → { ok, authUrl } or { ok:false } if unconfigured
  // POST /api/dreamfield/gate/google/code   → exchanges Google auth code for keypair JWK
  // POST /api/dreamfield/gate/google/recover → re-derive key from a fresh Google token (forgot password)
  // ════════════════════════════════════════════════════════════════════════════

  var GOOGLE_CLIENT_ID = process.env.GOOGLE_OAUTH_CLIENT_ID || '';
  var GOOGLE_CLIENT_SECRET = process.env.GOOGLE_OAUTH_CLIENT_SECRET || '';
  var GOOGLE_REDIRECT = process.env.GOOGLE_OAUTH_REDIRECT_URI ||
    ('https://' + (process.env.HOST || 'xibudojo.com') + '/api/dreamfield/gate/google/callback');

  function googleConfigured() { return !!(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET); }

  // Deterministic Ed25519 keypair from a seed (32 bytes). Uses HKDF-style derivation:
  // sha256(googleSub + serverSalt) → 32-byte seed → importKey as Ed25519.
  async function deriveKeyFromSeed(seedBuf) {
    const { webcrypto } = require('crypto');
    // Ed25519 keys from raw seed: use generateKey then derive — but webcrypto
    // doesn't support importing raw Ed25519 seeds directly. We use the
    // Ed25519 JWK format: x (public) and d (private) are both 32 bytes.
    // The standard approach: use tweetnacl or the node crypto module.
    // Node 20+ has crypto.generateKeyPairSync with a seed... but webcrypto
    // doesn't. So we derive the JWK manually using the Ed25519 spec:
    //   d = seed (32 bytes, base64url)
    //   x = public key derived from d (requires point multiplication)
    // The simplest portable path: use node's crypto.createPrivateKey with
    // a DER-encoded Ed25519 seed, then export as JWK.
    try {
      const { createPrivateKey, createPublicKey } = require('crypto');
      // Create a DER-encoded PKCS8 private key from the raw seed
      // Ed25519 PKCS8 prefix (16 bytes) + 32-byte seed
      var der = Buffer.alloc(48);
      // ASN.1 SEQUENCE, length 42, version 0, algorithm Ed25519, OCTET STRING length 32
      der.writeUInt8(0x30, 0); // SEQUENCE
      der.writeUInt8(0x2e, 1); // length 46
      der.writeUInt8(0x02, 2); // INTEGER
      der.writeUInt8(0x01, 3); // length 1
      der.writeUInt8(0x00, 4); // version 0
      der.writeUInt8(0x30, 5); // SEQUENCE
      der.writeUInt8(0x05, 6); // length 5
      der.writeUInt8(0x06, 7); // OID
      der.writeUInt8(0x03, 8); // length 3
      // OID 1.3.101.112 (Ed25519)
      der.writeUInt8(0x2b, 9);
      der.writeUInt8(0x65, 10);
      der.writeUInt8(0x70, 11);
      der.writeUInt8(0x04, 12); // OCTET STRING
      der.writeUInt8(0x22, 13); // length 34
      der.writeUInt8(0x04, 14); // OCTET STRING (inner)
      der.writeUInt8(0x20, 15); // length 32
      seedBuf.copy(der, 16);
      var privKey = createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
      var pubKey = createPublicKey(privKey);
      var privJwk = privKey.export({ format: 'jwk' });
      var pubRaw = pubKey.export({ type: 'sp1', format: 'der' });
      // sp1 DER: 12-byte prefix + 32 raw bytes
      var pubBytes = pubRaw.slice(pubRaw.length - 32);
      return {
        priv: privJwk,
        pub: pubBytes.toString('base64')
      };
    } catch (e) {
      console.warn('[gate] key derivation failed:', e.message);
      return null;
    }
  }

  function getGoogleSalt() {
    // reuse the gate-key file — add a salt if not present
    try {
      var raw = JSON.parse(fs.readFileSync(gateKeyFile, 'utf8'));
      if (raw.googleSalt) return Buffer.from(raw.googleSalt, 'base64');
    } catch (e) {}
    // generate a new salt
    var salt = crypto.randomBytes(32);
    try {
      var existing = {};
      try { existing = JSON.parse(fs.readFileSync(gateKeyFile, 'utf8')); } catch (e) {}
      existing.googleSalt = salt.toString('base64');
      fs.writeFileSync(gateKeyFile, JSON.stringify(existing, null, 2), { mode: 0o600 });
    } catch (e) {}
    return salt;
  }

  async function deriveKeyFromGoogleSub(sub) {
    var salt = getGoogleSalt();
    var seed = crypto.createHash('sha256').update(String(sub) + ':' + salt.toString('base64')).digest();
    return deriveKeyFromSeed(seed);
  }

  // GET — is Google OAuth available? Return auth URL if so.
  app.get('/api/dreamfield/gate/google', (req, res) => {
    if (!googleConfigured()) return res.json({ ok: false, why: 'Google OAuth not configured (set GOOGLE_OAUTH_CLIENT_ID and GOOGLE_OAUTH_CLIENT_SECRET in .env)' });
    var state = crypto.randomBytes(16).toString('hex');
    var url = 'https://accounts.google.com/o/oauth2/v2/auth?'
      + 'client_id=' + encodeURIComponent(GOOGLE_CLIENT_ID)
      + '&redirect_uri=' + encodeURIComponent(GOOGLE_REDIRECT)
      + '&response_type=code'
      + '&scope=' + encodeURIComponent('openid email profile')
      + '&state=' + state;
    res.json({ ok: true, authUrl: url, redirectUri: GOOGLE_REDIRECT });
  });

  // POST — exchange Google auth code for a derived IdentiKey JWK
  app.post('/api/dreamfield/gate/google/code', require('express').json({ limit: '16kb' }), async (req, res) => {
    if (!googleConfigured()) return res.status(503).json({ ok: false, why: 'Google OAuth not configured' });
    var code = String((req.body || {}).code || '').trim();
    if (!code) return res.status(400).json({ ok: false, why: 'code required' });

    // exchange code for tokens
    var tokenRes;
    try {
      tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: GOOGLE_REDIRECT,
          grant_type: 'authorization_code'
        }).toString()
      });
      var tokens = await tokenRes.json();
      if (!tokens.id_token) return res.status(401).json({ ok: false, why: 'no id_token in Google response' });

      // decode the id_token (JWT) to get the sub claim
      var parts = tokens.id_token.split('.');
      if (parts.length < 2) return res.status(401).json({ ok: false, why: 'malformed id_token' });
      var payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      var sub = payload.sub;
      if (!sub) return res.status(401).json({ ok: false, why: 'no sub in id_token' });

      // derive the deterministic keypair
      var key = await deriveKeyFromGoogleSub(sub);
      if (!key) return res.status(500).json({ ok: false, why: 'key derivation failed' });

      // compute the IdentiKey name for the response
      var pubRaw = Buffer.from(key.pub, 'base64');
      var name = identikey.nameFromPub(pubRaw);

      res.json({ ok: true, name: name, jwk: key });
    } catch (e) {
      res.status(500).json({ ok: false, why: 'token exchange failed: ' + e.message });
    }
  });

  // GET callback — Google redirects here with ?code=...&state=...
  // This page sends a postMessage to the opener with the key JWK.
  app.get('/api/dreamfield/gate/google/callback', async (req, res) => {
    var code = String(req.query.code || '').trim();
    var state = String(req.query.state || '');
    if (!code) return res.status(400).send('missing code');

    // exchange and derive
    var tokenRes;
    try {
      tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code: code,
          client_id: GOOGLE_CLIENT_ID,
          client_secret: GOOGLE_CLIENT_SECRET,
          redirect_uri: GOOGLE_REDIRECT,
          grant_type: 'authorization_code'
        }).toString()
      });
      var tokens = await tokenRes.json();
      if (!tokens.id_token) return res.send('<script>close()</script>no id_token');

      var parts = tokens.id_token.split('.');
      var payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
      var sub = payload.sub;
      var key = await deriveKeyFromGoogleSub(sub);
      if (!key) return res.send('<script>close()</script>derivation failed');

      // send the key to the opener via postMessage
      var html = '<!DOCTYPE html><html><head><title>Google Sign-In</title></head><body>'
        + '<p style="font:14px monospace;color:#58e6ff;text-align:center;padding:40px">🔑 importing your identity...</p>'
        + '<script>'
        + 'window.opener.postMessage({type:"df1-google-key",jwk:' + JSON.stringify(key) + '}, location.origin);'
        + 'setTimeout(function(){ window.close(); }, 500);'
        + '</script></body></html>';
      res.send(html);
    } catch (e) {
      res.send('<script>close()</script>error: ' + esc(e.message));
    }
  });

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  console.log('[dreamfield-gate] /api/dreamfield/gate ready — birth-address protocol'
    + (googleConfigured() ? ' + Google OAuth' : ' (Google OAuth not configured)'));
};
