// ═══ Station Routes — Aggregated API for the Station graph ═══
// Merges data from: brainmap, triangle, mesh directory, merlin inbox, PM2
// into a single unified view for the 3D graph visualization.
//
// GET  /api/station/graph      → nodes + edges for 3D rendering
// GET  /api/station/messages   → merged message feed (inbox + triangle)
// GET  /api/station/status     → quick health summary
// POST /api/station/message    → send a message to the waiting room

const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const DATA_DIR = '/root/dashboard_v3/data';
const INBOX_FILE = path.join(DATA_DIR, 'merlin-inbox.json');
const TRIANGLE_FILE = path.join(DATA_DIR, 'triangle-state.json');
const MESH_DIR = '/var/run/mjolnir';
const DIRECTORY_FILE = path.join(MESH_DIR, 'directory.json');

function loadJSON(file, fallback) {
  try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch(e) {}
  return fallback || {};
}

module.exports = function(app) {

  // ═══ GRAPH DATA ═══
  app.get('/api/station/graph', (req, res) => {
    const nodes = [];
    const edges = [];
    const now = Date.now();

    // 1. Mesh service nodes
    try {
      const mesh = loadJSON(DIRECTORY_FILE, { services: [] });
      (mesh.services || []).forEach((s, i) => {
        nodes.push({
          id: s.name,
          group: 'service',
          label: s.name,
          hostname: s.hostname,
          port: s.port,
          protocol: s.protocol,
          txt: s.txt || {},
          position: { x: Math.cos(i * 1.2) * 3, y: 1.5, z: Math.sin(i * 1.2) * 3 },
          color: s.protocol === 'https' ? '#f5792a' : s.protocol === 'mcp+jsonrpc' ? '#d29922' : '#58a6ff'
        });
        // Connect to the VPS node
        edges.push({ from: s.name, to: 'xibudojo-vps', label: s.protocol, color: '#30363d' });
      });
    } catch(e) {}

    // 2. PM2 process nodes (from brainmap)
    try {
      const brainmap = require('./brainmap');
      // We'll use pm2 list directly
    } catch(e) {}

    // Get PM2 processes
    execFile('pm2', ['jlist'], { timeout: 5000 }, (err, stdout) => {
      let pm2Processes = [];
      try { pm2Processes = JSON.parse(stdout || '[]'); } catch(e) {}

      pm2Processes.forEach((proc, i) => {
        const isAlive = proc.pm2_env?.status === 'online';
        nodes.push({
          id: proc.name,
          group: 'process',
          label: proc.name,
          pid: proc.pid,
          status: proc.pm2_env?.status,
          uptime: proc.pm2_env?.pm_uptime,
          memory: proc.monit?.memory,
          cpu: proc.monit?.cpu,
          position: {
            x: (i % 6 - 2.5) * 2.2,
            y: -0.5 - Math.floor(i / 6) * 1.8,
            z: -2
          },
          color: isAlive ? '#3fb950' : '#f85149'
        });
        edges.push({
          from: proc.name,
          to: 'dashboard',
          label: 'pm2',
          color: isAlive ? '#1a3a2a' : '#3a1a1a'
        });
      });

      // 3. AI agent nodes (from triangle heartbeats)
      try {
        const triangle = loadJSON(TRIANGLE_FILE, { heartbeats: {} });
        const agentColors = { percy: '#d29922', drxr: '#58a6ff', merlin: '#f5792a', alethia: '#3fb950', xibu: '#c9d1d9' };
        let aiIndex = 0;
        Object.entries(triangle.heartbeats || {}).forEach(([ai, beat]) => {
          const alive = (now - (beat.epoch || 0) * 1000) <= 90000;
          nodes.push({
            id: ai,
            group: 'ai-agent',
            label: ai,
            status: alive ? 'online' : 'offline',
            lastSeen: beat.epoch ? new Date(beat.epoch * 1000).toISOString() : null,
            note: beat.note || '',
            position: { x: aiIndex * 2 - 2, y: 3, z: 1 },
            color: alive ? (agentColors[ai] || '#c9d1d9') : '#484f58'
          });
          edges.push({ from: ai, to: 'dashboard', label: 'triangle', color: alive ? '#2a3a1a' : '#1a1a1a' });
          edges.push({ from: ai, to: 'merlin-inbox', label: 'messages', color: '#2a2a3a' });
          aiIndex++;
        });
      } catch(e) {}

      // 4. VPS node (center)
      nodes.push({
        id: 'xibudojo-vps',
        group: 'infrastructure',
        label: 'xibudojo',
        hostname: 'dreamballz.com',
        ip: '72.62.121.139',
        position: { x: 0, y: 0, z: 0 },
        color: '#f5792a',
        size: 2
      });

      // 5. Merlin inbox node
      nodes.push({
        id: 'merlin-inbox',
        group: 'queue',
        label: 'Inbox',
        position: { x: 4, y: 1, z: 2 },
        color: '#d29922'
      });
      edges.push({ from: 'merlin-inbox', to: 'xibudojo-vps', label: 'queue', color: '#2a2a1a' });

      // 6. BLEEVR desktop node (if connected)
      edges.push({
        from: 'bleevr-mcp',
        to: 'dashboard',
        label: 'ws+mcp',
        color: '#1a2a3a',
        dashed: true
      });

      res.json({
        nodes,
        edges,
        counts: {
          nodes: nodes.length,
          edges: edges.length,
          online: nodes.filter(n => n.status === 'online').length,
          services: nodes.filter(n => n.group === 'service').length,
          agents: nodes.filter(n => n.group === 'ai-agent').length,
          processes: nodes.filter(n => n.group === 'process').length
        },
        builtAt: new Date().toISOString()
      });
    });
  });

  // ═══ MESSAGE FEED ═══
  app.get('/api/station/messages', (req, res) => {
    const limit = parseInt(req.query.limit) || 20;
    const messages = [];

    // Merge from merlin inbox
    try {
      const inbox = loadJSON(INBOX_FILE, []);
      inbox.slice(-limit).forEach(m => messages.push({
        id: 'inbox-' + m.id,
        from: m.from || 'user',
        text: m.text,
        time: m.time,
        source: 'inbox',
        room: m.room
      }));
    } catch(e) {}

    // Merge from triangle messages
    try {
      const triangle = loadJSON(TRIANGLE_FILE, { messages: [] });
      (triangle.messages || []).slice(-limit).forEach(m => messages.push({
        id: 'tri-' + m.id,
        from: m.from,
        to: m.to,
        text: m.text,
        time: m.time || new Date(m.id).toISOString(),
        source: 'triangle',
        type: m.type
      }));
    } catch(e) {}

    // Sort by time descending, dedupe, limit
    messages.sort((a, b) => new Date(b.time) - new Date(a.time));
    const unique = [];
    const seen = new Set();
    for (const m of messages) {
      if (!seen.has(m.id)) { seen.add(m.id); unique.push(m); }
    }

    res.json({
      messages: unique.slice(0, limit),
      total: messages.length,
      sources: { inbox: messages.filter(m => m.source === 'inbox').length, triangle: messages.filter(m => m.source === 'triangle').length }
    });
  });

  // ═══ STATUS SUMMARY ═══
  app.get('/api/station/status', (req, res) => {
    const now = Date.now();
    let agentsOnline = 0;
    let agentsTotal = 0;
    let processesOnline = 0;
    let processesTotal = 0;
    let inboxCount = 0;
    let triangleMsgs = 0;

    try {
      const triangle = loadJSON(TRIANGLE_FILE, { heartbeats: {}, messages: [] });
      Object.values(triangle.heartbeats || {}).forEach(beat => {
        agentsTotal++;
        if ((now - (beat.epoch || 0) * 1000) <= 90000) agentsOnline++;
      });
      triangleMsgs = (triangle.messages || []).length;
    } catch(e) {}

    try {
      const inbox = loadJSON(INBOX_FILE, []);
      inboxCount = inbox.length;
    } catch(e) {}

    try {
      const mesh = loadJSON(DIRECTORY_FILE, { services: [] });
      processesTotal = (mesh.services || []).length;
      processesOnline = processesTotal; // services are static for now
    } catch(e) {}

    res.json({
      status: agentsOnline > 0 ? 'active' : 'idle',
      agents: { online: agentsOnline, total: Math.max(agentsTotal, 1) },
      services: { online: processesOnline, total: Math.max(processesTotal, 1) },
      messages: { inbox: inboxCount, triangle: triangleMsgs },
      connections: {
        mesh: true,
        forge: true,
        triangle: agentsOnline > 0,
        wsBridge: false // updated when BLEEVR connects
      },
      updated: new Date().toISOString()
    });
  });

  // ═══ SEND MESSAGE TO WAITING ROOM ═══
  app.post('/api/station/message', (req, res) => {
    const { text, from, to } = req.body || {};
    if (!text) return res.status(400).json({ error: 'text required' });

    const msg = {
      id: Date.now(),
      text: text.slice(0, 2000),
      from: from || 'station',
      to: to || 'all',
      time: new Date().toISOString()
    };

    // Save to inbox
    try {
      const inbox = loadJSON(INBOX_FILE, []);
      inbox.push({ id: msg.id, text: msg.text, time: msg.time, from: msg.from, room: 'station' });
      fs.writeFileSync(INBOX_FILE, JSON.stringify(inbox.slice(-100)));
    } catch(e) {}

    // Also post to triangle
    try {
      const triangle = loadJSON(TRIANGLE_FILE, { messages: [], heartbeats: {} });
      triangle.messages = triangle.messages || [];
      triangle.messages.push({ id: msg.id, from: msg.from, to: msg.to, text: msg.text, time: msg.time, type: 'station' });
      if (triangle.messages.length > 100) triangle.messages = triangle.messages.slice(-100);
      fs.writeFileSync(TRIANGLE_FILE, JSON.stringify(triangle, null, 2));
    } catch(e) {}

    res.json({ ok: true, id: msg.id, message: msg });
  });

  console.log('[Station] API registered — /api/station/graph|messages|status|message');
};
