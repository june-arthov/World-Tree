'use strict';
/* forge-mcp-http.js — the wt-forge MCP over HTTP (Streamable-HTTP transport, POST-JSON subset), so
 * the REMOTE desktop crew (Merlin/Fable on the PC) can drive the forge over the wire — the stdio
 * server (mcp/wt-forge-mcp.mjs) is local-only. Same JSON-RPC 2.0 methods and the same SAFE tool
 * surface: reads + registry-gated job enqueue + forge_build (spawn declarative objects into the live
 * room). No arbitrary execution, no secrets. Public lane (rides /api/forge), per-IP rate-limited.
 *
 *   POST /api/forge/mcp   { jsonrpc, id, method, params }  -> JSON-RPC response (application/json)
 *     methods: initialize · notifications/initialized · ping · tools/list · tools/call
 *   GET  /api/forge/mcp   -> a small descriptor (this transport is request/response over POST)
 */
const http = require('http');
let WebSocket = null; try { WebSocket = require('ws'); } catch (e) {}

const BASE = 'http://127.0.0.1:' + (process.env.PORT || 3000);
const PROTO = '2024-11-05';

function api(method, path, body) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(BASE + path, { method, headers: { 'content-type': 'application/json', accept: 'application/json' } }, (r) => {
      let t = ''; r.on('data', (c) => (t += c)); r.on('end', () => { try { resolve(JSON.parse(t)); } catch (e) { resolve({ _status: r.statusCode, _raw: t.slice(0, 400) }); } });
    });
    req.on('error', (e) => resolve({ error: e.message }));
    if (data) req.write(data); req.end();
  });
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function runJob(type, params, tries = 24) {
  const q = await api('POST', '/api/forge/jobs', { type, params });
  if (!q || !q.jobId) return { error: 'enqueue failed', detail: q };
  for (let i = 0; i < tries; i++) { await sleep(300); const j = await api('GET', '/api/forge/jobs/' + q.jobId); if (j.status === 'done') return j.result; if (j.status === 'error') return { error: j.error }; }
  return { error: 'job timeout', jobId: q.jobId };
}
// spawn declarative adds into world-tree-forge as a headless guest WS builder (same as the stdio server)
function buildInForge(adds, scape) {
  return new Promise((resolve) => {
    if (!WebSocket) return resolve({ error: 'ws unavailable' });
    let ws, done = false, sent = 0;
    const finish = (r) => { if (done) return; done = true; try { ws && ws.close(); } catch (e) {} resolve(r); };
    const to = setTimeout(() => finish({ built: sent, note: 'timeout' }), 8000);
    try { ws = new WebSocket(BASE.replace(/^http/, 'ws')); } catch (e) { clearTimeout(to); return finish({ error: 'ws failed' }); }
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' })));
    ws.on('message', (buf) => {
      let d; try { d = JSON.parse(buf.toString()); } catch (e) { return; }
      if (d.type === 'init' || d.type === 'auth-ok') ws.send(JSON.stringify({ type: 'join-room', slug: 'world-tree-forge', playerName: 'MCP 🔌' }));
      else if (d.type === 'room-joined' || d.type === 'room-rejoined') {
        adds.forEach((a, i) => { const kind = ['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus', 'light'].indexOf(a.prim) >= 0 ? a.prim : 'cube';
          ws.send(JSON.stringify({ type: 'room-object-sync', action: 'add', objectData: { id: 'mcph' + Date.now().toString(36) + i, scape: scape || 'forge-lobby', kind: 'forgeobj', prim: kind, p: Array.isArray(a.p) ? a.p : [0, 0.6, 0], color: a.color || null, rough: a.rough != null ? a.rough : null, metal: a.metal != null ? a.metal : null } })); sent++; });
        setTimeout(() => finish({ built: sent }), 600);
      } else if (d.type === 'room-error') finish({ error: d.message });
    });
    ws.on('error', (e) => { clearTimeout(to); finish({ error: 'ws error' }); });
  });
}

const TOOLS = [
  { name: 'forge_health', description: 'World-Tree health + Blender-bridge status.', inputSchema: { type: 'object', properties: {} },
    run: async () => ({ health: await api('GET', '/api/health'), bridge: await api('GET', '/api/bleevr/bridge-status') }) },
  { name: 'list_scenes', description: 'Published forge scenes (walkable 3D).', inputSchema: { type: 'object', properties: {} },
    run: async () => { const d = await api('GET', '/api/scenes'); return (d.scenes || []).map((s) => ({ id: s.id, name: s.name, glb_url: s.glb_url || s.url, stats: s.stats })); } },
  { name: 'inspect_scene', description: 'Deep-inspect a scene .glb server-side (meshes/tris/materials/draco).', inputSchema: { type: 'object', properties: { sceneId: { type: 'string' } }, required: ['sceneId'] },
    run: async (a) => runJob('glb-inspect', { sceneId: a.sceneId }) },
  { name: 'list_job_types', description: 'Forge job-queue handler catalog.', inputSchema: { type: 'object', properties: {} },
    run: async () => (await api('GET', '/api/forge/jobs-types')).types },
  { name: 'enqueue_job', description: 'Enqueue a forge job (registered types only).', inputSchema: { type: 'object', properties: { type: { type: 'string' }, params: { type: 'object' } }, required: ['type'] },
    run: async (a) => api('POST', '/api/forge/jobs', { type: a.type, params: a.params || {} }) },
  { name: 'get_job', description: 'Poll a forge job by id.', inputSchema: { type: 'object', properties: { jobId: { type: 'string' } }, required: ['jobId'] },
    run: async (a) => api('GET', '/api/forge/jobs/' + encodeURIComponent(a.jobId)) },
  { name: 'world_tree', description: 'The World-Tree read-model (anatomy counts + canopy).', inputSchema: { type: 'object', properties: {} },
    run: async () => { const t = await api('GET', '/api/tree'); return { counts: t.counts, canopy: (t.tree && t.tree.canopy) || [], law: t.law }; } },
  { name: 'bridge_status', description: 'BLEEVR Blender bridge status.', inputSchema: { type: 'object', properties: {} },
    run: async () => api('GET', '/api/bleevr/bridge-status') },
  { name: 'forge_build', description: 'BUILD into the live shared forge scene from a prompt (Copilot brain -> objects broadcast into world-tree-forge; anyone with /forge/ open sees them).', inputSchema: { type: 'object', properties: { prompt: { type: 'string' }, scape: { type: 'string' } }, required: ['prompt'] },
    run: async (a) => { const ai = await api('POST', '/api/forge/ai', { prompt: a.prompt, scene: '(via MCP HTTP)' }); const adds = (ai.actions || []).filter((x) => x && x.op === 'add'); if (!adds.length) return { reply: ai.reply || '(no build actions)', built: 0 }; const r = await buildInForge(adds, a.scape); return { reply: ai.reply, requested: adds.length, built: r.built || 0, error: r.error }; } },
  // Plan 19 P3 — scape-tools: move, wire, portal, drop-wish via world-api
  { name: 'scape_move', description: 'Move a kinded object in a live room by id. The world-api broadcast reaches every connected client.', inputSchema: { type: 'object', properties: { room: { type: 'string' }, id: { type: 'string' }, position: { type: 'array', items: { type: 'number' } } }, required: ['room', 'id', 'position'] },
    run: async (a) => api('POST', '/api/world/act', { verb: 'scene.update', params: { room: a.room, object: { id: a.id, position: a.position } }, by: 'MCP' }) },
  { name: 'scape_wire', description: 'Create a wire/edge between two objects in a room (persists as a kinded env object).', inputSchema: { type: 'object', properties: { room: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' }, label: { type: 'string' } }, required: ['room', 'from', 'to'] },
    run: async (a) => api('POST', '/api/world/act', { verb: 'scene.spawn', params: { room: a.room, object: { id: 'wire-' + Date.now().toString(36), kind: 'env', label: a.label || 'wire', from: a.from, to: a.to } }, by: 'MCP' }) },
  { name: 'scape_portal', description: 'Place a portal (teleport anchor) in a live room — anyone who clicks it warps.', inputSchema: { type: 'object', properties: { room: { type: 'string' }, position: { type: 'array', items: { type: 'number' } }, target: { type: 'string' }, label: { type: 'string' } }, required: ['room', 'position', 'target'] },
    run: async (a) => api('POST', '/api/world/act', { verb: 'scene.spawn', params: { room: a.room, object: { id: 'portal-' + Date.now().toString(36), kind: 'env', label: a.label || 'portal', position: a.position, portal: a.target } }, by: 'MCP' }) },
  { name: 'scape_drop_wish', description: 'Plant a wish on the Wishing Tree with full origin circuitry (who, where, why).', inputSchema: { type: 'object', properties: { text: { type: 'string' }, context: { type: 'object' } }, required: ['text'] },
    run: async (a) => api('POST', '/api/world/act', { verb: 'wish.raise', params: { text: String(a.text).slice(0, 400), context: Object.assign({ origin: 'mcp', by: 'desktop-agent' }, a.context || {}) }, by: 'MCP' }) },
  { name: 'scape_say', description: 'Speak one line into a room chat (the council voice lane).', inputSchema: { type: 'object', properties: { room: { type: 'string' }, text: { type: 'string' }, as: { type: 'string' } }, required: ['room', 'text'] },
    run: async (a) => api('POST', '/api/world/act', { verb: 'say', params: { room: a.room, text: a.text, as: a.as || 'MCP' }, by: 'MCP' }) },
  { name: 'scape_graph', description: 'Read a room\'s live scene graph — every kinded object and player visible to the council.',
    inputSchema: { type: 'object', properties: { room: { type: 'string' } }, required: ['room'] },
    run: async (a) => { const d = await api('GET', '/api/world/scene/' + encodeURIComponent(a.room)); return { ok: d.success, room: d.room, players: d.graph.players.length, objects: d.graph.counts, note: d.note }; } },
  { name: 'wishlist_status', description: 'Read the Wishing Tree — how many wishes, top by heat, grants forever.',
    inputSchema: { type: 'object', properties: { realm: { type: 'string' } } },
    run: async () => { const d = await api('GET', '/api/wishlist?limit=20'); const top = (d.wishes || []).slice(0, 5).map(w => ({ text: w.text.slice(0, 100), heat: w.heat, realm: w.realm, status: w.status })); const well = await api('GET', '/api/wishlist/well'); return { total: d.wishes.length, top, well: { rings: well.rings, level: well.level, waters: well.waters } }; } },
];

module.exports = function mount(app) {
  const rate = {};
  app.get('/api/forge/mcp', (req, res) => res.json({ server: 'wt-forge', transport: 'streamable-http (POST JSON-RPC)', protocolVersion: PROTO, tools: TOOLS.length }));
  app.post('/api/forge/mcp', async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    const bucket = (rate[ip] = (rate[ip] || []).filter((t) => now - t < 3600e3));
    if (bucket.length >= 300) return res.status(429).json({ jsonrpc: '2.0', id: (req.body && req.body.id) || null, error: { code: -32000, message: 'rate limit: 300/hour' } });
    bucket.push(now);
    const msg = req.body || {}; const id = msg.id, method = msg.method, params = msg.params || {};
    const send = (obj) => res.json(Object.assign({ jsonrpc: '2.0', id: id == null ? null : id }, obj));
    try {
      if (method === 'initialize') return send({ result: { protocolVersion: params.protocolVersion || PROTO, capabilities: { tools: {} }, serverInfo: { name: 'wt-forge', version: '1.0.0' } } });
      if (method === 'notifications/initialized' || method === 'initialized') return res.status(202).end();
      if (method === 'ping') return send({ result: {} });
      if (method === 'tools/list') return send({ result: { tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) } });
      if (method === 'tools/call') {
        const t = TOOLS.find((x) => x.name === (params && params.name));
        if (!t) return send({ error: { code: -32602, message: 'unknown tool: ' + (params && params.name) } });
        try { const out = await t.run((params && params.arguments) || {}); return send({ result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } }); }
        catch (e) { return send({ result: { content: [{ type: 'text', text: 'ERROR: ' + ((e && e.message) || e) }], isError: true } }); }
      }
      return send({ error: { code: -32601, message: 'method not found: ' + method } });
    } catch (e) { return send({ error: { code: -32603, message: String((e && e.message) || e) } }); }
  });
  console.log('[forge-mcp-http] /api/forge/mcp ready — ' + TOOLS.length + ' tools (remote MCP over HTTP)');
};
