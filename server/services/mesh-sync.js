// ═══ Mesh Sync — Forge → Mesh Service Book bridge ═══
// Watches the forge scene index and writes updated service descriptors
// to the mesh spool directory for hello-mesh ingestion.
//
// On scene upload/publish/delete: updates forge TXT record with counts.
// Writes to /var/run/mjolnir/pending/forge.json every 10s or on change.

const fs = require('fs');
const path = require('path');

const SPOOL_DIR = '/var/run/mjolnir/pending';
const DIRECTORY_FILE = '/var/run/mjolnir/directory.json';
const SERVICE_FILE = path.join(SPOOL_DIR, 'forge.json');
const SYNC_INTERVAL_MS = 10000; // 10s

module.exports = function(app, SCENES_DIR) {
  let lastSceneCount = -1;
  let lastPublishedCount = -1;
  let lastFormats = '';
  let lastTotalSize = 0;

  function getSceneIndex() {
    const indexFile = path.join(SCENES_DIR, 'scenes.json');
    try {
      if (fs.existsSync(indexFile)) {
        return JSON.parse(fs.readFileSync(indexFile, 'utf8'));
      }
    } catch(e) {}
    return { scenes: [], updated: null };
  }

  function writeServiceDescriptor() {
    const idx = getSceneIndex();
    const scenes = idx.scenes || [];
    const published = scenes.filter(s => s.published !== false).length;
    const formats = {};
    scenes.forEach(s => { if (s.format) formats[s.format] = (formats[s.format] || 0) + 1; });
    const formatList = Object.keys(formats).sort().join(',');
    const totalSize = scenes.reduce((sum, s) => sum + (s.size || 0), 0);

    // Skip if nothing changed
    if (scenes.length === lastSceneCount && published === lastPublishedCount &&
        formatList === lastFormats && totalSize === lastTotalSize) {
      return;
    }

    lastSceneCount = scenes.length;
    lastPublishedCount = published;
    lastFormats = formatList;
    lastTotalSize = totalSize;

    const descriptor = {
      name: 'forge',
      hostname: 'forge.dreamballz.com',
      ip: '72.62.121.139',
      port: 443,
      protocol: 'https',
      txt: {
        version: '2.0',
        description: 'BLEEVR Forge Workshop — 3D scene upload, version, verify, publish',
        formats: formatList || 'glb,gltf,fbx,obj,usd,usdz,stl,ply,abc,scape',
        scene_count: String(scenes.length),
        published_count: String(published),
        total_size_mb: (totalSize / (1024 * 1024)).toFixed(1),
        node_id: 'xibudojo',
        updated: idx.updated || new Date().toISOString()
      }
    };

    try {
      if (!fs.existsSync(SPOOL_DIR)) {
        fs.mkdirSync(SPOOL_DIR, { recursive: true });
      }
      fs.writeFileSync(SERVICE_FILE, JSON.stringify(descriptor, null, 2));

      // Also update the live directory.json for immediate mesh API visibility
      if (fs.existsSync(DIRECTORY_FILE)) {
        const dir = JSON.parse(fs.readFileSync(DIRECTORY_FILE, 'utf8'));
        dir.services = dir.services || [];
        const existingIdx = dir.services.findIndex(s => s.name === 'forge');
        const meshEntry = {
          name: descriptor.name,
          hostname: descriptor.hostname,
          ip: descriptor.ip,
          port: descriptor.port,
          protocol: descriptor.protocol,
          txt: descriptor.txt
        };
        if (existingIdx >= 0) {
          dir.services[existingIdx] = meshEntry;
        } else {
          dir.services.push(meshEntry);
        }
        dir.updated = new Date().toISOString();
        fs.writeFileSync(DIRECTORY_FILE, JSON.stringify(dir, null, 2));
      }

      console.log(`[MeshSync] Wrote forge descriptor: ${scenes.length} scenes, ${published} published, ${formatList}`);
    } catch(e) {
      console.error(`[MeshSync] Write error: ${e.message}`);
    }
  }

  // Initial write
  writeServiceDescriptor();

  // Periodic sync
  setInterval(writeServiceDescriptor, SYNC_INTERVAL_MS);

  // Also sync on forge upload events by watching the index
  let lastMtime = 0;
  setInterval(() => {
    const indexFile = path.join(SCENES_DIR, 'scenes.json');
    try {
      const stat = fs.statSync(indexFile);
      if (stat.mtimeMs > lastMtime) {
        lastMtime = stat.mtimeMs;
        writeServiceDescriptor();
      }
    } catch(e) {}
  }, 3000);

  // API endpoint: force mesh sync
  app.post('/api/forge/mesh-sync', (req, res) => {
    writeServiceDescriptor();
    res.json({ success: true, mesh_service_file: SERVICE_FILE });
  });

  // API endpoint: current mesh descriptor
  app.get('/api/forge/mesh-descriptor', (req, res) => {
    try {
      if (fs.existsSync(SERVICE_FILE)) {
        res.json(JSON.parse(fs.readFileSync(SERVICE_FILE, 'utf8')));
      } else {
        res.json({ error: 'No mesh descriptor written yet' });
      }
    } catch(e) {
      res.status(500).json({ error: e.message });
    }
  });

  // API endpoint: announce/unannounce a mesh service (from Blender/BLEEVR)
  app.post('/api/forge/mesh-announce', (req, res) => {
    const { name, hostname, ip, port, protocol, txt, action } = req.body || {};
    if (!name) return res.status(400).json({ error: 'name required' });

    try {
      if (!fs.existsSync(DIRECTORY_FILE)) {
        return res.status(503).json({ error: 'mesh directory not available' });
      }
      const dir = JSON.parse(fs.readFileSync(DIRECTORY_FILE, 'utf8'));
      dir.services = dir.services || [];

      if (action === 'remove') {
        dir.services = dir.services.filter(s => s.name !== name);
      } else {
        const existingIdx = dir.services.findIndex(s => s.name === name);
        const entry = { name, hostname: hostname || name, ip: ip || '127.0.0.1', port: port || 0, protocol: protocol || 'http', txt: txt || {} };
        if (existingIdx >= 0) dir.services[existingIdx] = entry;
        else dir.services.push(entry);
      }
      dir.updated = new Date().toISOString();
      fs.writeFileSync(DIRECTORY_FILE, JSON.stringify(dir, null, 2));
      console.log(`[MeshSync] ${action === 'remove' ? 'Removed' : 'Announced'} service: ${name}`);
      res.json({ success: true, service: name, action: action || 'announce' });
    } catch(e) {
      res.status(500).json({ error: e.message });
    }
  });

  console.log('[MeshSync] Service registered — forge → mesh spool sync + announce API');
};
