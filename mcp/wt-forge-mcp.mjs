#!/usr/bin/env node
'use strict';
/* wt-forge-mcp.mjs — a Model Context Protocol (MCP) server for the World-Tree / Xibudojo forge.
 *
 * Lets an AI "get in there": any MCP client (Claude Code, Claude Desktop, or a desktop council AI)
 * connects over stdio and calls TOOLS that read + drive our live system through the local API on
 * :3000 — see the forge scenes, deep-inspect a .glb server-side, read the tree/wishes, check the
 * Blender bridge, and enqueue jobs on the unified queue (MX1). This is the "agent drives the app via
 * tools" pattern from the Mixar ingest (rnd/MIXAR-INGEST.md), reduced to OUR safe surface: reads +
 * registry-gated job enqueue only — no arbitrary execution, no secrets, no destructive ops.
 *
 * Protocol implemented directly (no SDK): JSON-RPC 2.0, newline-delimited, over stdin/stdout.
 * Register in .mcp.json:  { "mcpServers": { "wt-forge": { "command": "node",
 *   "args": ["/root/dashboard_v3/mcp/wt-forge-mcp.mjs"] } } }
 */
import WebSocket from 'ws';
const BASE = process.env.WT_BASE || 'http://127.0.0.1:3000';
const WS_URL = BASE.replace(/^http/, 'ws');
const PROTO_DEFAULT = '2024-11-05';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The MCP builder is HEADLESS + STATELESS — it never fetches what's currently in the room, so any
// op that targets an EXISTING object by index (material/transform/delete/duplicate/select) can't be
// applied safely from here (there is no index to resolve). Only ops that create something new or act
// world-wide without needing prior state are MCP-safe.
const MCP_SAFE_OPS = new Set(['add', 'compose', 'wish']);

// compose (wall/stairs/arch) expands to plain adds — same geometry math as the client's
// copilotCompose() in public/forge/index.html, kept in sync by hand (small + stable function).
function composeToAdds(a) {
  const kind = (a.kind === 'stairs' || a.kind === 'arch') ? a.kind : 'wall';
  const n = Math.max(2, Math.min(20, +a.n || 6));
  const base = Array.isArray(a.p) ? a.p : [0, 0, 0];
  const bx = +base[0] || 0, by = (base[1] != null ? +base[1] : 0), bz = +base[2] || 0;
  const out = [];
  for (let i = 0; i < n; i++) {
    let x = bx, y = by + 0.5, z = bz;
    if (kind === 'wall') { x = bx + (i - (n - 1) / 2) * 1.05; y = by + 0.5; z = bz; }
    else if (kind === 'stairs') { x = bx + i * 1.0; y = by + 0.3 + i * 0.4; z = bz; }
    else if (kind === 'arch') { const r = 2.5, ang = Math.PI * (i / (n - 1)); x = bx + Math.cos(ang) * r; y = by + 0.5 + Math.sin(ang) * r; z = bz; }
    out.push({ op: 'add', prim: 'cube', p: [x, y, z], color: a.color || null });
  }
  return out;
}

// FC2: build INTO the live shared forge room as a headless WS builder — connect (guest), join
// world-tree-forge, broadcast each MCP-safe action as room-object-sync so live browsers see it appear
// and it persists (kinded store). scape defaults to 'forge-lobby' (a plain /forge/ with no ?scene).
function buildInForge(adds, scape) {
  return new Promise((resolve) => {
    let ws, done = false, sent = 0;
    const finish = (r) => { if (done) return; done = true; try { ws && ws.close(); } catch (e) {} resolve(r); };
    const to = setTimeout(() => finish({ built: sent, note: 'timeout' }), 8000);
    try { ws = new WebSocket(WS_URL); } catch (e) { clearTimeout(to); return finish({ error: 'ws failed: ' + e.message }); }
    ws.on('open', () => ws.send(JSON.stringify({ type: 'auth', guest: true, password: 'worldtree' })));
    ws.on('message', (buf) => {
      let d; try { d = JSON.parse(buf.toString()); } catch (e) { return; }
      if (d.type === 'init' || d.type === 'auth-ok') { ws.send(JSON.stringify({ type: 'join-room', slug: 'world-tree-forge', playerName: 'Copilot 🧞' })); }
      else if (d.type === 'room-joined' || d.type === 'room-rejoined') {
        adds.forEach((a, i) => {
          const kind = ['cube', 'sphere', 'cylinder', 'cone', 'plane', 'torus', 'light'].indexOf(a.prim) >= 0 ? a.prim : 'cube';
          const od = { id: 'mcp' + Date.now().toString(36) + i, scape: scape || 'forge-lobby', kind: 'forgeobj', prim: kind,
            p: Array.isArray(a.p) ? a.p : [0, 0.6, 0], color: a.color || null, rough: a.rough != null ? a.rough : null, metal: a.metal != null ? a.metal : null };
          ws.send(JSON.stringify({ type: 'room-object-sync', action: 'add', objectData: od })); sent++;
        });
        setTimeout(() => finish({ built: sent }), 600);   // let the sends flush + persist
      } else if (d.type === 'room-error') { finish({ error: d.message }); }
    });
    ws.on('error', (e) => { clearTimeout(to); finish({ error: 'ws error: ' + e.message }); });
  });
}

// simple in-process rate limiter for forge_action (bypasses /api/forge/ai's own 40/hour cap since it
// never calls the LLM) — 30/hour, per the roadmap's "Guarded: bounded ops, rate-limited".
const actionHits = [];
function overActionLimit() {
  const now = Date.now();
  while (actionHits.length && now - actionHits[0] > 3600e3) actionHits.shift();
  actionHits.push(now);
  return actionHits.length > 30;
}

async function jget(path) {
  const r = await fetch(BASE + path, { headers: { accept: 'application/json' } });
  const t = await r.text();
  try { return JSON.parse(t); } catch (e) { return { _status: r.status, _raw: t.slice(0, 400) }; }
}
async function jpost(path, body, headers) {
  const r = await fetch(BASE + path, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, headers || {}), body: JSON.stringify(body) });
  const t = await r.text();
  try { return JSON.parse(t); } catch (e) { return { _status: r.status, _raw: t.slice(0, 400) }; }
}
// enqueue a forge job (MX1) and poll to completion
async function runJob(type, params, tries = 24) {
  const q = await jpost('/api/forge/jobs', { type, params });
  if (!q || !q.jobId) return { error: 'enqueue failed', detail: q };
  for (let i = 0; i < tries; i++) {
    await sleep(300);
    const j = await jget('/api/forge/jobs/' + q.jobId);
    if (j.status === 'done') return j.result;
    if (j.status === 'error') return { error: j.error };
  }
  return { error: 'job timeout', jobId: q.jobId };
}

const TOOLS = [
  { name: 'forge_health',
    description: 'World-Tree health + Blender-bridge status in one call (is the site up, is the desktop Blender / Docker convert reachable).',
    inputSchema: { type: 'object', properties: {} },
    run: async () => ({ health: await jget('/api/health'), bridge: await jget('/api/bleevr/bridge-status') }) },

  { name: 'list_scenes',
    description: 'List the published forge scenes (id, name, author, stats, glb_url). These are the walkable 3D scenes.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => { const d = await jget('/api/scenes'); return (d.scenes || []).map((s) => ({ id: s.id, name: s.name, author: s.author, glb_url: s.glb_url || s.url, manifest: s.manifest, stats: s.stats })); } },

  { name: 'inspect_scene',
    description: 'Deep-inspect a published scene\'s .glb server-side (no GPU): valid, version, meshes, materials, nodes, triangles, draco, glTF extensions. Runs the glb-inspect job on the MX1 queue.',
    inputSchema: { type: 'object', properties: { sceneId: { type: 'string', description: 'a published forge scene id (see list_scenes)' } }, required: ['sceneId'] },
    run: async (a) => runJob('glb-inspect', { sceneId: a.sceneId }) },

  { name: 'list_job_types',
    description: 'List the forge job-queue handler types (name, description, param schema, availability).',
    inputSchema: { type: 'object', properties: {} },
    run: async () => (await jget('/api/forge/jobs-types')).types },

  { name: 'enqueue_job',
    description: 'Enqueue a forge job on the unified queue (only registered types are accepted). Returns the jobId; poll with get_job, or use a purpose tool (e.g. inspect_scene) which polls for you.',
    inputSchema: { type: 'object', properties: { type: { type: 'string' }, params: { type: 'object' } }, required: ['type'] },
    run: async (a) => jpost('/api/forge/jobs', { type: a.type, params: a.params || {} }) },

  { name: 'get_job',
    description: 'Get a forge job\'s status/progress/result/error by id.',
    inputSchema: { type: 'object', properties: { jobId: { type: 'string' } }, required: ['jobId'] },
    run: async (a) => jget('/api/forge/jobs/' + encodeURIComponent(a.jobId)) },

  { name: 'world_tree',
    description: 'The World-Tree projection: the whole system located on the tree anatomy (roots/trunk/canopy/leaves/seeds/fruits/rings/tributaries) with counts. A read-model map of the project.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => { const t = await jget('/api/tree'); return { builtAt: t.builtAt, counts: t.counts, canopy: (t.tree && t.tree.canopy) || [], law: t.law }; } },

  { name: 'list_wishes',
    description: 'Recent wishes on the wishing tree (the project\'s living backlog / desires). Read-only.',
    inputSchema: { type: 'object', properties: { limit: { type: 'number', description: 'max wishes (default 20)' } } },
    run: async (a) => { const d = await jget('/api/wishlist'); const arr = Array.isArray(d) ? d : (d.wishes || d.items || []); return arr.slice(-(a.limit || 20)).map((w) => ({ id: w.id, text: w.text, status: w.status, by: (w.context && w.context.by) || w.agent, votes: w.votes })); } },

  { name: 'bridge_status',
    description: 'The BLEEVR Blender-bridge status: Docker Blender (server convert), the MCP relay :3181, and whether a desktop Blender is connected.',
    inputSchema: { type: 'object', properties: {} },
    run: async () => jget('/api/bleevr/bridge-status') },

  { name: 'forge_build',
    description: 'BUILD into the live shared forge scene from a natural-language prompt. Runs the Forge Copilot brain to turn the prompt into 3D objects (add + compose: wall/stairs/arch), then broadcasts them into the world-tree-forge room so anyone with /forge/ open sees them appear (and they persist). A wish op the brain proposes is posted to the wishlist. Ops that need to target an EXISTING object (material/transform/delete/duplicate/select) are reported but not applied — this tool is headless and has no view of current scene state; use forge_action once you know exactly what to touch, or ask a human at the keyboard. Returns the Copilot reply + counts.',
    inputSchema: { type: 'object', properties: { prompt: { type: 'string', description: 'what to build, e.g. "a ring of 8 glowing pillars" or "a stone wall"' }, scape: { type: 'string', description: 'optional scape id (default forge-lobby = a plain /forge/)' } }, required: ['prompt'] },
    run: async (a) => {
      const ai = await jpost('/api/forge/ai', { prompt: a.prompt, scene: '(building via MCP)' });
      const actions = ai.actions || [];
      const adds = actions.filter((x) => x && x.op === 'add');
      const composes = actions.filter((x) => x && x.op === 'compose');
      const wishes = actions.filter((x) => x && x.op === 'wish');
      const skipped = actions.filter((x) => x && !MCP_SAFE_OPS.has(x.op)).map((x) => x.op);
      const toBuild = adds.concat(...composes.map(composeToAdds));
      for (const w of wishes) await jpost('/api/wishlist', { agent: 'copilot-mcp', source: 'forge', text: String(w.text || '').slice(0, 300), context: { origin: 'forge', by: 'mcp', ui: 'mcp', scape: 'forge', kind: 'self-upgrade' } });
      if (!toBuild.length) return { reply: ai.reply || '(no build actions)', built: 0, wished: wishes.length, skipped, note: skipped.length ? 'some actions need an existing-object index; not applicable headlessly' : 'the prompt produced no build actions' };
      const r = await buildInForge(toBuild, a.scape);
      return { reply: ai.reply, requested: toBuild.length, built: r.built || 0, wished: wishes.length, skipped, error: r.error, note: r.note };
    } },

  { name: 'forge_action',
    description: 'Apply ONE literal forge action (the same {op,...} shape the Forge Copilot schema emits — see rnd/FORGE-COPILOT-HARNESS.md) directly, no LLM in the loop. Only add/compose/wish are supported here (this tool is headless and has no view of current scene state, so anything that targets an existing object by index cannot be resolved). Guarded: 30/hour.',
    inputSchema: { type: 'object', properties: { op: { type: 'string', description: 'add | compose | wish' }, action: { type: 'object', description: 'the rest of the action object, e.g. {"prim":"cube","p":[0,0.6,0],"color":"#ff0000"} for add' }, scape: { type: 'string' } }, required: ['op'] },
    run: async (a) => {
      if (overActionLimit()) return { error: 'rate limit: 30 forge_action calls/hour' };
      if (!MCP_SAFE_OPS.has(a.op)) return { error: 'op "' + a.op + '" needs an existing-object index this headless tool cannot resolve — supported: add, compose, wish' };
      const action = Object.assign({ op: a.op }, a.action || {});
      if (a.op === 'wish') {
        const r = await jpost('/api/wishlist', { agent: 'copilot-mcp', source: 'forge', text: String(action.text || '').slice(0, 300), context: { origin: 'forge', by: 'mcp', ui: 'mcp', scape: 'forge', kind: 'self-upgrade' } });
        return { wished: !!(r && r.success), text: action.text };
      }
      const toBuild = a.op === 'compose' ? composeToAdds(action) : [action];
      const r = await buildInForge(toBuild, a.scape);
      return { requested: toBuild.length, built: r.built || 0, error: r.error, note: r.note };
    } },
];

// ── JSON-RPC 2.0 over stdio (newline-delimited) ──────────────────────────────
function send(msg) { process.stdout.write(JSON.stringify(msg) + '\n'); }
function log(...a) { process.stderr.write('[wt-forge-mcp] ' + a.join(' ') + '\n'); }

let pending = 0, stdinEnded = false;
function maybeExit() { if (stdinEnded && pending === 0) setTimeout(() => process.exit(0), 50); }

async function handle(line) {
  let msg; try { msg = JSON.parse(line); } catch (e) { return; }
  const { id, method, params } = msg;
  if (method === 'initialize') {
    send({ jsonrpc: '2.0', id, result: { protocolVersion: (params && params.protocolVersion) || PROTO_DEFAULT, capabilities: { tools: {} }, serverInfo: { name: 'wt-forge', version: '1.0.0' } } });
    return;
  }
  if (method === 'notifications/initialized' || method === 'initialized') return;   // notification, no reply
  if (method === 'ping') { send({ jsonrpc: '2.0', id, result: {} }); return; }
  if (method === 'tools/list') {
    send({ jsonrpc: '2.0', id, result: { tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })) } });
    return;
  }
  if (method === 'tools/call') {
    const t = TOOLS.find((x) => x.name === (params && params.name));
    if (!t) { send({ jsonrpc: '2.0', id, error: { code: -32602, message: 'unknown tool: ' + (params && params.name) } }); return; }
    pending++;
    try {
      const out = await t.run((params && params.arguments) || {});
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(out, null, 2) }] } });
    } catch (e) {
      send({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: 'ERROR: ' + ((e && e.message) || e) }], isError: true } });
    } finally { pending--; maybeExit(); }
    return;
  }
  if (id !== undefined && id !== null) send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'method not found: ' + method } });
}

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (chunk) => {
  buf += chunk;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i).trim(); buf = buf.slice(i + 1); if (line) handle(line); }
});
process.stdin.on('end', () => { stdinEnded = true; maybeExit(); });
log('ready on stdio · BASE=' + BASE + ' · ' + TOOLS.length + ' tools');
