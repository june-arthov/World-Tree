// ═══ CRYSTAL DIODE BACKEND — Scene State API + WS Sync + Signal Router ═══
// GET/POST /api/diode/state — full matrix state
// GET /api/diode/export — JSON snapshot
// POST /api/diode/signal — fire signal from server
// WS: real-time matrix sync between browsers + server
// MERLIN observer nodes: auto-placed in matrix

const fs = require('fs');
const path = require('path');

const STATE_FILE = '/root/dashboard_v3/game-workspace/diode-matrix.json';
const GRID = 8;
const CELL = 1.5;
const INSTANCES = GRID * GRID * GRID;

// ═══ MATRIX STATE ═══
let matrixState = {
  grid: GRID, cell: CELL, instances: INSTANCES,
  diodes: [],
  signals: [],
  merlinNodes: [],
  lastUpdate: null,
  version: 1,
};

function initMatrix() {
  // Generate diode grid
  const center = (GRID - 1) * CELL / 2;
  const diodes = [];
  for (let ix = 0; ix < GRID; ix++) {
    for (let iy = 0; iy < GRID; iy++) {
      for (let iz = 0; iz < GRID; iz++) {
        const hue = (ix / GRID * 0.7 + iy / GRID * 0.2 + iz / GRID * 0.1) % 1;
        const inputs = [];
        if (ix > 0) inputs.push([ix-1, iy, iz]);
        if (ix < GRID-1) inputs.push([ix+1, iy, iz]);
        if (iy > 0) inputs.push([ix, iy-1, iz]);
        if (iy < GRID-1) inputs.push([ix, iy+1, iz]);
        if (iz > 0) inputs.push([ix, iy, iz-1]);
        if (iz < GRID-1) inputs.push([ix, iy, iz+1]);
        diodes.push({ ix, iy, iz, x:ix*CELL-center, y:iy*CELL-center, z:iz*CELL-center, hue, emission:0.15, phase:Math.random()*Math.PI*2, inputs, cavityLinks:[], active:false });
      }
    }
  }
  // Create cavity links
  diodes.forEach(d => {
    for (let i = 0; i < 2 + Math.floor(Math.random()*3); i++) {
      const t = diodes[Math.floor(Math.random() * diodes.length)];
      if (t !== d && d.cavityLinks.indexOf(t) < 0) d.cavityLinks.push(t);
    }
  });
  matrixState.diodes = diodes;
  matrixState.version = 1;
  _save();
}

function _save() { try { fs.writeFileSync(STATE_FILE, JSON.stringify(matrixState)); } catch(e) {} }
function _load() { try { if (fs.existsSync(STATE_FILE)) matrixState = JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); else initMatrix(); } catch(e) { initMatrix(); } }
_load();
if (matrixState.diodes.length === 0) initMatrix();

module.exports = { initMatrix, _load, _save };  // For require path

// ═══ SCENE STATE API ═══
function register(app, { wss, broadcastToRoom }) {

  // GET full matrix state
  app.get('/api/diode/state', (req, res) => {
    const summary = {
      grid: matrixState.grid,
      cell: matrixState.cell,
      instances: matrixState.instances,
      diodeCount: matrixState.diodes.length,
      activeCount: matrixState.diodes.filter(d => d.active).length,
      signalCount: matrixState.signals.length,
      merlinNodeCount: matrixState.merlinNodes.length,
      version: matrixState.version,
      lastUpdate: matrixState.lastUpdate,
    };
    if (req.query.full === '1') {
      res.json({ ...summary, diodes: matrixState.diodes, signals: matrixState.signals });
    } else {
      // Return only changed diodes since version
      const sinceVersion = parseInt(req.query.since) || 0;
      const sinceTime = parseInt(req.query.after) || 0;
      const changed = matrixState.diodes.filter(d => (d._version || 0) > sinceVersion || (d._updated || 0) > sinceTime);
      res.json({ ...summary, changed, count: changed.length, signals: matrixState.signals.filter(s => s.time > sinceTime) });
    }
  });

  // POST update diode(s)
  app.post('/api/diode/state', (req, res) => {
    const { diodes: updates, signal } = req.body;
    let updated = 0;
    if (updates && Array.isArray(updates)) {
      updates.forEach(u => {
        const idx = u.iz * GRID * GRID + u.iy * GRID + u.ix;
        if (idx >= 0 && idx < matrixState.diodes.length) {
          const d = matrixState.diodes[idx];
          if (u.emission !== undefined) d.emission = u.emission;
          if (u.active !== undefined) d.active = u.active;
          if (u.hue !== undefined) d.hue = u.hue;
          d._version = matrixState.version + 1;
          d._updated = Date.now();
          updated++;
        }
      });
    }
    if (signal) {
      matrixState.signals.push({ ...signal, time: Date.now() });
      if (matrixState.signals.length > 50) matrixState.signals.shift();
    }
    matrixState.version++;
    matrixState.lastUpdate = Date.now();
    _save();
    // Broadcast to all WS clients
    broadcastToRoom('diode-matrix', { type:'diode-update', diodes:updates, signal, version:matrixState.version });
    res.json({ success: true, updated, version: matrixState.version });
  });

  // POST fire signal from server
  app.post('/api/diode/signal', (req, res) => {
    const { ix, iy, iz, color, radius } = req.body;
    const idx = (iz || 0) * GRID * GRID + (iy || 0) * GRID + (ix || 0);
    if (idx < 0 || idx >= matrixState.diodes.length) return res.status(400).json({ error: 'Invalid diode index' });
    const diode = matrixState.diodes[idx];
    diode.emission = 2.0;
    diode.active = true;
    diode._updated = Date.now();
    diode._version = matrixState.version + 1;
    const signal = { ix:diode.ix, iy:diode.iy, iz:diode.iz, x:diode.x, y:diode.y, z:diode.z, color:color||[0.8,0.2,1.0], radius:radius||8, time:Date.now(), source:'server' };
    matrixState.signals.push(signal);
    if (matrixState.signals.length > 50) matrixState.signals.shift();
    matrixState.version++;
    matrixState.lastUpdate = Date.now();
    _save();
    broadcastToRoom('diode-matrix', { type:'signal-fired', signal, version:matrixState.version });
    res.json({ success: true, signal, version: matrixState.version });
  });

  // GET export JSON
  app.get('/api/diode/export', (req, res) => {
    const snapshot = { grid:matrixState.grid, cell:matrixState.cell, diodes:matrixState.diodes.map(d => ({ ix:d.ix,iy:d.iy,iz:d.iz,x:d.x,y:d.y,z:d.z,hue:d.hue,emission:d.emission,active:d.active,phase:d.phase })), signals:matrixState.signals, version:matrixState.version, exportedAt:new Date().toISOString() };
    res.setHeader('Content-Disposition', 'attachment; filename="diode-matrix.json"');
    res.json(snapshot);
  });

  // POST import JSON
  app.post('/api/diode/import', (req, res) => {
    const data = req.body;
    if (!data || !data.diodes || !data.grid) return res.status(400).json({ error: 'Invalid matrix data' });
    matrixState.grid = data.grid; matrixState.cell = data.cell || 1.5;
    matrixState.diodes = data.diodes; matrixState.signals = data.signals || [];
    matrixState.version = (data.version || 0) + 1000;
    matrixState.lastUpdate = Date.now();
    _save();
    broadcastToRoom('diode-matrix', { type:'matrix-imported', version:matrixState.version, diodes:matrixState.diodes.length });
    res.json({ success: true, diodes: matrixState.diodes.length, version: matrixState.version });
  });

  // GET MERLIN observer nodes
  app.get('/api/diode/merlin', (req, res) => {
    // Place MERLIN at strategic positions: center top, corners, void points
    const merlinPositions = [
      { name:'Center', ix:4, iy:4, iz:4, hue:0.7, emission:1.0, role:'Core Observer' },
      { name:'North', ix:4, iy:7, iz:4, hue:0.6, emission:0.8, role:'Peripheral Scanner' },
      { name:'South', ix:4, iy:1, iz:4, hue:0.8, emission:0.8, role:'Peripheral Scanner' },
      { name:'Gate', ix:4, iy:4, iz:0, hue:0.5, emission:0.9, role:'Entry Point' },
    ];
    res.json({ merlinNodes: merlinPositions, totalDiodes: matrixState.diodes.length, activeSignals: matrixState.signals.length });
  });

  // POST place MERLIN node
  app.post('/api/diode/merlin', (req, res) => {
    const { name, ix, iy, iz, role } = req.body;
    const node = { name:name||'MERLIN', ix:ix||4, iy:iy||4, iz:iz||4, x:(ix||4)*matrixState.cell-(matrixState.grid-1)*matrixState.cell/2, y:(iy||4)*matrixState.cell-(matrixState.grid-1)*matrixState.cell/2, z:(iz||4)*matrixState.cell-(matrixState.grid-1)*matrixState.cell/2, role:role||'Observer', placed:Date.now() };
    matrixState.merlinNodes.push(node);
    if (matrixState.merlinNodes.length > 10) matrixState.merlinNodes.shift();
    _save();
    // Activate that diode
    const idx = (iz||4) * GRID * GRID + (iy||4) * GRID + (ix||4);
    if (idx < matrixState.diodes.length) {
      matrixState.diodes[idx].emission = 1.5;
      matrixState.diodes[idx].active = true;
      matrixState.diodes[idx]._updated = Date.now();
    }
    broadcastToRoom('diode-matrix', { type:'merlin-placed', node, version:matrixState.version });
    res.json({ success: true, node });
  });

  // GET diode health/stats
  app.get('/api/diode/health', (req, res) => {
    const active = matrixState.diodes.filter(d => d.active).length;
    const avgEmission = matrixState.diodes.reduce((s,d) => s + d.emission, 0) / matrixState.diodes.length;
    const maxEmissionDiode = matrixState.diodes.reduce((max,d) => d.emission > max.emission ? d : max, matrixState.diodes[0]);
    res.json({
      total: matrixState.diodes.length,
      active,
      activePercent: Math.round(active / matrixState.diodes.length * 100),
      avgEmission: Math.round(avgEmission * 100) / 100,
      maxEmission: { ix:maxEmissionDiode.ix, iy:maxEmissionDiode.iy, iz:maxEmissionDiode.iz, value:Math.round(maxEmissionDiode.emission*100)/100 },
      signals: matrixState.signals.length,
      merlinNodes: matrixState.merlinNodes.length,
      version: matrixState.version,
    });
  });

  console.log('[Diode] Backend API active: /api/diode/state /signal /export /import /merlin /health');
}

module.exports = { register, initMatrix, matrixState, _save };
