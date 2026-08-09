'use strict';
/* asset-index.js — Phase 1 of rnd/ASSET-SYSTEM-X10.md: ONE READ across every asset pool.
 *
 * ─── WHY ─────────────────────────────────────────────────────────────────────────
 * This box has five services that each hold "your assets", over six stores, with no
 * relationship between them. Measured consequence: a 17MB jelbean_ship.glb uploaded
 * through /inventory/ is INVISIBLE to the Forge Content Browser — a ship model the
 * 3D editor cannot see. I built the newest of those walls (library.js), so this is
 * me aligning my own mess first.
 *
 * x10 doctrine (rnd/ENVIRONMENT-SYSTEM-X10.md): ALIGN not add — ten times more
 * ITSELF, not ten times bigger. So this service deliberately:
 *   - MOVES NOTHING. No migration, no copying, no dedup, no writes of any kind.
 *   - CHANGES NO EXISTING ENDPOINT. /api/forge/media and /api/public/library/media
 *     keep working exactly as they do; nothing is deprecated by this file.
 *   - IS DELETABLE. Remove the file and the mount line and the box is as it was.
 * It is a READ-MODEL, in the same sense as /api/tree and /api/loom already are here.
 *
 * ─── WHAT IT DOES NOT PRETEND ────────────────────────────────────────────────────
 * Listing an asset here does NOT make it usable everywhere. The pools genuinely
 * differ and those differences are load-bearing:
 *   - /uploads/ serves INLINE because GLTFLoader and textures require it.
 *   - /library-files/ forces Content-Disposition: attachment, which is precisely
 *     what makes accepting arbitrary file types safe.
 * Erasing that distinction would be a security regression dressed as convenience,
 * so every row carries its pool and its serve mode, and crossing between pools is
 * Phase 3 — an explicit verb, never an implicit copy.
 *
 *   GET /api/assets/index[?kind=model|image|audio|video|archive|document|other]
 *                        [&pool=library|uploads|assets|scenes]
 *     -> { pools:[{id,count,bytes,store,serve}], items:[...], counts:{}, totals:{} }
 */
const fs = require('fs');
const path = require('path');

// Extension -> kind. Kept identical to library.js/forge-media.js so one file cannot
// be called a 'model' in one list and 'other' in another — that inconsistency is the
// sprawl in miniature.
const EXT_KIND = {
  glb: 'model', gltf: 'model', fbx: 'model', obj: 'model', usdz: 'model',
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', svg: 'image', bmp: 'image',
  hdr: 'env', exr: 'env',
  mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio',
  mp4: 'video', webm: 'video', mov: 'video', mkv: 'video',
  ply: 'splat', splat: 'splat',
  zip: 'archive', rar: 'archive', '7z': 'archive', tar: 'archive', gz: 'archive',
  pdf: 'document', doc: 'document', docx: 'document', txt: 'document', md: 'document',
};
const extOf = (f) => (String(f || '').match(/\.([a-z0-9]{1,8})$/i) || [, ''])[1].toLowerCase();
const kindOf = (f) => EXT_KIND[extOf(f)] || 'other';

module.exports = function (app, WORKSPACE_DIR) {
  /* Every pool declares how it is READ and how it is SERVED. `serve` is not
   * decoration — it tells a caller whether a URL can be handed to GLTFLoader
   * (inline) or only offered as a download (attachment). */
  const POOLS = [
    { id: 'library', dir: path.join(WORKSPACE_DIR, 'library-uploads'), url: '/library-files/',
      serve: 'attachment', owner: 'library.js', reaches: '/inventory/' },
    { id: 'uploads', dir: path.join(WORKSPACE_DIR, 'uploads'), url: '/uploads/',
      serve: 'inline', owner: 'assets.js (write) + forge-media.js (read)', reaches: 'Forge Content Browser' },
    { id: 'assets', dir: path.join(WORKSPACE_DIR, 'assets'), url: '/workspace/assets/',
      serve: 'inline', owner: 'assets.js', reaches: 'workspace tooling' },
    { id: 'scenes', dir: '/var/www/scenes', url: '/scenes/',
      serve: 'inline', owner: 'forge-dreamball.js + scene-watcher', reaches: 'gallery, /worlds/' },
  ];

  // A generic convention, not a library-specific one: any pool MAY keep a `.provenance.json`
  // sidecar ({filename: {owner, uploadedAt}}) — library.js's Phase 4 (ASSET-SYSTEM-X10) is the
  // first pool to use it, but readPool() doesn't special-case it by id, so a future pool adopting
  // the same sidecar file needs zero changes here.
  function readProvenance(dir) {
    try { return JSON.parse(fs.readFileSync(path.join(dir, '.provenance.json'), 'utf8')); } catch (e) { return {}; }
  }

  function readPool(p, deep) {
    const out = [];
    let bytes = 0;
    let entries = [];
    const provenance = readProvenance(p.dir);
    try { entries = fs.readdirSync(p.dir, { withFileTypes: true }); } catch (e) { return { items: out, bytes, missing: true }; }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;               // .trash and friends stay private
      const abs = path.join(p.dir, e.name);
      if (e.isDirectory()) {
        // scenes/ is one directory per scene — descend exactly one level, no further,
        // so a deep tree cannot turn a list call into a filesystem walk.
        if (!deep) continue;
        let inner = [];
        try { inner = fs.readdirSync(abs, { withFileTypes: true }); } catch (_) { continue; }
        for (const f of inner) {
          if (!f.isFile() || f.name.startsWith('.')) continue;
          let st; try { st = fs.statSync(path.join(abs, f.name)); } catch (_) { continue; }
          bytes += st.size;
          out.push({ name: e.name + '/' + f.name, pool: p.id, kind: kindOf(f.name), ext: extOf(f.name),
            size: st.size, at: st.mtimeMs, url: p.url + encodeURIComponent(e.name) + '/' + encodeURIComponent(f.name),
            serve: p.serve, owner: (provenance[e.name + '/' + f.name] && provenance[e.name + '/' + f.name].owner) || null });
        }
        continue;
      }
      if (!e.isFile()) continue;
      let st; try { st = fs.statSync(abs); } catch (_) { continue; }
      bytes += st.size;
      // owner is null (never guessed) for anything uploaded before provenance existed, or without
      // a signature — same absent-stays-absent rule as the Compass and the Threshold.
      out.push({ name: e.name, pool: p.id, kind: kindOf(e.name), ext: extOf(e.name),
        size: st.size, at: st.mtimeMs, url: p.url + encodeURIComponent(e.name), serve: p.serve,
        owner: (provenance[e.name] && provenance[e.name].owner) || null });
    }
    return { items: out, bytes, missing: false };
  }

  app.get('/api/assets/index', (req, res) => {
    try {
      const wantKind = req.query.kind && req.query.kind !== 'all' ? String(req.query.kind) : null;
      const wantPool = req.query.pool && req.query.pool !== 'all' ? String(req.query.pool) : null;

      let items = [];
      const pools = [];
      for (const p of POOLS) {
        if (wantPool && p.id !== wantPool) continue;
        const r = readPool(p, p.id === 'scenes');
        // NOTE: p.dir is deliberately NOT returned. /api/assets sits in the public-read
        // lane (server/index.js openReads), so an absolute path here would publish the
        // box's filesystem layout to anyone — the same disclosure I was careful about on
        // /vps-map/. The pool id and its public URL prefix are all a caller needs.
        pools.push({ id: p.id, count: r.items.length, bytes: r.bytes, urlPrefix: p.url,
          serve: p.serve, owner: p.owner, reaches: p.reaches, missing: r.missing });
        items = items.concat(r.items);
      }

      const counts = {};
      items.forEach((i) => { counts[i.kind] = (counts[i.kind] || 0) + 1; });
      if (wantKind) items = items.filter((i) => i.kind === wantKind);
      items.sort((a, b) => b.at - a.at);

      res.json({
        pools,
        counts,
        totals: { items: items.length, bytes: pools.reduce((n, p) => n + (p.bytes || 0), 0) },
        items,
        note: 'READ-ONLY union of every asset pool. A row lists where a file IS, not where it can be used — '
            + 'serve:"inline" can be handed to GLTFLoader, serve:"attachment" is download-only by design. '
            + 'Crossing pools is deliberately NOT automatic; see rnd/ASSET-SYSTEM-X10.md phase 3.',
      });
    } catch (e) { res.status(500).json({ error: 'index failed' }); }
  });
};

module.exports.kindOf = kindOf;
module.exports.extOf = extOf;
