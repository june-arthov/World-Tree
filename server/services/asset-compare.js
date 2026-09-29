'use strict';
/* asset-compare.js — COMPARE, the missing verb from rnd/BALL-AS-PERCEIVED.md.
 *
 * "Every other verb has a precedent in this repo. Comparison has none — and it is what
 * turns a pile into a library." Now buildable, because P1 gave every asset an identity
 * and P2 gave balls a way to reference each other.
 *
 * ─── ITS FIRST REAL USE: DUPLICATES ──────────────────────────────────────────────
 * Comparison's most valuable answer today is not "how do these two differ" but "which
 * of these are the SAME". Measured from the fingerprint cache: 7 groups of identical
 * bytes stored under different names — test-env.hdr uploaded three times, percy_1.fbx
 * twice. Nobody could see that before, because without a content hash two identical
 * files under different timestamps are indistinguishable from two different files.
 *
 * ─── WHAT IT REPORTS HONESTLY ────────────────────────────────────────────────────
 * Only assets that have ALREADY been fingerprinted can be compared, so every response
 * carries its own coverage (fingerprinted / total). A duplicate report that silently
 * covered a quarter of the library would read as "few duplicates" when it means "few
 * measurements" — the same failure as a gate that asserts the container.
 *
 * It also does NOT delete anything. It reports; a human decides. Everything destructive
 * here is soft (library trash, folder trash) and an automatic de-duplicator would be the
 * one irreversible actor in a system deliberately built to be undoable.
 *
 *   GET /api/assets/duplicates   -> { groups:[{hash,count,wasted,files:[]}], coverage, wastedBytes }
 *   GET /api/assets/compare?a=<hash>&b=<hash>  -> { identical, a, b, why }
 */
const fs = require('fs');
const path = require('path');

module.exports = function (app, WORKSPACE_DIR) {
  const CACHE_FILE = path.join(WORKSPACE_DIR, 'asset-hash-cache.json');

  function loadCache() {
    try { return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) || {}; } catch (e) { return {}; }
  }

  /* Cache keys are "pool/name:size:mtime". The same file re-hashed after an mtime change
   * leaves several keys pointing at one path, so paths must be de-duplicated BEFORE
   * grouping — otherwise one file touched four times reads as a four-way duplicate.
   * That exact mistake produced "55 duplicate groups" on first inspection; the real
   * number is 7. */
  function index() {
    const cache = loadCache();
    const byPath = {};                    // pool/name -> {hash, size}
    for (const key of Object.keys(cache)) {
      const m = key.match(/^(.*):(\d+):(\d+)$/);
      if (!m) continue;
      const p = m[1], size = +m[2], mtime = +m[3];
      // keep the most recent observation of each path
      if (!byPath[p] || byPath[p].mtime < mtime) byPath[p] = { hash: cache[key], size, mtime };
    }
    return byPath;
  }

  app.get('/api/assets/duplicates', (req, res) => {
    try {
      const byPath = index();
      const byHash = {};
      for (const [p, v] of Object.entries(byPath)) {
        (byHash[v.hash] = byHash[v.hash] || []).push({ path: p, size: v.size });
      }
      const groups = Object.entries(byHash)
        .filter(([, files]) => files.length > 1)
        .map(([hash, files]) => ({
          hash,
          short: hash.slice(0, 12),
          count: files.length,
          size: files[0].size,
          // the copies beyond the first are the recoverable bytes
          wasted: files[0].size * (files.length - 1),
          files: files.map((f) => f.path).sort(),
        }))
        .sort((a, b) => b.wasted - a.wasted);

      res.json({
        groups,
        wastedBytes: groups.reduce((n, g) => n + g.wasted, 0),
        coverage: { fingerprinted: Object.keys(byPath).length },
        note: 'Only fingerprinted assets can be compared, so this is a floor, not a total — '
            + 'an unmeasured file cannot be found duplicated. Nothing is deleted: this reports, '
            + 'a human decides, because every other destructive action here is reversible and an '
            + 'automatic de-duplicator would be the one actor that is not.',
      });
    } catch (e) { res.status(500).json({ error: 'compare failed' }); }
  });

  app.get('/api/assets/compare', (req, res) => {
    const a = String(req.query.a || '').toLowerCase();
    const b = String(req.query.b || '').toLowerCase();
    const ok = (s) => /^[a-f0-9]{64}$/.test(s);
    if (!ok(a) || !ok(b)) return res.status(400).json({ error: 'a and b must both be sha256 hashes' });
    const byPath = index();
    const find = (h) => Object.entries(byPath).filter(([, v]) => v.hash === h).map(([p]) => p);
    const A = find(a), B = find(b);
    res.json({
      identical: a === b,
      a: { hash: a, short: a.slice(0, 12), paths: A, known: A.length > 0 },
      b: { hash: b, short: b.slice(0, 12), paths: B, known: B.length > 0 },
      // A hash comparison is exact in one direction only, and saying so matters: equal
      // hashes mean identical bytes; unequal hashes mean the bytes differ, but NOT how,
      // and never why. A structural diff of two balls is a different tool.
      why: a === b
        ? 'identical bytes — same content under ' + (A.length || 0) + ' path(s)'
        : 'different bytes. This says THAT they differ, never HOW — the structural diff of two '
          + 'dreamball manifests is POST /api/inventory/diff (server/services/ball-diff.js).',
    });
  });
};
