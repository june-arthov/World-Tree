/**
 * percy-relay.js — Percy Vision WebSocket Relay for dreamballz.com
 * 
 * Bridges Percy Vision clients (WSL, ESP32) to the Forge ecosystem.
 * 
 * Features:
 *   - WebSocket server for Percy clients
 *   - MCP command forwarding (ESP32 tools)
 *   - Perception event storage in Forge
 *   - Broadcast to dashboard / station / mesh
 *   - Integration with existing Forge relay
 * 
 * Deploy:
 *   ssh 'cat > /root/dashboard_v3/server/services/percy-relay.js' < percy-relay.js
 *   # Then register in server/index.js:
 *   #   require("./services/percy-relay")(wss);
 *   pm2 restart dashboard
 */

const WebSocket = require('ws');
const fs = require('fs');
const path = require('path');

// ═══════════════════════════════════════════════════════════
//  State
// ═══════════════════════════════════════════════════════════

const PERCY_DATA_DIR = '/var/www/percy';
const EVENTS_LOG = path.join(PERCY_DATA_DIR, 'events.jsonl');

// Connected Percy clients: { ws, type, name, ip }
const clients = new Map();
let clientIdCounter = 0;

// Latest perception data
let latestPerception = null;
let latestFrameBase64 = null;
let frameTimestamp = null;

// ═══════════════════════════════════════════════════════════
//  Storage
// ═══════════════════════════════════════════════════════════

function ensureDataDir() {
  if (!fs.existsSync(PERCY_DATA_DIR)) {
    fs.mkdirSync(PERCY_DATA_DIR, { recursive: true });
  }
}

function logEvent(event) {
  ensureDataDir();
  const line = JSON.stringify({
    timestamp: new Date().toISOString(),
    ...event,
  }) + '\n';
  fs.appendFileSync(EVENTS_LOG, line);
}

// ═══════════════════════════════════════════════════════════
//  MCP Tool Registry (device-side tools the ESP32 exposes)
// ═══════════════════════════════════════════════════════════

const MCP_TOOLS = [
  {
    name: 'percy.get_perception',
    description: 'Get the latest webcam perception data (brightness, motion, audio, color)',
    properties: {},
  },
  {
    name: 'percy.capture_frame',
    description: 'Capture and return the latest webcam frame as base64 JPEG',
    properties: {},
  },
  {
    name: 'polywog.get_state',
    description: 'Get the current Polywog creature state (stage, needs, personality, level)',
    properties: {},
  },
  {
    name: 'polywog.feed',
    description: 'Feed the Polywog (+20 hunger, +5 mood, +10 XP)',
    properties: {},
  },
  {
    name: 'polywog.play',
    description: 'Play with the Polywog (+15 mood, -5 energy, +15 XP)',
    properties: {},
  },
  {
    name: 'polywog.pet',
    description: 'Pet the Polywog (+10 bond, +5 mood, +5 XP)',
    properties: {},
  },
  {
    name: 'polywog.teach',
    description: 'Teach the Polywog a word (+15 wisdom, +20 XP)',
    properties: { word: { type: 'string', description: 'Word to teach' } },
  },
  {
    name: 'polywog.evolve',
    description: 'Check evolution status and trigger stage change if ready',
    properties: {},
  },
  {
    name: 'compass.get_heading',
    description: 'Get current compass heading, pitch, roll from IMU',
    properties: {},
  },
  {
    name: 'compass.get_device_status',
    description: 'Get device status: WiFi, battery, uptime, storage',
    properties: {},
  },
];

// ═══════════════════════════════════════════════════════════
//  WebSocket message handlers
// ═══════════════════════════════════════════════════════════

function handleMessage(ws, clientId, raw) {
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch (e) {
    return;
  }

  const type = msg.type;

  // ── MCP: initialize ──
  if (type === 'mcp.initialize') {
    ws.send(JSON.stringify({
      type: 'mcp.initialized',
      server: { name: 'percy-relay', version: '1.0.0' },
      capabilities: { tools: true, perception: true },
    }));
    console.log(`[Percy] MCP initialized for client ${clientId}`);
  }

  // ── MCP: tools/list ──
  else if (type === 'mcp.tools.list') {
    ws.send(JSON.stringify({
      type: 'mcp.tools.list.response',
      tools: MCP_TOOLS,
    }));
  }

  // ── MCP: tools/call ──
  else if (type === 'mcp.tools.call') {
    const toolName = msg.name;
    const args = msg.args || {};

    // Route to the appropriate handler
    switch (toolName) {
      case 'percy.get_perception':
        ws.send(JSON.stringify({
          type: 'mcp.tools.call.response',
          id: msg.id,
          result: latestPerception || { status: 'no_data', message: 'No perception data yet' },
        }));
        break;

      case 'percy.capture_frame':
        ws.send(JSON.stringify({
          type: 'mcp.tools.call.response',
          id: msg.id,
          result: {
            has_frame: !!latestFrameBase64,
            timestamp: frameTimestamp,
            size_bytes: latestFrameBase64 ? latestFrameBase64.length : 0,
            // Don't send the full base64 in the response — use the HTTP endpoint
            url: 'https://xibudojo.com/api/percy/latest.jpg',
          },
        }));
        break;

      case 'polywog.get_state':
      case 'polywog.feed':
      case 'polywog.play':
      case 'polywog.pet':
      case 'polywog.teach':
      case 'polywog.evolve':
      case 'compass.get_heading':
      case 'compass.get_device_status':
        // Forward to ESP32 client
        forwardToESP32(toolName, args).then(result => {
          ws.send(JSON.stringify({
            type: 'mcp.tools.call.response',
            id: msg.id,
            result,
          }));
        }).catch(err => {
          ws.send(JSON.stringify({
            type: 'mcp.tools.call.response',
            id: msg.id,
            error: { code: -1, message: err.message || 'Device offline' },
          }));
        });
        break;

      default:
        ws.send(JSON.stringify({
          type: 'mcp.tools.call.response',
          id: msg.id,
          error: { code: -32601, message: `Unknown tool: ${toolName}` },
        }));
    }
  }

  // ── Perception event from WSL ──
  else if (type === 'perception') {
    latestPerception = msg.data;
    frameTimestamp = new Date().toISOString();

    if (msg.frame_base64) {
      latestFrameBase64 = msg.frame_base64;
    }

    logEvent({ type: 'perception', source: msg.source || 'percy-vision', data: msg.data });

    // Broadcast to all dashboard clients
    broadcast({
      type: 'perception.update',
      data: msg.data,
      timestamp: frameTimestamp,
    }, 'dashboard');

    console.log(`[Percy] Perception update: brightness=${msg.data?.vision?.brightness}%`);
  }

  // ── ESP32 telemetry ──
  else if (type === 'esp32.telemetry') {
    logEvent({ type: 'esp32_telemetry', source: msg.source, data: msg.data });
    broadcast({
      type: 'esp32.telemetry',
      source: msg.source,
      data: msg.data,
    }, 'dashboard');
  }

  // ── Hello / register ──
  else if (type === 'hello') {
    const info = clients.get(clientId) || {};
    info.type = msg.client_type || 'unknown';
    info.name = msg.name || `client-${clientId}`;
    info.ip = msg.ip || 'unknown';
    clients.set(clientId, info);
    console.log(`[Percy] Client registered: ${info.name} (${info.type})`);

    ws.send(JSON.stringify({
      type: 'welcome',
      client_id: clientId,
      server: 'percy-relay',
      tools_count: MCP_TOOLS.length,
    }));
  }
}

// ═══════════════════════════════════════════════════════════
//  ESP32 forwarding (via serial bridge or direct WiFi)
// ═══════════════════════════════════════════════════════════

async function forwardToESP32(toolName, args) {
  // Find the ESP32 client
  let esp32ws = null;
  for (const [id, info] of clients) {
    if (info.type === 'esp32' || info.name?.startsWith('polywog') || info.name?.startsWith('northstar')) {
      // Get the actual WebSocket from the wss server
      // For now, return a placeholder — in production this forwards via serial bridge
      return {
        status: 'forwarded',
        tool: toolName,
        note: 'ESP32 offline or serial bridge not connected',
      };
    }
  }
  throw new Error('No ESP32 device connected');
}

// ═══════════════════════════════════════════════════════════
//  Broadcast helpers
// ═══════════════════════════════════════════════════════════

function broadcast(msg, filter) {
  const payload = JSON.stringify(msg);
  for (const [id, ws] of allConnections) {
    try {
      if (!filter || filter === 'all') {
        ws.send(payload);
      }
    } catch (e) { /* ignore */ }
  }
}

const allConnections = new Map(); // ws → clientId

// ═══════════════════════════════════════════════════════════
//  Express routes
// ═══════════════════════════════════════════════════════════

function registerRoutes(app) {
  // GET /api/percy/health
  app.get('/api/percy/health', (req, res) => {
    res.json({
      status: 'ok',
      clients: clients.size,
      latest_perception: latestPerception ? latestPerception.timestamp : null,
      tools: MCP_TOOLS.length,
    });
  });

  // GET /api/percy/latest.jpg — serve the latest frame
  app.get('/api/percy/latest.jpg', (req, res) => {
    if (latestFrameBase64) {
      const buf = Buffer.from(latestFrameBase64, 'base64');
      res.set('Content-Type', 'image/jpeg');
      res.set('Cache-Control', 'no-cache');
      res.send(buf);
    } else {
      res.status(503).json({ error: 'No frame available' });
    }
  });

  // GET /api/percy/perception — latest perception data
  app.get('/api/percy/perception', (req, res) => {
    res.json(latestPerception || { status: 'no_data' });
  });

  // GET /api/percy/tools — list available MCP tools
  app.get('/api/percy/tools', (req, res) => {
    res.json({ tools: MCP_TOOLS });
  });

  // GET /api/percy/clients — list connected clients
  app.get('/api/percy/clients', (req, res) => {
    const list = [];
    for (const [id, info] of clients) {
      list.push({ id, ...info });
    }
    res.json({ clients: list });
  });

  console.log('[Percy] HTTP routes registered:');
  console.log('  GET /api/percy/health');
  console.log('  GET /api/percy/latest.jpg');
  console.log('  GET /api/percy/perception');
  console.log('  GET /api/percy/tools');
  console.log('  GET /api/percy/clients');
}

// ═══════════════════════════════════════════════════════════
//  Module export — called from server/index.js
// ═══════════════════════════════════════════════════════════

module.exports = function(wss, app) {
  ensureDataDir();
  console.log('[Percy] Percy Relay v1.0.0 starting...');

  // WebSocket upgrade handler
  wss.on('connection', (ws, req) => {
    const clientId = ++clientIdCounter;
    const url = req.url || '/';

    // Percy-specific WebSocket path
    if (url.includes('/api/percy/ws') || url.includes('/percy')) {
      allConnections.set(ws, clientId);
      clients.set(clientId, { type: 'unknown', name: `percy-${clientId}`, ip: req.socket?.remoteAddress });

      console.log(`[Percy] Client connected: #${clientId} from ${req.socket?.remoteAddress}`);

      ws.on('message', (data) => handleMessage(ws, clientId, data));

      ws.on('close', () => {
        console.log(`[Percy] Client disconnected: #${clientId}`);
        allConnections.delete(ws);
        clients.delete(clientId);
      });

      ws.on('error', (err) => {
        console.log(`[Percy] Client error #${clientId}: ${err.message}`);
      });

      // Send welcome
      ws.send(JSON.stringify({
        type: 'hello',
        server: 'percy-relay',
        version: '1.0.0',
        tools: MCP_TOOLS.length,
      }));
    }
    // Let other relays handle their own paths
  });

  // Register HTTP routes
  if (app) {
    registerRoutes(app);
  }

  console.log('[Percy] Relay ready — waiting for Percy Vision + ESP32 clients');
};
