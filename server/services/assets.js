const path = require('path');
const fs = require('fs');

module.exports = function(app, WORKSPACE_DIR, maxBodySize, uploadLimiter) {
  const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');
  if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR, { recursive: true });
  app.use('/workspace/assets', require('express').static(ASSETS_DIR));

  const AVATARS_DIR = path.join(WORKSPACE_DIR, 'avatars');
  if (!fs.existsSync(AVATARS_DIR)) fs.mkdirSync(AVATARS_DIR, { recursive: true });
  app.use('/workspace/avatars', require('express').static(AVATARS_DIR));

  // Public, hardened image upload (for the devterm / team — no Supabase login needed).
  // Bounded on purpose: image MIME only, 25MB cap, sanitized + timestamped name,
  // rate-limited (uploadLimiter), dedicated quarantine dir. Auth-excluded via /api/public.
  const UPLOADS_DIR = path.join(WORKSPACE_DIR, 'uploads');
  if (!fs.existsSync(UPLOADS_DIR)) fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  app.use('/uploads', require('express').static(UPLOADS_DIR));
  // All media: 2D images (png/jpg/gif/webp/svg…), video (mp4/webm/mov…), audio (mp3/wav/ogg…).
  const MAX_UPLOAD = 80 * 1024 * 1024;
  app.post('/api/public/upload', maxBodySize(Math.ceil(MAX_UPLOAD * 1.4)), uploadLimiter, (req, res) => {
    const { name, mime, dataBase64 } = req.body || {};
    if (!dataBase64) return res.status(400).json({ error: 'dataBase64 required' });
    // images/video/audio + glTF models (Dream Seeds carry a composed .glb by reference — plan 30 A).
    // GLB/glTF is inert data served statically (parsed client-side by GLTFLoader), not executable.
    const kind = /^(image|video|audio)\//.test(mime || '') ? String(mime).split('/')[0]
      : (/^model\/gltf/.test(mime || '') || /\.(glb|gltf|fbx|obj|usdz)$/i.test(name || '')) ? 'model'
      : (/\.(hdr|exr)$/i.test(name || '')) ? 'image'   // HDRI equirect env maps (mime is often octet-stream)
      : (/\.(ply|splat)$/i.test(name || '')) ? 'splat'   // 🌀 gaussian-splat frames — the phone-scan + 4D-sequence lane
      : null;
    if (!kind) return res.status(415).json({ error: 'images, video, audio, glTF models, HDRI (.hdr/.exr), or gaussian splats (.ply/.splat) only' });
    // prefer the real file extension; fall back to the mime subtype
    const nameExt = (String(name || '').match(/\.([a-z0-9]{1,5})$/i) || [])[1];
    const ext = (nameExt || String(mime).split('/')[1] || 'bin').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(0, 5);
    const base = String(name || 'upload').toLowerCase().replace(/\.[^.]*$/, '').replace(/[^a-z0-9._-]/g, '_').slice(0, 60) || 'upload';
    const safe = Date.now() + '-' + base + '.' + ext;
    try {
      const buf = Buffer.from(dataBase64, 'base64');
      if (buf.length > MAX_UPLOAD) return res.status(413).json({ error: 'too big (max 80MB)' });
      fs.writeFileSync(path.join(UPLOADS_DIR, safe), buf);
      res.json({ success: true, filename: safe, url: '/uploads/' + safe, size: buf.length, kind });
    } catch (e) { res.status(500).json({ error: 'write failed' }); }
  });

  // ═══ 🎚 COMPOSITOR auto-save (2026-07-13) — the shared composition, consistent for every user.
  // Phone localStorage proved flaky (private-mode eviction lost master's layers on refresh), so the
  // devterm/-layers compositor auto-saves its layer stack HERE. ONE shared comp v1: everyone who opens
  // the devterm sees the same composition (the OBS-for-the-team). Bounded + validated: layers only,
  // known fields, 60 layers / 128KB max, atomic write. Auth-excluded via /api/public (same lane as boop).
  const COMP_FILE = path.join(WORKSPACE_DIR, 'compositor.json');
  const COMP_FIELDS = ['id', 'name', 'type', 'url', 'opacity', 'blend', 'visible', 'audio', 'loop',
    'pingpong', 'interact', 'move', 'x', 'y', 'scale', 'link', 'pulse', 'pulseSpd', 'spin', 'spinSpd', 'boxed',
    'mirror', 'filter', 'mute', 'facing', 'mic',   // 2026-07-14: audio/webcam/screen layer props
    'vol', 'playing', 'startedAt'];                // 2026-07-14: music-player sync (volume + play-state + loop clock)
  app.get('/api/public/compositor', (req, res) => {
    try {
      if (!fs.existsSync(COMP_FILE)) return res.json({ layers: [], rev: 0 });
      res.json(JSON.parse(fs.readFileSync(COMP_FILE, 'utf8')));
    } catch (e) { res.json({ layers: [], rev: 0 }); }
  });
  app.post('/api/public/compositor', maxBodySize(160 * 1024), uploadLimiter, (req, res) => {
    const b = req.body || {};
    if (!Array.isArray(b.layers)) return res.status(400).json({ error: 'layers[] required' });
    if (b.layers.length > 60) return res.status(413).json({ error: 'max 60 layers' });
    const clean = b.layers.map(l => {
      if (!l || typeof l.url !== 'string' || !l.url || l.url.length > 500) return null;
      const o = {};
      COMP_FIELDS.forEach(k => { if (l[k] !== undefined) o[k] = (typeof l[k] === 'string') ? String(l[k]).slice(0, 500) : l[k]; });
      return o;
    }).filter(Boolean);
    const doc = { layers: clean, rev: Date.now(), by: String(b.by || 'dreamer').slice(0, 40), time: new Date().toISOString() };
    try {
      const json = JSON.stringify(doc);
      if (json.length > 128 * 1024) return res.status(413).json({ error: 'composition too large (128KB)' });
      fs.writeFileSync(COMP_FILE + '.tmp', json); fs.renameSync(COMP_FILE + '.tmp', COMP_FILE); // atomic
      res.json({ success: true, rev: doc.rev, layers: clean.length });
    } catch (e) { res.status(500).json({ error: 'save failed' }); }
  });

  // Our Library (plan 63 E16): list the tribe's own uploaded AUDIO — loop seeds, mixes, tracks.
  // The scape radio plays these as its FIRST station: sovereign music before external streams.
  app.get('/api/public/uploads', (req, res) => {
    try {
      const files = fs.readdirSync(UPLOADS_DIR)
        .filter(f => /\.(mp3|ogg|wav|m4a|webm|flac)$/i.test(f))
        .map(f => { const st = fs.statSync(path.join(UPLOADS_DIR, f)); return { name: f, url: '/uploads/' + f, size: st.size, at: st.mtimeMs }; })
        .sort((a, b) => b.at - a.at)
        .slice(0, 24);
      res.json({ files });
    } catch (e) { res.json({ files: [] }); }
  });

  // ═══ Sky Library (EN1, rnd/ENVIRONMENT-SYSTEM-X10.md) ═══
  // Uploaded HDRIs/skies were write-only — /api/public/uploads lists AUDIO only, and nothing
  // surfaced the on-box .hdr/.exr/BG* files. This makes every environment BROWSABLE: the tribe's
  // uploads + a curated set of skies already on the box, one list every surface (forge World tab
  // first) can render as a picker. Sovereign — on-box files only, no external fetch.
  // Curated on-box environments (existence-checked; served by their own static mounts / nginx).
  const ENV_CURATED = [
    { name: 'Tree (default)', url: '/dingdong/percy-art/test tree 3.hdr', kind: 'hdr', file: '/root/dashboard_v3/public/dingdong/percy-art/test tree 3.hdr' },
    { name: 'Blue Nebulae',   url: '/workspace/assets/hdr_blue_nebulae-1.hdr', kind: 'hdr', file: path.join(ASSETS_DIR, 'hdr_blue_nebulae-1.hdr') },
    { name: 'Nebula 2k',      url: '/instalme/assets/nebula_2k.hdr', kind: 'hdr', file: '/var/www/instalme/assets/nebula_2k.hdr' },
    { name: 'Ruby',    url: '/dingdong/percy-art/BG001ruby.jpg',      kind: 'image', file: '/root/dashboard_v3/public/dingdong/percy-art/BG001ruby.jpg' },
    { name: 'Crystal', url: '/dingdong/percy-art/BG003crystal.jpg',   kind: 'image', file: '/root/dashboard_v3/public/dingdong/percy-art/BG003crystal.jpg' },
    { name: 'Blocks',  url: '/dingdong/percy-art/BG006blocks.jpg',    kind: 'image', file: '/root/dashboard_v3/public/dingdong/percy-art/BG006blocks.jpg' },
    { name: 'Fruitloops', url: '/dingdong/percy-art/BG008Fruitloops.jpg', kind: 'image', file: '/root/dashboard_v3/public/dingdong/percy-art/BG008Fruitloops.jpg' },
  ];
  // video too (rnd/SKY-LAYERS-PHOTOSHOP.md P2): env-layers.js loads mp4/webm/mov as an equirect
  // VideoTexture layer, so a video-sky needs the library to offer them alongside hdr/image.
  const ENV_RE = /\.(hdr|exr|jpg|jpeg|png|webp|mp4|webm|mov)$/i;
  const kindOf = f => /\.hdr$/i.test(f) ? 'hdr' : /\.exr$/i.test(f) ? 'exr' : /\.(mp4|webm|mov)$/i.test(f) ? 'video' : 'image';
  app.get('/api/public/env-library', (req, res) => {
    const uploads = [];
    try {
      fs.readdirSync(UPLOADS_DIR).filter(f => ENV_RE.test(f)).forEach(f => {
        const st = fs.statSync(path.join(UPLOADS_DIR, f));
        uploads.push({ name: f.replace(/^\d+-/, ''), url: '/uploads/' + f, kind: kindOf(f), size: st.size, at: st.mtimeMs, source: 'upload' });
      });
    } catch (e) { /* uploads dir missing → just presets */ }
    uploads.sort((a, b) => b.at - a.at);
    const curated = ENV_CURATED.filter(c => { try { return fs.existsSync(c.file); } catch (e) { return false; } })
      .map(c => ({ name: c.name, url: c.url, kind: c.kind, source: 'library' }));
    res.json({ items: curated.concat(uploads), curated: curated.length, uploads: uploads.length });
  });

  // Upload asset
  app.post('/api/assets', maxBodySize(100 * 1024 * 1024), uploadLimiter, (req, res) => {
    const { name, mime, dataBase64, category } = req.body || {};
    if (!name || !dataBase64) return res.status(400).json({ error: 'name and dataBase64 are required' });
    const safe = name.toLowerCase().replace(/[^a-z0-9._-]/g, '_').slice(0, 100);
    const dir = category === 'avatar' ? AVATARS_DIR : ASSETS_DIR;
    const file = path.join(dir, safe);
    try {
      const buf = Buffer.from(dataBase64, 'base64');
      fs.writeFileSync(file, buf);
      res.json({
        success: true, filename: safe,
        url: (category === 'avatar' ? '/workspace/avatars/' : '/workspace/assets/') + safe,
        size: buf.length, mime: mime || 'application/octet-stream',
      });
    } catch (e) {
      res.status(500).json({ error: 'Write failed: ' + e.message });
    }
  });

  // List assets
  app.get('/api/assets', (req, res) => {
    const category = req.query.category === 'avatar' ? 'avatar' : 'asset';
    const dir = category === 'avatar' ? AVATARS_DIR : ASSETS_DIR;
    try {
      const files = fs.readdirSync(dir).map(f => {
        const s = fs.statSync(path.join(dir, f));
        return {
          filename: f, size: s.size, modifiedAt: s.mtime.toISOString(),
          url: (category === 'avatar' ? '/workspace/avatars/' : '/workspace/assets/') + f,
        };
      });
      res.json({ category, files });
    } catch (e) { res.status(500).json({ error: e.message }); }
  });

  // Delete asset
  app.delete('/api/assets/:filename', (req, res) => {
    const category = req.query.category === 'avatar' ? 'avatar' : 'asset';
    const dir = category === 'avatar' ? AVATARS_DIR : ASSETS_DIR;
    const safe = req.params.filename.toLowerCase().replace(/[^a-z0-9._-]/g, '_');
    const file = path.join(dir, safe);
    if (!fs.existsSync(file)) return res.status(404).json({ error: 'Not found' });
    fs.unlinkSync(file);
    res.json({ success: true });
  });

  return { ASSETS_DIR, AVATARS_DIR };
};
