const path = require('path');
const fs = require('fs');

module.exports = function(app, WORKSPACE_DIR) {
  // List files
  app.get('/api/files', (req, res) => {
    const relativePath = req.query.path || '';
    const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));
    if (!safePath.startsWith(WORKSPACE_DIR)) {
      return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
    }
    try {
      const items = fs.readdirSync(safePath);
      const result = items.map(item => {
        const itemPath = path.join(safePath, item);
        const stat = fs.statSync(itemPath);
        return { name: item, relativePath: path.relative(WORKSPACE_DIR, itemPath).replace(/\\/g, '/'), isDir: stat.isDirectory(), size: stat.size, modifiedAt: stat.mtime };
      });
      res.json({ success: true, files: result });
    } catch (error) {
      res.status(500).json({ error: 'Failed to read workspace: ' + error.message });
    }
  });

  // Read file content
  app.get('/api/files/content', (req, res) => {
    const relativePath = req.query.path;
    if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });
    const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));
    if (!safePath.startsWith(WORKSPACE_DIR)) {
      return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
    }
    try {
      if (!fs.existsSync(safePath)) return res.status(404).json({ error: 'Target file not found' });
      const content = fs.readFileSync(safePath, 'utf8');
      res.json({ success: true, content });
    } catch (error) {
      res.status(500).json({ error: 'Failed to read file: ' + error.message });
    }
  });

  // Save file
  app.post('/api/files/save', (req, res) => {
    const { path: relativePath, content } = req.body;
    if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });
    const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));
    if (!safePath.startsWith(WORKSPACE_DIR)) {
      return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
    }
    try {
      fs.writeFileSync(safePath, content, 'utf8');
      res.json({ success: true, message: 'File written successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to save file: ' + error.message });
    }
  });

  // Upload file
  app.post('/api/files/upload', (req, res) => {
    const { path: relativePath, content, isBinary } = req.body;
    if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });
    const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));
    if (!safePath.startsWith(WORKSPACE_DIR)) {
      return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
    }
    try {
      const parentDir = path.dirname(safePath);
      if (!fs.existsSync(parentDir)) fs.mkdirSync(parentDir, { recursive: true });
      const buffer = isBinary ? Buffer.from(content, 'base64') : content;
      fs.writeFileSync(safePath, buffer, isBinary ? null : 'utf8');
      res.json({ success: true, message: 'File uploaded successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to upload file: ' + error.message });
    }
  });

  // Delete file
  app.post('/api/files/delete', (req, res) => {
    const { path: relativePath } = req.body;
    if (!relativePath) return res.status(400).json({ error: 'Path parameter is required' });
    const safePath = path.normalize(path.join(WORKSPACE_DIR, relativePath));
    if (!safePath.startsWith(WORKSPACE_DIR)) {
      return res.status(403).json({ error: 'Access Denied: Path outside workspace sandbox' });
    }
    try {
      if (!fs.existsSync(safePath)) return res.status(404).json({ error: 'Target file/folder not found' });
      const stat = fs.statSync(safePath);
      if (stat.isDirectory()) fs.rmSync(safePath, { recursive: true });
      else fs.unlinkSync(safePath);
      res.json({ success: true, message: 'Deleted successfully' });
    } catch (error) {
      res.status(500).json({ error: 'Failed to delete file/folder: ' + error.message });
    }
  });
};
