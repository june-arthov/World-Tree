'use strict';
/* asset-hash.js — content fingerprints for assets. The foundation step from
 * rnd/BALL-FORMAT-EXECUTION-ROOT.md: "give a ball its own hash. Nothing else works
 * without identity."
 *
 * WHY IT IS A SEPARATE, LAZY ENDPOINT rather than a field on /api/assets/index:
 * hashing 1.4 GB on every list request would make the index unusable. So the index
 * stays instant and fingerprints are fetched per-item, on demand, and cached on disk
 * keyed by (path, size, mtime) — if a file changes, its key changes and it re-hashes.
 *
 * WHAT THIS IS NOT: this is a hash of the BYTES ON DISK. It is not yet a dreamball
 * content-address (that needs canonical JSON over a ball's manifest, which does not
 * exist yet) and it is not a signature (Limen's provenance work, which must bind a
 * signature TO this hash rather than to metadata). Naming it honestly now avoids a
 * later cleanup where a file digest has been quietly displayed as proof of authorship.
 *
 *   GET /api/assets/hash?pool=<id>&name=<file>   -> { sha256, short, size, cached }
 *
 * SECURITY: the pool must be one of the four known pools and the name is basename'd,
 * so this cannot be walked into an arbitrary filesystem read. A path that escapes its
 * pool is refused rather than normalised.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const MAX_HASH_BYTES = 200 * 1024 * 1024;   // refuse absurd files rather than stall the loop

/* LEARNED FROM forge-dreamball.js (2026-08-09). The gallery has been fingerprinting
 * scenes since July with sha256Base58Stream() — the SAME sha256 this file computes,
 * only base58-encoded, which is where a scene's `dreamball_id` comes from. Proven on
 * the jellybean: my hex b2897fdb4ae2… and its base58 D1wBB4GLvSE2… are one number in
 * two alphabets. Two subsystems were computing the same identity and not recognising
 * each other, so every response now carries BOTH encodings and they can finally speak.
 *
 * Their implementation was also better than mine and I have taken it: they STREAM,
 * where I called readFileSync — which loaded up to 200MB into memory to produce 32
 * bytes. On a box already at 68% disk with 1.4GB of assets, that is a real defect and
 * not a style preference. */
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function base58(buf) {
  let n = BigInt('0x' + Buffer.from(buf).toString('hex'));
  let out = '';
  while (n > 0n) { out = B58[Number(n % 58n)] + out; n /= 58n; }
  for (const b of buf) { if (b === 0) out = '1' + out; else break; }   // leading zero bytes -> '1'
  return out;
}

function sha256Stream(abs) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha256');
    const s = fs.createReadStream(abs);
    s.on('data', (c) => h.update(c));
    s.on('error', reject);
    s.on('end', () => resolve(h.digest()));
  });
}

module.exports = function (app, WORKSPACE_DIR) {
  const POOLS = {
    library: path.join(WORKSPACE_DIR, 'library-uploads'),
    uploads: path.join(WORKSPACE_DIR, 'uploads'),
    assets: path.join(WORKSPACE_DIR, 'assets'),
    scenes: '/var/www/scenes',
  };
  const CACHE_FILE = path.join(WORKSPACE_DIR, 'asset-hash-cache.json');

  let cache = {};
  try { if (fs.existsSync(CACHE_FILE)) cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) || {}; } catch (e) { cache = {}; }
  let dirty = false;
  // batch the write — a hash burst on page load would otherwise fsync per item
  setInterval(() => {
    if (!dirty) return;
    dirty = false;
    try { fs.writeFileSync(CACHE_FILE, JSON.stringify(cache)); } catch (e) { /* cache is an optimisation, never fatal */ }
  }, 5000).unref?.();

  function resolveSafe(pool, name) {
    const dir = POOLS[pool];
    if (!dir) return null;
    // scenes/ is one dir per scene, so a single "<scene>/<file>" segment is legitimate.
    // Everything is basename'd per segment, so ".." can never survive into the join.
    const parts = String(name || '').split('/').filter(Boolean).map((p) => path.basename(p));
    if (!parts.length || parts.length > 2) return null;
    const abs = path.join(dir, ...parts);
    // belt and braces: the resolved path must still sit inside its pool
    if (!abs.startsWith(dir + path.sep)) return null;
    return abs;
  }

  /* BULK SCAN — raise fingerprint coverage so the duplicate report means something.
   * /api/assets/duplicates can only compare what has been measured, so at 70 of 382 its
   * "27.3MB recoverable" was a FLOOR, not a total. This walks the pools and fingerprints
   * what is missing.
   *
   * BOUNDED ON PURPOSE, three ways: a per-call limit so one request cannot occupy the
   * event loop for a minute, a per-call byte budget so a handful of 200MB files cannot
   * do the same, and it always reports what remains. The caller drives it in slices
   * rather than the server deciding to spend a minute of everyone's time. Streaming
   * digests keep memory flat regardless of file size. */
  app.get('/api/assets/scan', async (req, res) => {
    const limit = Math.min(Math.max(parseInt(req.query.limit || '25', 10) || 25, 1), 100);
    const BUDGET = 300 * 1024 * 1024;          // bytes hashed per call
    let hashed = 0, skipped = 0, spent = 0, remaining = 0;

    const jobs = [];
    for (const [poolId, dir] of Object.entries(POOLS)) {
      let entries = [];
      try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { continue; }
      for (const e of entries) {
        if (e.name.startsWith('.')) continue;
        // scenes/ is one directory per scene — one level down, matching asset-index
        const names = e.isDirectory()
          ? (poolId === 'scenes'
              ? (() => { try { return fs.readdirSync(path.join(dir, e.name)).filter((f) => !f.startsWith('.')).map((f) => e.name + '/' + f); } catch (_) { return []; } })()
              : [])
          : [e.name];
        for (const nm of names) jobs.push({ poolId, nm });
      }
    }

    for (const j of jobs) {
      const abs = resolveSafe(j.poolId, j.nm);
      if (!abs) { skipped++; continue; }
      let st; try { st = fs.statSync(abs); } catch (_) { skipped++; continue; }
      if (!st.isFile() || st.size > MAX_HASH_BYTES) { skipped++; continue; }
      const key = j.poolId + '/' + j.nm + ':' + st.size + ':' + Math.round(st.mtimeMs);
      if (cache[key]) continue;                 // already known
      if (hashed >= limit || spent + st.size > BUDGET) { remaining++; continue; }
      try {
        const hex = (await sha256Stream(abs)).toString('hex');
        const prefix = j.poolId + '/' + j.nm + ':';
        for (const k of Object.keys(cache)) { if (k.startsWith(prefix) && k !== key) delete cache[k]; }
        cache[key] = hex; dirty = true;
        hashed++; spent += st.size;
      } catch (_) { skipped++; }
    }

    res.json({ hashed, skipped, remaining, bytesHashed: spent, total: jobs.length,
      done: remaining === 0,
      note: 'Bounded per call (limit + byte budget). Call again while done is false.' });
  });

  app.get('/api/assets/hash', (req, res) => {
    const pool = String(req.query.pool || '');
    const name = String(req.query.name || '');
    const abs = resolveSafe(pool, name);
    if (!abs) return res.status(400).json({ error: 'unknown pool or bad name' });

    let st;
    try { st = fs.statSync(abs); } catch (e) { return res.status(404).json({ error: 'not found' }); }
    if (!st.isFile()) return res.status(400).json({ error: 'not a file' });
    if (st.size > MAX_HASH_BYTES) return res.status(413).json({ error: 'too large to fingerprint' });

    const key = pool + '/' + name + ':' + st.size + ':' + Math.round(st.mtimeMs);
    const reply = (hex, cached) => res.json({
      sha256: hex,
      short: hex.slice(0, 12),
      // the SAME 256 bits the gallery calls a dreamball_id — emitted so the forge,
      // the gallery and the inventory can recognise one asset as one thing
      dreamball_id: base58(Buffer.from(hex, 'hex')),
      size: st.size, cached,
    });

    if (cache[key]) return reply(cache[key], true);

    sha256Stream(abs)
      .then((digest) => {
        const hex = digest.toString('hex');
        /* EVICT STALE KEYS FOR THIS PATH. The key is path:size:mtime, which is correct
         * invalidation — but I never removed the previous key, so every mtime change left
         * another entry behind. Measured: 246 cache entries for 62 distinct files, a ~4x
         * bloat, and the cache never hit for a file whose mtime had moved. Something on
         * this box touches uploads/ every few hours (deltas 2.3h, 2.6h, 12.4h, identical
         * content each time), so that was not rare — it was the normal case. Reported to
         * the team separately; the leak was mine either way. */
        const prefix = pool + '/' + name + ':';
        for (const k of Object.keys(cache)) { if (k.startsWith(prefix) && k !== key) delete cache[k]; }
        cache[key] = hex; dirty = true;
        reply(hex, false);
      })
      .catch(() => res.status(500).json({ error: 'hash failed' }));
  });
};
