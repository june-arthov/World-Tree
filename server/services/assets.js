const path = require('path');
const fs = require('fs');

module.exports = function(app, WORKSPACE_DIR, maxBodySize, uploadLimiter) {
  const ASSETS_DIR = path.join(WORKSPACE_DIR, 'assets');
  if (!fs.existsSync(ASSETS_DIR)) fs.mkdirSync(ASSETS_DIR, { recursive: true });
  app.use('/workspace/assets', require('express').static(ASSETS_DIR));

  const AVATARS_DIR = path.join(WORKSPACE_DIR, 'avatars');
  if (!fs.existsSync(AVATARS_DIR)) fs.mkdirSync(AVATARS_DIR, { recursive: true });
  app.use('/workspace/avatars', require('express').static(AVATARS_DIR));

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
