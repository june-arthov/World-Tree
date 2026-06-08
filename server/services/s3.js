const path = require('path');
const fs = require('fs');
const { saveJsonAtomic } = require('../config');

module.exports = function(app, WORKSPACE_DIR, s3Config, S3_CONFIG_FILE) {
  const s3Files = {
    'cinematic_trailer.mp4': { size: '24.5 MB', desc: 'Video Clip Asset', content: '=== Simulated S3 Video Binary Stream ===' },
    'background_music.ogg': { size: '3.2 MB', desc: 'Audio Sound Track', content: '=== Simulated S3 Audio Binary Stream ===' },
    'highres_textures.zip': { size: '18.0 MB', desc: 'Compressed Texture Map', content: '=== Simulated S3 Compressed Textures ===' },
    'backup_db_dump.sql': { size: '8.5 MB', desc: 'PostgreSQL DB Backup SQL', content: '=== Simulated S3 DB Snapshot SQL ===' }
  };

  // S3 config endpoints
  app.get('/api/cloud/s3-config', (req, res) => { res.json(s3Config); });

  app.post('/api/cloud/s3-config', (req, res) => {
    Object.assign(s3Config, req.body);
    saveJsonAtomic(S3_CONFIG_FILE, s3Config);
    res.json({ success: true });
  });

  // Sync file locally
  app.post('/api/cloud/sync-file', (req, res) => {
    const { filename, action } = req.body;
    if (!filename || !action) return res.status(400).json({ error: 'Filename and action are required' });
    const targetPath = path.join(WORKSPACE_DIR, filename);
    try {
      if (action === 'download') {
        const fileData = s3Files[filename];
        if (!fileData) return res.status(404).json({ error: 'File not found in S3 bucket index' });
        fs.writeFileSync(targetPath, fileData.content, 'utf8');
        res.json({ success: true, message: `Synced ${filename} locally.` });
      } else if (action === 'delete') {
        if (fs.existsSync(targetPath)) fs.unlinkSync(targetPath);
        res.json({ success: true, message: `Cleared local space by deleting ${filename}.` });
      } else {
        res.status(400).json({ error: 'Invalid action' });
      }
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
};
