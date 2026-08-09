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
    if (cache[key]) {
      return res.json({ sha256: cache[key], short: cache[key].slice(0, 12), size: st.size, cached: true });
    }

    try {
      const h = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
      cache[key] = h; dirty = true;
      res.json({ sha256: h, short: h.slice(0, 12), size: st.size, cached: false });
    } catch (e) { res.status(500).json({ error: 'hash failed' }); }
  });
};
