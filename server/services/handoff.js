'use strict';
/* handoff.js — 🚪 Phase 0 console backend for the dreamballz ⇄ myscape handoff door.
 *
 * This is the CREATE / EDIT / ASSIGN surface for the trust layer designed in
 * rnd/MYSCAPE-HANDOFF-DOOR.md — a page lets the owner generate the source keypair, pick the
 * trust mode (A pinned-pub / B hmac / C registry), pin the remote node's public key, and set
 * the door/TTL params, all with save buttons and live indicators.
 *
 * SECURITY (load-bearing, verbatim from the blueprint):
 *   · the source PRIVATE key is never returned by any endpoint — only pub + fingerprint.
 *   · every write (generate / revoke / config) is OWNER-GATED on the x-agent-owner lane
 *     (header === process.env.AGENT_OWNER_TOKEN), the same lane agent-brain.js trusts.
 *   · the status GET is read-only and safe: presence booleans + a pub-key fingerprint
 *     (sha256, first 16 hex) — no secrets, no private material.
 *   · the key lives in data/handoff-source.json (mode 0600, data/ is gitignored).
 *
 * The actual mint/verify (Phase 0b) is a SEPARATE later step; this service only manages the
 * key + config that mint/verify will consume. It does NOT mint tickets yet.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { webcrypto } = require('crypto');

const MODES = ['A', 'B', 'C'];
const MODE_DESC = {
  A: 'pinned public key — myscape holds dreamballz\'s pub (SSH known_hosts style)',
  B: 'shared HMAC secret — one secret on both domains',
  C: 'node registry — each domain announces its pub in-band',
};
const DEFAULTS = { mode: 'A', ttlMs: 60000, enabled: false, pinnedRemotePub: '', doors: [] };

// pure helpers (module scope so the self-test can reach them too)
const fingerprint = (pubB64) => { if (!pubB64) return ''; try { return crypto.createHash('sha256').update(Buffer.from(pubB64, 'base64')).digest('hex').slice(0, 16); } catch (e) { return ''; } };
const validPub = (b64) => { if (typeof b64 !== 'string' || !b64) return false; try { return Buffer.from(b64, 'base64').length === 32; } catch (e) { return false; } };

module.exports = function mount(app, DATA_DIR) {
  const CFG_FILE = path.join(DATA_DIR, 'handoff-config.json');
  const KEY_FILE = path.join(DATA_DIR, 'handoff-source.json');

  const loadJSON = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { return null; } };
  const saveJSON = (f, o) => { try { fs.writeFileSync(f, JSON.stringify(o, null, 2), { mode: 0o600 }); return true; } catch (e) { return false; } };

  const isOwner = (req) => !!process.env.AGENT_OWNER_TOKEN && req.headers['x-agent-owner'] === process.env.AGENT_OWNER_TOKEN;

  async function generateKeypair() {
    // Ed25519 via webcrypto (same as identikey.js's self-test); extractable so the private half
    // can persist as a JWK and be imported again when mint/verify signs with it in Phase 0b.
    const kp = await webcrypto.subtle.generateKey({ name: 'Ed25519' }, true, ['sign', 'verify']);
    const pubRaw = new Uint8Array(await webcrypto.subtle.exportKey('raw', kp.publicKey));
    const privJwk = await webcrypto.subtle.exportKey('jwk', kp.privateKey);
    const pub = Buffer.from(pubRaw).toString('base64');
    // round-trip probe — a stored-but-unusable key must not happen silently
    const probe = new TextEncoder().encode('handoff-source-key-probe');
    const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'Ed25519' }, kp.privateKey, probe));
    const ok = await webcrypto.subtle.verify({ name: 'Ed25519' }, kp.publicKey, sig, probe);
    if (!ok) return null;
    return { pub, priv: privJwk };
  }

  // ── READ-ONLY status (public-safe: presence + fingerprints, no secrets) ──
  app.get('/api/handoff/status', (req, res) => {
    const cfg = loadJSON(CFG_FILE) || DEFAULTS;
    const key = loadJSON(KEY_FILE);
    const pinned = String(process.env.MYSCAPE_SRC_PUB || cfg.pinnedRemotePub || '');
    const keyPresent = !!(key && key.pub && key.priv);
    const trustReady = keyPresent && validPub(pinned);
    res.json({
      ok: true,
      ownerAuthed: isOwner(req),
      enabled: !!cfg.enabled,
      killSwitch: (process.env.HANDOFF || '') === '0',   // HANDOFF=0 = runtime disabled
      mode: MODES.includes(cfg.mode) ? cfg.mode : 'A',
      modeDesc: MODE_DESC[cfg.mode] || '',
      ttlMs: cfg.ttlMs || DEFAULTS.ttlMs,
      key: keyPresent
        ? { present: true, fingerprint: fingerprint(key.pub), name: key.name || null, createdAt: key.createdAt || null }
        : { present: false },
      pinnedRemoteSet: validPub(pinned),
      trustReady,
      doors: Array.isArray(cfg.doors) ? cfg.doors : [],
      updatedAt: cfg.updatedAt || null,
    });
  });

  // ── CREATE: generate the source keypair (owner only) — returns PUB, never priv ──
  app.post('/api/handoff/source-key/generate', async (req, res) => {
    if (!isOwner(req)) return res.status(401).json({ error: 'owner only' });
    const kp = await generateKeypair();
    if (!kp) return res.status(500).json({ error: 'keypair generation failed' });
    let name = '';
    try { name = require('./identikey').nameFromPub(Buffer.from(kp.pub, 'base64')); } catch (e) {}
    const rec = { pub: kp.pub, priv: kp.priv, name, createdAt: new Date().toISOString() };
    if (!saveJSON(KEY_FILE, rec)) return res.status(500).json({ error: 'could not persist source key' });
    res.json({ ok: true, pub: kp.pub, name, fingerprint: fingerprint(kp.pub), createdAt: rec.createdAt });
  });

  // ── REVOKE: delete the source key (owner only) ──
  app.post('/api/handoff/source-key/revoke', (req, res) => {
    if (!isOwner(req)) return res.status(401).json({ error: 'owner only' });
    try { fs.unlinkSync(KEY_FILE); return res.json({ ok: true, revoked: true }); }
    catch (e) { return res.json({ ok: true, revoked: false }); }
  });

  // ── COPY: the public half for pinning on myscape (owner only — an admin action) ──
  app.get('/api/handoff/source-pub', (req, res) => {
    if (!isOwner(req)) return res.status(401).json({ error: 'owner only' });
    const key = loadJSON(KEY_FILE);
    if (!key || !key.pub) return res.status(404).json({ error: 'no source key yet — generate one' });
    res.json({ ok: true, pub: key.pub, name: key.name || null, fingerprint: fingerprint(key.pub) });
  });

  // ── EDIT/ASSIGN: save config (owner only) — mode, TTL, enabled, pinned remote pub, doors ──
  app.post('/api/handoff/config', (req, res) => {
    if (!isOwner(req)) return res.status(401).json({ error: 'owner only' });
    const b = req.body || {};
    const cfg = loadJSON(CFG_FILE) || DEFAULTS;
    const next = Object.assign({}, cfg);

    if (b.mode !== undefined) {
      if (!MODES.includes(b.mode)) return res.status(400).json({ error: 'mode must be A, B or C' });
      next.mode = b.mode;
    }
    if (b.ttlMs !== undefined) {
      const t = Number(b.ttlMs);
      if (!isFinite(t) || t < 10000 || t > 600000) return res.status(400).json({ error: 'ttlMs must be 10000..600000 (10s..10min)' });
      next.ttlMs = Math.round(t);
    }
    if (b.enabled !== undefined) next.enabled = !!b.enabled;
    if (b.pinnedRemotePub !== undefined) {
      const p = String(b.pinnedRemotePub || '').trim();
      if (p && !validPub(p)) return res.status(400).json({ error: 'pinnedRemotePub must be a 32-byte base64 Ed25519 public key (or empty)' });
      next.pinnedRemotePub = p;
    }
    if (b.doors !== undefined) {
      if (!Array.isArray(b.doors)) return res.status(400).json({ error: 'doors must be an array' });
      next.doors = b.doors.slice(0, 20)
        .map((d) => ({ id: String((d && d.id) || '').slice(0, 120), dest: String((d && d.dest) || '').slice(0, 200), label: String((d && d.label) || '').slice(0, 40) }))
        .filter((d) => d.id);
    }
    next.updatedAt = new Date().toISOString();
    if (!saveJSON(CFG_FILE, next)) return res.status(500).json({ error: 'could not save config' });
    res.json({ ok: true, config: next });
  });

  // ── Phase 0b: MINT + BURN (the ticket seam) ────────────────────────────────
  const NONCE_FILE = path.join(DATA_DIR, 'handoff-nonces.json');
  const loadNonces = () => { try { return JSON.parse(fs.readFileSync(NONCE_FILE, 'utf8')); } catch (e) { return {}; } };
  const saveNonces = (n) => { try { fs.writeFileSync(NONCE_FILE, JSON.stringify(n), { mode: 0o600 }); return true; } catch (e) { return false; } };
  async function signWithSource(privJwk, payload) {
    const key = await webcrypto.subtle.importKey('jwk', privJwk, { name: 'Ed25519' }, false, ['sign']);
    const sig = new Uint8Array(await webcrypto.subtle.sign({ name: 'Ed25519' }, key, new TextEncoder().encode(payload)));
    return Buffer.from(sig).toString('base64');
  }

  // mint: verify the dreamer's proof, witness-sign it with the source key, store the nonce
  app.post('/api/handoff/mint', async (req, res) => {
    if ((process.env.HANDOFF || '') !== '1') return res.status(403).json({ error: 'door not armed (HANDOFF=1)' });
    const cfg = loadJSON(CFG_FILE) || DEFAULTS;
    if (!cfg.enabled) return res.status(403).json({ error: 'door not enabled in the console' });
    const key = loadJSON(KEY_FILE);
    if (!key || !key.pub || !key.priv) return res.status(503).json({ error: 'no source key — generate one first' });
    const b = req.body || {};
    const door = String(b.door || '').slice(0, 120);
    const dest = String(b.dest || '').slice(0, 200);
    const exp = Number(b.exp);
    const nonce = String(b.nonce || '').slice(0, 64);
    const ts = Number(b.ts);
    const user = b.user || {};
    if (!door || !dest || !isFinite(exp) || !nonce || !isFinite(ts) || !user.pub || !user.sig)
      return res.status(400).json({ error: 'door, dest, exp, nonce, ts, user.{pub,sig} required' });
    // The source only witnesses tickets for DOORS IT HAS CONFIGURED, with the exact dest that
    // door points at — this is what stops the source key from becoming a sign-anything oracle
    // for an arbitrary origin. A door with no configured dest cannot mint.
    const doorCfg = (Array.isArray(cfg.doors) ? cfg.doors : []).find((d) => d.id === door);
    if (!doorCfg || !doorCfg.dest) return res.status(404).json({ error: 'unknown or unconfigured door: ' + door });
    if (String(doorCfg.dest) !== dest) return res.status(400).json({ error: 'dest does not match door ' + door });
    if (exp < Date.now()) return res.status(400).json({ error: 'ticket already expired' });
    if (exp - Date.now() > 600000) return res.status(400).json({ error: 'exp too far out (max 10 min)' });
    const statement = `handoff|${door}|${nonce}|${dest}|${exp}`;
    const idk = require('./identikey');
    const v = await idk.verifySig(user.pub, statement, ts, user.sig);
    if (!v.ok) return res.status(401).json({ error: 'user signature invalid' });
    // src witnesses by co-signing the user's exact statement (core|user.ts) — so src.ts === user.ts.
    const srcSig = await signWithSource(key.priv, statement + '|' + ts);
    const nonces = loadNonces();
    nonces[nonce] = { burned: false, exp, createdAt: new Date().toISOString(), name: v.name, door, dest };
    for (const n of Object.keys(nonces)) if (nonces[n].exp < Date.now() - 600000) delete nonces[n];
    saveNonces(nonces);
    res.json({ ok: true, ticket: { schema: 'handoff-ticket/1', door, dest, exp, nonce, statement, user: { pub: user.pub, ts, sig: user.sig }, src: { pub: key.pub, ts, sig: srcSig } } });
  });

  // burn: the destination calls back after verifying — single-use enforcement.
  // GET (not POST) — the nonce is the whole credential, no body; TLS-only at the nginx edge.
  app.get('/api/handoff/verify', (req, res) => {
    const nonce = String(req.query.nonce || '').slice(0, 64);
    if (!nonce) return res.status(400).json({ error: 'nonce required' });
    const nonces = loadNonces();
    const rec = nonces[nonce];
    if (!rec) return res.json({ ok: false, reason: 'unknown nonce' });
    if (rec.burned) return res.json({ ok: false, burned: true, name: rec.name });
    rec.burned = true;
    saveNonces(nonces);
    res.json({ ok: true, burned: true, name: rec.name, src: 'https://dreamballz.com' });
  });

  console.log('[handoff] 🚪 Phase 0 console + Phase 0b mint/burn — GET /api/handoff/status (public) + owner-gated generate/revoke/config');
};

// self-test (pure bits only — no app)
if (require.main === module) {
  const assert = require('assert');
  assert.ok(MODES.includes('A') && MODES.includes('B') && MODES.includes('C'), 'three trust modes');
  assert.ok(!validPub('x'), 'short pub rejected');
  assert.ok(!validPub(''), 'empty pub rejected');
  const realPub = Buffer.alloc(32, 7).toString('base64');
  assert.ok(validPub(realPub), '32-byte pub accepted');
  assert.strictEqual(fingerprint(''), '', 'empty fingerprint is empty');
  console.log('handoff self-test: 4/4 OK — the console holds');
}
