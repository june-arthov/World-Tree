// geo.js — open-source map/terrain tile proxy for the BDF world-map (scroll §3 planet scale).
// Server-side fetch + disk cache so we (a) respect OSM's tile usage policy (valid User-Agent +
// caching, low volume), (b) dodge browser CSP, (c) keep ONE place to add OSS layers later.
// NO Google/proprietary imagery — open layers only.
const fs = require('fs');
const path = require('path');
const https = require('https');

module.exports = function (app, WORKSPACE_DIR) {
  const CACHE = path.join(WORKSPACE_DIR, 'farmforge', 'tiles');

  // open / public-domain layer sources. Each builds a full upstream tile URL (z,x,y).
  const LAYERS = {
    osm:     { url: (z,x,y) => `https://tile.openstreetmap.org/${z}/${x}/${y}.png`, ext: 'png', ct: 'image/png' },           // OpenStreetMap (ODbL)
    topo:    { url: (z,x,y) => `https://a.tile.opentopomap.org/${z}/${x}/${y}.png`, ext: 'png', ct: 'image/png' },          // OpenTopoMap (CC-BY-SA)
    terrain: { url: (z,x,y) => `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`, ext: 'png', ct: 'image/png' }, // AWS open elevation
    aerial:  { url: (z,x,y) => `https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/${z}/${y}/${x}`, ext: 'jpg', ct: 'image/jpeg' }, // USGS NAIP (PUBLIC DOMAIN) — note {z}/{y}/{x}
  };
  const UA = 'XibuDojo-FarmForge/0.1 (+https://dreamballz.com; admin@xibu.live)';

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

    const L = LAYERS[layer];
    const dir = path.join(CACHE, layer, String(z), String(x));
    const file = path.join(dir, y + '.' + L.ext);
    res.set('Cache-Control', 'public, max-age=604800');
    if (fs.existsSync(file)) { res.type(L.ct); return fs.createReadStream(file).pipe(res); }

    fetchTile(L.url(z, x, y), (err, buf) => {
      if (err) return res.status(502).json({ error: 'tile fetch failed: ' + err.message });
      try { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(file, buf); } catch (e) {}
      res.type(L.ct).send(buf);
    });
  });

  // GET /api/public/earth-texture — NASA Blue Marble (public domain), proxied + cached
  const EARTH_TEX = 'https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57752/land_shallow_topo_2048.jpg';
  app.get('/api/public/earth-texture', (req, res) => {
    const f = path.join(CACHE, 'earth', 'bluemarble-2048.jpg');
    res.set('Cache-Control', 'public, max-age=2592000');
    if (fs.existsSync(f)) { res.type('jpeg'); return fs.createReadStream(f).pipe(res); }
    fetchTile(EARTH_TEX, (err, buf) => {
      if (err) return res.status(502).json({ error: 'earth texture fetch failed: ' + err.message });
      try { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); } catch (e) {}
      res.type('jpeg').send(buf);
    });
  });

  // GET /api/public/sections — real Oregon PLSS survey sections at the farm (cached)
  app.get('/api/public/sections', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(WORKSPACE_DIR, 'farmforge', 'sections.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'sections not found' }); }
  });

  // GET /api/public/soil — real USDA SSURGO soil summary at the farm (cached)
  app.get('/api/public/soil', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(WORKSPACE_DIR, 'farmforge', 'soil-summary.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'soil not found' }); }
  });

  // GET /api/public/streams — real USGS NHD flowlines around the farm (cached)
  app.get('/api/public/streams', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(WORKSPACE_DIR, 'farmforge', 'streams.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'streams not found' }); }
  });

  // ── Scene compositions (BLOCK-SYSTEM P4 / SCENE-PACKAGE F1): save/load the block tree ──
  const COMP = path.join(WORKSPACE_DIR, 'farmforge', 'compositions');
  const slugify = s => String(s || '').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 64);
  app.get('/api/public/composition', (req, res) => {
    try { res.json({ compositions: fs.existsSync(COMP) ? fs.readdirSync(COMP).filter(f => f.endsWith('.json')).map(f => f.replace(/\.json$/, '')) : [] }); }
    catch (e) { res.json({ compositions: [] }); }
  });
  app.get('/api/public/composition/:slug', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(COMP, slugify(req.params.slug) + '.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'composition not found' }); }
  });
  app.post('/api/public/composition', (req, res) => {
    try {
      const b = req.body || {}; const slug = slugify(b.slug || b.name); if (!slug) return res.status(400).json({ error: 'name/slug required' });
      const nodes = Array.isArray(b.nodes) ? b.nodes.slice(0, 2000) : [];   // cap
      const doc = { slug, name: String(b.name || slug).slice(0, 120), nodes, savedAt: new Date().toISOString() };
      if (!fs.existsSync(COMP)) fs.mkdirSync(COMP, { recursive: true });
      fs.writeFileSync(path.join(COMP, slug + '.json'), JSON.stringify(doc, null, 2));
      res.json({ success: true, slug, count: nodes.length });
    } catch (e) { res.status(500).json({ error: 'save failed: ' + e.message }); }
  });

  // GET /api/public/watershed — real USGS WBD HUC12 boundary for the farm (cached)
  app.get('/api/public/watershed', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(WORKSPACE_DIR, 'farmforge', 'watershed.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'watershed not found' }); }
  });

  // GET /api/public/water — real EPA WQP water summary for the Condon Canyon station (cached)
  app.get('/api/public/water', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(WORKSPACE_DIR, 'farmforge', 'water-summary.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'water summary not found' }); }
  });

  // GET /api/public/farm-data — the real Pryor Farms operation data (for Percy/agents to parse)
  app.get('/api/public/farm-data', (req, res) => {
    try { res.json(JSON.parse(fs.readFileSync(path.join(WORKSPACE_DIR, 'farmforge', 'farm-data.json'), 'utf8'))); }
    catch (e) { res.status(404).json({ error: 'farm-data not found' }); }
  });

  // GET /api/public/geo/layers — advertise available OSS layers + attribution
  app.get('/api/public/geo/layers', (req, res) => {
    res.json({ layers: [
      { id: 'aerial', name: 'USGS Aerial (NAIP)', attribution: 'USGS / The National Map — public domain' },
      { id: 'topo', name: 'OpenTopoMap', attribution: '© OpenTopoMap (CC-BY-SA)' },
      { id: 'osm', name: 'OpenStreetMap', attribution: '© OpenStreetMap contributors (ODbL)' },
      { id: 'terrain', name: 'Terrarium elevation', attribution: 'AWS Open Data / Mapzen' },
    ] });
  });
};
