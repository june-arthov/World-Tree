// ═══════════════════════════════════════════════════════════
// Compass API — Dreamballz Node Registry + Telemetry
// North Star Compass OS v2.0 integration
// ═══════════════════════════════════════════════════════════

const fs = require('fs');
const path = require('path');

const COMPASS_DIR = path.join(require('../config').DATA_DIR || '/root/dashboard_v3/data', 'compass');
const NODES_FILE = path.join(COMPASS_DIR, 'nodes.json');
const TELEMETRY_DIR = path.join(COMPASS_DIR, 'telemetry');

// Ensure directories
[COMPASS_DIR, TELEMETRY_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

// Load nodes
let nodes = {};
try { if (fs.existsSync(NODES_FILE)) nodes = JSON.parse(fs.readFileSync(NODES_FILE, 'utf8')); }
catch (e) { console.error('[compass] Failed to load nodes:', e.message); }

function saveNodes() {
  fs.writeFileSync(NODES_FILE, JSON.stringify(nodes, null, 2));
}

module.exports = function(app, opts) {
  var spatialBridge = (opts && opts.spatialBridge) || null;
  var faceforgeBridge = (opts && opts.faceforgeBridge) || null;
  // ── Register compass node ──
  app.post('/api/compass/register', (req, res) => {
    const { device_id, name, archetype, lat, lng, alt } = req.body || {};
    if (!device_id) return res.status(400).json({ error: 'device_id required' });

    const existing = nodes[device_id];
    if (existing) {
      existing.last_seen = new Date().toISOString();
      existing.online = true;
      saveNodes();
      return res.json({ status: 'already_registered', node: existing });
    }

    nodes[device_id] = {
      id: device_id,
      type: 'compass',
      name: name || device_id,
      archetype: archetype || 'navigator',
      position: { lat: lat || 0, lng: lng || 0, alt: alt || 0 },
      heading: 0,
      evolution: { stage: 'SPARK', stage_id: 0, sessions: 0 },
      oracle: { current_line: '', mood: 'neutral' },
      peers: [],
      alliance: null,
      badges: [],
      trail: [],
      last_seen: new Date().toISOString(),
      online: true,
      registered_at: new Date().toISOString()
    };
    saveNodes();
    console.log(`[compass] Registered: ${device_id} (${name || device_id})`);
    res.status(201).json({ status: 'registered', node: nodes[device_id] });
  });

  // ── Push telemetry ──
  app.post('/api/compass/telemetry', (req, res) => {
    const device_id = req.headers['x-device-id'] || req.body?.device_id;
    if (!device_id || !nodes[device_id]) return res.status(404).json({ error: 'device not registered' });

    const { lat, lng, alt, heading, evolution, oracle, peers, battery } = req.body || {};
    const node = nodes[device_id];

    if (lat !== undefined) node.position.lat = lat;
    if (lng !== undefined) node.position.lng = lng;
    if (alt !== undefined) node.position.alt = alt;
    if (heading !== undefined) node.heading = heading;
    if (evolution) node.evolution = evolution;
    if (oracle) node.oracle = oracle;
    if (peers !== undefined) node.peers_count = peers;
    if (battery !== undefined) node.battery = battery;
    node.last_seen = new Date().toISOString();
    node.online = true;

    // Append to trail (keep last 200 points)
    node.trail = node.trail || [];
    node.trail.push({ lat: node.position.lat, lng: node.position.lng, heading: node.heading, ts: node.last_seen });
    if (node.trail.length > 200) node.trail = node.trail.slice(-200);

    // Persist telemetry log
    const logFile = path.join(TELEMETRY_DIR, `${device_id}.ndjson`);
    fs.appendFileSync(logFile, JSON.stringify({ ts: node.last_seen, lat: node.position.lat, lng: node.position.lng, heading: node.heading }) + '\n');

    // ◆ Feed the spatial-bridge: compass telemetry updates the tetrahedral tensor
    try { if (spatialBridge) spatialBridge.updateFromCompass(device_id, { lat, lng, alt, heading, pitch: req.body.pitch, roll: req.body.roll }); } catch (e) {}

    // ◆ Feed the FaceForge device bridge: relay state to the browser composer
    try { if (faceforgeBridge) faceforgeBridge.updateDeviceState(device_id, { heading, pitch: req.body.pitch, roll: req.body.roll, emotion: req.body.emotion, stage: req.body.stage, needs: req.body.needs, audio: req.body.audio, firmware: req.body.firmware, peers: req.body.peers, self: req.body.self }); } catch (e) {}

    saveNodes();
    res.json({ status: 'ok', last_seen: node.last_seen });
  });

  // ── Heading only (lightweight) ──
  app.post('/api/compass/heading', (req, res) => {
    const device_id = req.headers['x-device-id'];
    if (!device_id || !nodes[device_id]) return res.status(404).json({ error: 'device not registered' });
    nodes[device_id].heading = req.body?.heading || 0;
    nodes[device_id].last_seen = new Date().toISOString();
    saveNodes();
    res.json({ status: 'ok' });
  });

  // ── Oracle whisper ──
  app.post('/api/compass/oracle', (req, res) => {
    const device_id = req.headers['x-device-id'];
    if (!device_id || !nodes[device_id]) return res.status(404).json({ error: 'device not registered' });
    nodes[device_id].oracle = { current_line: req.body?.whisper || '', mood: req.body?.mood || 'neutral' };
    nodes[device_id].last_seen = new Date().toISOString();
    saveNodes();
    res.json({ status: 'ok' });
  });

  // ── Evolution state ──
  app.post('/api/compass/evolution', (req, res) => {
    const device_id = req.headers['x-device-id'];
    if (!device_id || !nodes[device_id]) return res.status(404).json({ error: 'device not registered' });
    nodes[device_id].evolution = {
      stage: req.body?.stage || 'SPARK',
      stage_id: { SPARK: 0, EMBER: 1, FLAME: 2, STAR: 3 }[req.body?.stage] || 0,
      sessions: req.body?.sessions || 0,
      achievements: req.body?.achievements || 0
    };
    // Add stage badge
    if (req.body?.stage && !nodes[device_id].badges.includes(req.body.stage.toLowerCase())) {
      nodes[device_id].badges.push(req.body.stage.toLowerCase());
    }
    nodes[device_id].last_seen = new Date().toISOString();
    saveNodes();
    res.json({ status: 'ok' });
  });

  // ── Peer update ──
  app.post('/api/compass/peers', (req, res) => {
    const device_id = req.headers['x-device-id'];
    if (!device_id || !nodes[device_id]) return res.status(404).json({ error: 'device not registered' });
    nodes[device_id].peers_count = req.body?.peers_count || 0;
    nodes[device_id].nearest_rssi = req.body?.nearest_rssi;
    nodes[device_id].last_seen = new Date().toISOString();
    saveNodes();
    res.json({ status: 'ok' });
  });

  // ── Custom event ──
  app.post('/api/compass/event', (req, res) => {
    const device_id = req.headers['x-device-id'];
    if (!device_id) return res.status(400).json({ error: 'x-device-id header required' });
    const { event, data } = req.body || {};
    console.log(`[compass:event] ${device_id}: ${event}`, data ? JSON.stringify(data).slice(0, 200) : '');
    const logFile = path.join(TELEMETRY_DIR, `${device_id || 'unknown'}_events.ndjson`);
    fs.appendFileSync(logFile, JSON.stringify({ ts: new Date().toISOString(), device_id, event, data }) + '\n');
    res.json({ status: 'ok' });
  });

  // ── Query: single compass state ──
  app.get('/api/compass/:id/state', (req, res) => {
    const node = nodes[req.params.id];
    if (!node) return res.status(404).json({ error: 'compass not found' });
    res.json(node);
  });

  // ── Query: position history ──
  app.get('/api/compass/:id/history', (req, res) => {
    const node = nodes[req.params.id];
    if (!node) return res.status(404).json({ error: 'compass not found' });
    const limit = Math.min(parseInt(req.query.limit) || 100, 1000);
    res.json({
      device_id: req.params.id,
      trail: (node.trail || []).slice(-limit),
      total_points: (node.trail || []).length
    });
  });

  // ── Query: player profile ──
  app.get('/api/compass/:id/profile', (req, res) => {
    const node = nodes[req.params.id];
    if (!node) return res.status(404).json({ error: 'compass not found' });
    res.json({
      id: node.id,
      name: node.name,
      archetype: node.archetype,
      type: node.type,
      evolution: node.evolution,
      badges: node.badges,
      alliance: node.alliance,
      registered_at: node.registered_at,
      last_seen: node.last_seen,
      online: node.online
    });
  });

  // ── Query: achievements ──
  app.get('/api/compass/:id/achievements', (req, res) => {
    const node = nodes[req.params.id];
    if (!node) return res.status(404).json({ error: 'compass not found' });
    res.json({
      device_id: req.params.id,
      achievements: node.badges || [],
      count: (node.badges || []).length,
      evolution: node.evolution
    });
  });

  // ── Query: all active compasses (doormap constellation) ──
  app.get('/api/compass/constellation', (req, res) => {
    const now = Date.now();
    const active = Object.values(nodes).filter(n => n.online && (now - new Date(n.last_seen).getTime()) < 300000);
    res.json({
      total: Object.keys(nodes).length,
      active: active.length,
      nodes: active.map(n => ({
        id: n.id,
        name: n.name,
        archetype: n.archetype,
        position: n.position,
        heading: n.heading,
        evolution: n.evolution,
        oracle: n.oracle,
        peers_count: n.peers_count || 0,
        badges: n.badges || [],
        last_seen: n.last_seen
      }))
    });
  });

  // ── Mount compass web dashboard ──
  const compassPublic = '/var/www/compass';
  if (!fs.existsSync(compassPublic)) fs.mkdirSync(compassPublic, { recursive: true });
  const indexHtml = path.join(compassPublic, 'index.html');
  if (!fs.existsSync(indexHtml)) {
    fs.writeFileSync(indexHtml, `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>North Star Compass — Dreamballz</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#0a0a1a;color:#e0e0e0;font-family:system-ui,sans-serif;min-height:100vh}
.header{text-align:center;padding:40px 20px 20px;border-bottom:1px solid #1a1a3a}
.header h1{color:#00e5ff;font-size:2em;margin-bottom:8px}
.header p{color:#556688}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:20px;padding:30px;max-width:1400px;margin:0 auto}
.card{background:#0d1520;border:1px solid #1a1a3a;border-radius:16px;padding:20px;transition:border-color .3s}
.card:hover{border-color:#00e5ff}
.card h2{color:#00e5ff;font-size:1.2em;margin-bottom:8px}
.card .archetype{color:#8844ff;font-size:.85em;margin-bottom:12px}
.card .details{display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:.85em}
.card .label{color:#556688}
.card .value{color:#c0c0e0}
.stage-ember{border-color:#ff8844}.stage-flame{border-color:#ff4444}.stage-star{border-color:#ffcc00}
.badges{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
.badge{background:#1a1a3a;color:#00e5ff;padding:4px 12px;border-radius:12px;font-size:.75em}
.loading{text-align:center;padding:60px;color:#556688;font-size:1.2em}
.error{text-align:center;padding:60px;color:#ff4444}
</style></head>
<body>
<div class="header"><h1>🧭 North Star Compass</h1><p>Dreamballz Constellation — Active Compass Nodes</p></div>
<div id="app" class="grid"><div class="loading">Loading constellation...</div></div>
<script>
async function load() {
  try {
    const r = await fetch('/api/compass/constellation');
    const d = await r.json();
    const app = document.getElementById('app');
    if (!d.nodes || d.nodes.length === 0) {
      app.innerHTML = '<div class="loading">No compasses detected. Power on your North Star device.</div>';
      return;
    }
    app.innerHTML = d.nodes.map(n => \`
      <div class="card stage-\${(n.evolution?.stage || 'spark').toLowerCase()}">
        <h2>\${n.name}</h2>
        <div class="archetype">\${n.archetype} · \${n.id}</div>
        <div class="details">
          <div><span class="label">Heading</span><br><span class="value">\${n.heading?.toFixed(1) || 0}°</span></div>
          <div><span class="label">Stage</span><br><span class="value">\${n.evolution?.stage || 'SPARK'}</span></div>
          <div><span class="label">Sessions</span><br><span class="value">\${n.evolution?.sessions || 0}</span></div>
          <div><span class="label">Peers</span><br><span class="value">\${n.peers_count || 0}</span></div>
        </div>
        \${n.oracle?.current_line ? \`<div style="margin-top:12px;color:#4fc3f7;font-style:italic;font-size:.85em">"\${n.oracle.current_line}"</div>\` : ''}
        <div class="badges">\${(n.badges||[]).map(b => \`<span class="badge">\${b}</span>\`).join('')}</div>
        <div style="margin-top:10px;font-size:.7em;color:#445566">Last seen: \${new Date(n.last_seen).toLocaleString()}</div>
      </div>
    \`).join('');
  } catch(e) { document.getElementById('app').innerHTML = '<div class="error">Failed to load constellation</div>'; }
}
load();
setInterval(load, 10000);
</script></body></html>`);
  }

  app.use('/compass', require('express').static(compassPublic));
  console.log('[compass] API routes + dashboard mounted at /api/compass + /compass');
};
