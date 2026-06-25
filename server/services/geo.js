// geo.js — open-source map/terrain tile proxy for the BDF world-map (scroll §3 planet scale).
// Server-side fetch + disk cache so we (a) respect OSM's tile usage policy (valid User-Agent +
// caching, low volume), (b) dodge browser CSP, (c) keep ONE place to add OSS layers later.
// NO Google/proprietary imagery — open layers only.
const fs = require('fs');
const path = require('path');
const https = require('https');

module.exports = function (app, WORKSPACE_DIR) {
  const CACHE = path.join(WORKSPACE_DIR, 'farmforge', 'tiles');

  // open-source layer sources ({z}/{x}/{y})
  const LAYERS = {
    osm:     z => `https://tile.openstreetmap.org/${z}`,            // OpenStreetMap (ODbL)
    topo:    z => `https://a.tile.opentopomap.org/${z}`,           // OpenTopoMap (CC-BY-SA)
    terrain: z => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}`, // AWS open elevation
  };
  const HOST = {
    osm: 'tile.openstreetmap.org', topo: 'a.tile.opentopomap.org', terrain: 's3.amazonaws.com',
  };
  const UA = 'XibuDojo-FarmForge/0.1 (+https://xibudojo.com; admin@xibu.live)';

  function fetchTile(url, cb) {
    https.get(url, { headers: { 'User-Agent': UA } }, res => {
      if (res.statusCode !== 200) { res.resume(); return cb(new Error('upstream ' + res.statusCode)); }
      const chunks = []; res.on('data', d => chunks.push(d)); res.on('end', () => cb(null, Buffer.concat(chunks)));
    }).on('error', cb);
  }

  // GET /api/public/tile/:layer/:z/:x/:y.png  — cached OSS tile
  app.get('/api/public/tile/:layer/:z/:x/:y', (req, res) => {
    const layer = String(req.params.layer);
    if (!LAYERS[layer]) return res.status(400).json({ error: 'unknown layer (osm|topo|terrain)' });
    const z = parseInt(req.params.z, 10), x = parseInt(req.params.x, 10), y = parseInt((req.params.y + '').replace(/\.png$/, ''), 10);
    const n = Math.pow(2, z);
    if (!(z >= 0 && z <= 19 && x >= 0 && x < n && y >= 0 && y < n)) return res.status(400).json({ error: 'tile out of range' });

    const dir = path.join(CACHE, layer, String(z), String(x));
    const file = path.join(dir, y + '.png');
    res.set('Cache-Control', 'public, max-age=604800');
    if (fs.existsSync(file)) { res.type('png'); return fs.createReadStream(file).pipe(res); }

    fetchTile(LAYERS[layer](z) + `/${x}/${y}.png`, (err, buf) => {
      if (err) return res.status(502).json({ error: 'tile fetch failed: ' + err.message });
      try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, buf); } catch (e) {}
      res.type('png').send(buf);
    });
  });

  // GET /api/public/geo/layers — advertise available OSS layers + attribution
  app.get('/api/public/geo/layers', (req, res) => {
    res.json({ layers: [
      { id: 'osm', name: 'OpenStreetMap', attribution: '© OpenStreetMap contributors (ODbL)' },
      { id: 'topo', name: 'OpenTopoMap', attribution: '© OpenTopoMap (CC-BY-SA)' },
      { id: 'terrain', name: 'Terrarium elevation', attribution: 'AWS Open Data / Mapzen' },
    ] });
  });
};
