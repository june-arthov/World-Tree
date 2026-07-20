// Protocol Schema Server — serves JSON Schema files from /var/www/protocol/
const express = require('express');
const path = require('path');
const fs = require('fs');

module.exports = function(app) {
  const PROTOCOL_DIR = '/var/www/protocol';

  // Serve protocol schema files with CORS
  app.use('/protocol', (req, res, next) => {
    const filePath = path.join(PROTOCOL_DIR, req.path.replace(/^\/protocol\/?/, '') || 'README.md');

    // Security: prevent path traversal
    if (!filePath.startsWith(PROTOCOL_DIR)) {
      return res.status(403).json({ error: 'forbidden' });
    }

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: 'not found', path: req.path });
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentTypes = {
      '.json': 'application/json',
      '.md': 'text/markdown; charset=utf-8',
      '.txt': 'text/plain; charset=utf-8',
    };

    res.setHeader('Content-Type', contentTypes[ext] || 'application/octet-stream');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    fs.createReadStream(filePath).pipe(res);
  });

  // Also handle /protocol/ (directory listing)
  app.get('/protocol/', (req, res) => {
    try {
      const files = fs.readdirSync(PROTOCOL_DIR)
        .filter(f => f.endsWith('.json') || f.endsWith('.md'))
        .map(f => ({
          name: f,
          url: `/protocol/${f}`,
          size: fs.statSync(path.join(PROTOCOL_DIR, f)).size
        }));
      res.json({ files, count: files.length });
    } catch(e) {
      res.status(500).json({ error: e.message });
    }
  });

  console.log('[Protocol] Schema server registered — /protocol/*');
};
