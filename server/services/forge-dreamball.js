// ═══ FORGE DREAMBALL — compositions become real signed DreamBalls ═══
// Bridges the Forge's client-side `dreamball/v1` compositions (objects +
// layers + world) to the real Dreamball protocol: mints a signed `.jelly`
// via the local jelly-server (:9808), carrying the FULL composition as an
// unsigned `composition` slot alongside the renderable `look` slot.
//
// Why a slot, not the signed core: the wasm mints identity + type + name +
// Ed25519 signature into the signed CBOR envelope; look/feel/act/composition
// ride as the sidecar (see Dreamball routes/mint.ts + docs/xibu-ecosystem-bridge.md).
// The composition slot is the editable truth a scape or the Forge rehydrates;
// the look slot (optional GLB asset + world background) is the render hint.
//
// Routes:
//   POST /api/forge/dreamball        — mint a DreamBall from a composition
//   GET  /api/forge/dreamball/:fp    — fetch its composition back (rehydrate)
//   GET  /api/forge/dreamball/:fp/verify — proxy signature verify
//
// Fully self-contained + guarded: if jelly-server is down, mint returns a
// clean 503 and nothing else in the Forge is affected.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const identikey = require('./identikey');   // 🗝 stone 2: the Binding — maker verification (same Ed25519 contract as inventory.js)

const SCENES_DIR = '/var/www/scenes';
const INDEX_FILE = path.join(SCENES_DIR, 'scenes.json');
const JELLY = process.env.JELLY_SERVER_URL || 'http://localhost:9808';
const MAX_COMPOSITION_BYTES = 512 * 1024; // guard: compositions are metadata, not meshes

const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58Encode(bytes) {
  let zeros = 0;
  while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
  const digits = [0];
  for (let i = zeros; i < bytes.length; i++) {
    let carry = bytes[i];
    for (let j = 0; j < digits.length; j++) {
      carry += digits[j] << 8;
      digits[j] = carry % 58;
      carry = (carry / 58) | 0;
    }
    while (carry) { digits.push(carry % 58); carry = (carry / 58) | 0; }
  }
  let out = '1'.repeat(zeros);
  for (let i = digits.length - 1; i >= 0; i--) out += B58[digits[i]];
  return out;
}
function sha256Base58Stream(p) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    fs.createReadStream(p).on('data', (d) => h.update(d)).on('error', reject)
      .on('end', () => resolve(base58Encode(new Uint8Array(h.digest()))));
  });
}

function loadIndex() {
  try { if (fs.existsSync(INDEX_FILE)) return JSON.parse(fs.readFileSync(INDEX_FILE, 'utf8')); } catch (_) {}
  return { scenes: [] };
}
function saveIndex(idx) {
  idx.updated = new Date().toISOString();
  fs.writeFileSync(INDEX_FILE, JSON.stringify(idx, null, 2));
}

const TYPES = new Set(['avatar', 'agent', 'tool', 'relic', 'field', 'guild']);
function safeId(id) { return typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id) ? id : null; }
function safeFp(fp) { return typeof fp === 'string' && /^[A-Za-z0-9]{20,60}$/.test(fp) ? fp : null; }

module.exports = function (app) {
  // ── Mint: composition -> signed DreamBall ──
  app.post('/api/forge/dreamball', async (req, res) => {
    try {
      const body = req.body || {};
      const composition = body.composition;
      if (!composition || typeof composition !== 'object') {
        return res.status(400).json({ error: 'composition required' });
      }
      // Size guard — compositions are metadata (transforms, materials, world),
      // never mesh bytes. A huge body means something is wrong.
      if (Buffer.byteLength(JSON.stringify(composition), 'utf8') > MAX_COMPOSITION_BYTES) {
        return res.status(413).json({ error: 'composition too large (cap 512KB — meshes belong in the look GLB, not the composition)' });
      }
      // 🗝 THE BINDING: a mint request MAY carry the maker's IdentiKey —
      // {pub, ts, sig} over 'forge-mint'|ts (the exact contract inventory.js
      // uses for Save Ball). Verified -> maker slot rides beside look/composition.
      // Absent, stale, or invalid -> the ball mints unmarked, exactly as before.
      let maker = null;
      const mk = body.maker;
      if (mk && mk.pub && mk.sig && typeof mk.ts === 'number' && Math.abs(Date.now() - mk.ts) <= 5 * 60000) {
        try {
          const v = await identikey.verifySig(mk.pub, 'forge-mint', mk.ts, mk.sig);
          if (v.ok) maker = { identikey: v.name, pub: String(mk.pub), verifiedAt: new Date().toISOString() };
        } catch (_) { /* the binding never blocks a mint */ }
      }
      const type = TYPES.has(body.type) ? body.type : 'relic';
      const name = String(body.name || composition.name || 'composition').slice(0, 80);
      const sceneId = safeId(body.scene_id);
      const background = body.background ? String(body.background).slice(0, 80) : (composition.layers && composition.layers.world && composition.layers.world.bg) || null;

      // look slot — render hint. If the scene has an uploaded GLB, carry it as
      // the visual asset; otherwise the look is world-only and the composition
      // slot is the renderable truth (primitives rebuilt by spawnBall / scape).
      const look = { note: 'Forge composition — look' };
      if (background) look.background = String(background);
      if (sceneId) {
        const glb = path.join(SCENES_DIR, sceneId, 'scene.glb');
        if (fs.existsSync(glb)) {
          const size = fs.statSync(glb).size;
          look.asset = [{
            'media-type': 'model/gltf-binary',
            hash: await sha256Base58Stream(glb),
            size,
            url: [`https://dreamballz.com/scenes/${sceneId}/scene.glb`],
            note: 'scene.glb (sha256)',
          }];
        }
      }

      // composition slot — the FULL editable truth: objects, layers, world,
      // materials, animations, spawn hints. This is what makes the Forge a
      // real DreamBall Forge: the whole build travels in the signed object.
      const objectCount =
        (composition.layers && composition.layers.scene && Array.isArray(composition.layers.scene.objects))
          ? composition.layers.scene.objects.length : 0;

      const slots = {
        look,
        composition, // dreamball/v1: { format, name, layers:{scene:{objects}, world}, by, ... }
      };
      if (maker) slots.maker = maker;   // 🗝 unsigned sidecar, like look/composition

      const resp = await fetch(`${JELLY}/dreamballs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type, name, slots }),
      }).catch((e) => { throw new Error('jelly-server unreachable: ' + e.message); });

      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        return res.status(502).json({ error: 'mint failed', status: resp.status, detail: txt.slice(0, 200) });
      }
      const minted = await resp.json();
      const fingerprint = minted.fingerprint;

      // Link the DreamBall to the scene record (if this composition is bound
      // to an uploaded scene). Version updates keep the first identity.
      if (sceneId && fingerprint) {
        const idx = loadIndex();
        const s = idx.scenes.find((x) => x.id === sceneId);
        if (s) {
          s.dreamball_id = s.dreamball_id || fingerprint;
          s.dreamball_composition = fingerprint; // latest sealed composition
          s.saved = new Date().toISOString();
          s.objects = objectCount;
          saveIndex(idx);
        }
      }

      // 🌳 tributary: every minted ball is a leaf — maker's key rides as who
      try { require('./tree-trunk').record({ who: maker ? maker.identikey : null, what: { kind: 'ball-minted', ref: fingerprint, note: name } }, 'forge'); } catch (e) {}
      console.log(`[ForgeDreamBall] sealed "${name}" (${type}, ${objectCount} obj) -> ${fingerprint}`);
      res.json({ success: true, fingerprint, type, name, objects: objectCount, scene_id: sceneId || null, maker: maker ? maker.identikey : null });
    } catch (e) {
      res.status(503).json({ error: 'seal failed', detail: String(e.message || e).slice(0, 200) });
    }
  });

  // ── Rehydrate: DreamBall fingerprint -> its composition (for scapes/Forge) ──
  app.get('/api/forge/dreamball/:fp/composition', async (req, res) => {
    const fp = safeFp(req.params.fp);
    if (!fp) return res.status(400).json({ error: 'bad fingerprint' });
    try {
      const r = await fetch(`${JELLY}/dreamballs/${fp}/slots`);
      if (!r.ok) return res.status(r.status).json({ error: 'not found' });
      const slots = await r.json();
      res.json({
        success: true,
        fingerprint: fp,
        composition: slots.composition || null,
        look: slots.look || null,
        maker: slots.maker || null,
      });
    } catch (e) {
      res.status(503).json({ error: 'jelly-server unreachable' });
    }
  });

  // ── Verify (proxy) ──
  app.get('/api/forge/dreamball/:fp/verify', async (req, res) => {
    const fp = safeFp(req.params.fp);
    if (!fp) return res.status(400).json({ error: 'bad fingerprint' });
    try {
      const r = await fetch(`${JELLY}/dreamballs/${fp}/verify`);
      res.status(r.status).json(await r.json().catch(() => ({ ok: false })));
    } catch (e) {
      res.status(503).json({ error: 'jelly-server unreachable' });
    }
  });

  console.log('[forge-dreamball] ready — POST/GET /api/forge/dreamball (compositions -> signed .jelly via ' + JELLY + ')');
};
