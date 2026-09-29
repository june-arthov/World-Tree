## inventory.js implementation stub

// The file will live under `public/ui/inventory.js`.  It exposes a tiny
// REST API and holds a connection to the SQLite DB defined in
// `public/ui/inventory_spec.md`.  Each call uses the same DB connection
// so multiple concurrent requests are safe.

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const multer = require('multer');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');

const dbPath = path.join(__dirname, '..', 'inventory.db');
const mediaDir = path.join(__dirname, '..', 'media');

// Ensure media folder
if (!fs.existsSync(mediaDir)) fs.mkdirSync(mediaDir, { recursive: true });

const db = new sqlite3.Database(dbPath); // `CREATE TABLE IF NOT EXISTS` handled in migration

const router = express.Router();
const upload = multer({ dest: path.join(mediaDir, 'tmp') });

// ---- Helpers ---------------------------------------------------------------
function hashFile(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash('sha256');
    const stream = fs.createReadStream(filePath);
    stream.on('error', reject);
    stream.on('data', chunk => hash.update(chunk));
    stream.on('end', () => resolve(hash.digest('hex')));
  });
}

async function storeFile(src, targetHash, ext) {
  const targetPath = path.join(mediaDir, `${targetHash}.${ext}`);
  await fs.promises.rename(src, targetPath);
  return `/media/${targetHash}.${ext}`;
}

// ---- API ------------------------------------------------------------------
router.get('/inventory', (req, res) => {
  db.all('SELECT * FROM items', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

router.post('/inventory', upload.single('file'), async (req, res) => {
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'No file uploaded' });

  try {
    const hash = await hashFile(file.path);
    const ext = path.extname(file.originalname).slice(1) || 'bin';
    const url = await storeFile(file.path, hash, ext);

    const { type = 'generic', title = '', tags = '' } = req.body;
    const id = crypto.randomBytes(8).toString('hex');

    db.run(
      'INSERT INTO items (id, type, title, tags, hash, url) VALUES (?,?,?,?,?,?)',
      [id, type, title, tags, hash, url],
      function(err) {
        if (err) return res.status(500).json({ error: err.message });
        res.status(201).json({ id, url });
        // simple event broadcast – real implementation uses ws server
        const payload = { id, type, title, tags, hash, url };
        if (global.io) global.io.emit('inventory_added', payload);
      }
    );
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

router.delete('/inventory/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT url FROM items WHERE id = ?', [id], async (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });

    db.run('DELETE FROM items WHERE id = ?', [id], function(err) {
      if (err) return res.status(500).json({ error: err.message });
      // remove file
      const filePath = path.join(__dirname, '..', row.url.replace('/media/', 'media/'));
      fs.unlink(filePath, () => {});
      res.json({ ok: true });
    });
  });
});

module.exports = router;
