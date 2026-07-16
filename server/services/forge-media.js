// ═══ FORGE MEDIA — the Content Browser's list endpoint ═══
// The Forge's asset library (an Unreal-style Content Browser) needs ONE list of
// ALL uploaded media across categories. Uploading already exists
// (POST /api/public/upload -> game-workspace/uploads, served at /uploads); the
// existing list endpoints only surface audio (/api/public/uploads) or env maps
// (/api/public/env-library). This unifies them and adds models (glb/gltf/fbx/obj)
// so the browser can show 3D / 2D / Audio / Video folders and drag any into scene.
//
//   GET /api/forge/media[?kind=model|image|audio|video|env]
//     -> { items: [{ name, url, kind, ext, size, at }], counts: {...} }
//
// Read-only over on-box dirs (uploads + workspace assets). No writes here.

const fs = require('fs');
const path = require('path');

module.exports = function (app, WORKSPACE_DIR) {
  const UPLOADS_DIR = path.join(WORKSPACE_DIR, 'uploads');
  const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');

  const EXT_KIND = {
    glb: 'model', gltf: 'model', fbx: 'model', obj: 'model',
    png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', gif: 'image', svg: 'image',
    hdr: 'env', exr: 'env',
    mp3: 'audio', wav: 'audio', ogg: 'audio', m4a: 'audio', flac: 'audio',
    mp4: 'video', webm: 'video', mov: 'video',
    ply: 'splat', splat: 'splat',   // gaussian-splat captures (phone photogrammetry) — the splat-layer
  };
  const extOf = (f) => (String(f).match(/\.([a-z0-9]{1,5})$/i) || [, ''])[1].toLowerCase();
  const kindOf = (f) => EXT_KIND[extOf(f)] || null;
  const prettyName = (f) => f.replace(/^\d+-/, '').replace(/\.[^.]+$/, '');

  function scan(dir, urlBase) {
    const out = [];
    let files = [];
    try { files = fs.readdirSync(dir); } catch (_) { return out; }
    for (const f of files) {
      const kind = kindOf(f);
      if (!kind) continue;
      let st;
      try { st = fs.statSync(path.join(dir, f)); } catch (_) { continue; }
      if (!st.isFile()) continue;
      out.push({
        name: prettyName(f), file: f, url: urlBase + encodeURIComponent(f),
        kind, ext: extOf(f), size: st.size, at: st.mtimeMs,
      });
    }
    return out;
  }

  app.get('/api/forge/media', (req, res) => {
    let items = scan(UPLOADS_DIR, '/uploads/').concat(scan(ASSETS_DIR, '/workspace/assets/'));
    const want = String(req.query.kind || '').toLowerCase();
    if (want && want !== 'all') items = items.filter((x) => x.kind === want);
    items.sort((a, b) => b.at - a.at);
    const counts = items.reduce((m, x) => { m[x.kind] = (m[x.kind] || 0) + 1; return m; }, {});
    res.json({ items: items.slice(0, 500), total: items.length, counts });
  });

  console.log('[forge-media] ready — GET /api/forge/media (Content Browser: models/images/audio/video/env)');
};
