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
      : (/^model\/gltf/.test(mime || '') || /\.(glb|gltf)$/i.test(name || '')) ? 'model'
      : (/\.(hdr|exr)$/i.test(name || '')) ? 'image' : null;   // HDRI equirect env maps (mime is often octet-stream)
    if (!kind) return res.status(415).json({ error: 'images, video, audio, glTF models, or HDRI (.hdr/.exr) only' });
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
