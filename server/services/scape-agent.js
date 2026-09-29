/* scape-agent.js — Plan 19 P4: Harness-gated autonomous agents that read the scene graph
 * and act in-world. Any sovereign with a valid harness entry can spawn an agent into a room.
 * The agent reads the scene graph, calls /api/brain with context, and returns actions.
 *
 *   POST /api/dreamfield/harness/:wt1/spawn-agent
 *     Body: { room, persona, prompt }
 *     Owner auth: signed harness scope
 *   -> { agentId, reply, actions: [...] }
 *
 *   POST /api/dreamfield/harness/:wt1/agent-act
 *     Body: { agentId, verb, params }
 *     Owner auth: signed harness scope
 *   -> { ok: true }
 *
 *   GET /api/dreamfield/agent/:agentId
 *   -> { agentId, room, persona, createdAt, actions: [...] }
 *
 * THE LAW:
 * - Agent must belong to the sovereign (harness owner check)
 * - Agent actions flow through /api/world/act (same lane as everything else)
 * - Agent reads the room scene graph before acting (never hallucinates positions)
 * - Max 2 agents per sovereign, 60s lifespan, 10 actions per agent
 */
'use strict';
const identikey = require('./identikey');
const http = require('http');
const fs = require('fs');
const path = require('path');

const BASE = 'http://127.0.0.1:' + (process.env.PORT || 3000);
const MAX_AGENTS = 2;
const MAX_ACTIONS = 10;
const AGENT_TTL = 60 * 1000;

function api(method, path, body) {
  return new Promise((resolve) => {
    const data = body ? JSON.stringify(body) : null;
    const req = http.request(BASE + path, { method, headers: { 'content-type': 'application/json', accept: 'application/json' } }, (r) => {
      let t = ''; r.on('data', (c) => (t += c)); r.on('end', () => { try { resolve(JSON.parse(t)); } catch (e) { resolve({ _raw: t.slice(0, 400) }); } });
    });
    req.on('error', (e) => resolve({ error: e.message }));
    if (data) req.write(data); req.end();
  });
}

async function callBrain(persona, prompt, sceneContext) {
  const text = sceneContext ? `${sceneContext}\n\n${prompt}` : prompt;
  const res = await api('POST', '/api/brain', { persona, text, maxTokens: 300 });
  return (res && (res.reply || res.text || res.answer)) || '(brain is silent)';
}

module.exports = function mount(app, DATA_DIR) {
  const AGENTS_FILE = path.join(DATA_DIR, 'scape-agents.json');
  const HARNESS_FILE = path.join(DATA_DIR, 'dreamfield-harness.json');
  function loadHarness() { try { return JSON.parse(fs.readFileSync(HARNESS_FILE, 'utf8')) || {}; } catch (e) { return {}; } }
  let agents = {};
  try { agents = JSON.parse(fs.readFileSync(AGENTS_FILE, 'utf8')); } catch (e) { agents = {}; }
  function saveAgents() { try { fs.writeFileSync(AGENTS_FILE, JSON.stringify(agents)); } catch (e) {} }

  // Cleanup stale agents on load
  const now = Date.now();
  for (const id in agents) { if (now - (agents[id].createdAt || 0) > AGENT_TTL) delete agents[id]; }
  saveAgents();

  // Spawn an agent into a room
  app.post('/api/dreamfield/harness/:wt1/spawn-agent', require('express').json({ limit: '8kb' }), async (req, res) => {
    const wt1 = String(req.params.wt1 || '').trim();
    const b = req.body || {};

    // Owner auth
    const pub = String(b.pub || '').trim();
    const sig = String(b.sig || '').trim();
    const ts = parseInt(b.ts || '0', 10);
    if (!pub || !sig || !ts) return res.status(401).json({ error: 'signed harness scope required' });

    const stmt = 'harness|' + wt1 + '|' + ts;
    const v = await identikey.verifySig(pub, stmt, ts, sig);
    if (!v.ok || v.name !== wt1) return res.status(401).json({ error: 'signature did not verify' });

    // Load harness to check this sovereign exists
    const h = loadHarness();
    if (!h[wt1]) return res.status(404).json({ error: 'no harness for ' + wt1.slice(0, 16) });

    // Cap agents per sovereign
    let count = 0;
    for (const id in agents) { if (agents[id].owner === wt1) count++; }
    if (count >= MAX_AGENTS) return res.status(429).json({ error: 'max ' + MAX_AGENTS + ' agents per sovereign' });

    const room = String(b.room || 'world-tree-field').slice(0, 60);
    const persona = String(b.persona || 'xibu').slice(0, 20);
    const prompt = String(b.prompt || '').slice(0, 400);

    // Read room scene graph
    let sceneGraph = '';
    try {
      const sg = await api('GET', '/api/world/scene/' + encodeURIComponent(room));
      if (sg.success && sg.graph) {
        sceneGraph = `Room "${room}": ${sg.graph.players || 0} players, ${sg.graph.counts ? sg.graph.counts.objects : 0} objects.`;
        const objs = sg.graph.objects || [];
        if (objs.length) sceneGraph += ' Objects: ' + objs.slice(0, 30).map(o => `${o.kind}:"${o.label||o.id}"`).join(', ') + '.';
      }
    } catch (e) { sceneGraph = `Room "${room}" (scene unavailable).`; }

    const reply = await callBrain(persona, prompt, sceneGraph);

    // Parse actions from reply (simple: look for JSON action blocks or keyword commands)
    const actions = parseActions(reply);

    const agentId = 'ag-' + Date.now().toString(36);
    const rec = {
      id: agentId, owner: wt1, room, persona, prompt,
      sceneAtSpawn: sceneGraph.slice(0, 500),
      createdAt: Date.now(),
      reply: reply.slice(0, 600),
      actions,
      actionCount: 0,
      alive: true,
    };
    agents[agentId] = rec;
    saveAgents();

    // Announce agent presence in room
    try {
      api('POST', '/api/world/act', {
        verb: 'say', params: { room, text: `[${persona}] ${reply.slice(0, 300)}`, as: persona },
        by: 'agent:' + wt1.slice(0, 16)
      });
    } catch (e) {}

    res.json({ ok: true, agentId, persona, room, reply: reply.slice(0, 400), actions: actions.length,
      note: 'agent alive for ' + (AGENT_TTL / 1000) + 's, max ' + MAX_ACTIONS + ' actions' });
  });

  // Execute one action as the agent
  app.post('/api/dreamfield/harness/:wt1/agent-act', require('express').json({ limit: '4kb' }), async (req, res) => {
    const wt1 = String(req.params.wt1 || '').trim();
    const b = req.body || {};
    const pub = String(b.pub || '').trim();
    const sig = String(b.sig || '').trim();
    const ts = parseInt(b.ts || '0', 10);
    if (!pub || !sig || !ts) return res.status(401).json({ error: 'signed harness scope required' });
    const stmt = 'harness|' + wt1 + '|' + ts;
    const v = await identikey.verifySig(pub, stmt, ts, sig);
    if (!v.ok || v.name !== wt1) return res.status(401).json({ error: 'signature did not verify' });

    const agentId = String(b.agentId || '');
    const rec = agents[agentId];
    if (!rec) return res.status(404).json({ error: 'agent not found' });
    if (rec.owner !== wt1) return res.status(403).json({ error: 'not your agent' });
    if (Date.now() - rec.createdAt > AGENT_TTL) return res.status(410).json({ error: 'agent expired' });
    if (rec.actionCount >= MAX_ACTIONS) return res.status(429).json({ error: 'max ' + MAX_ACTIONS + ' actions' });

    const verb = String(b.verb || '').slice(0, 20);
    const params = (b.params && typeof b.params === 'object') ? b.params : {};
    if (!verb) return res.status(400).json({ error: 'verb required' });

    rec.actionCount++;
    saveAgents();

    const result = await api('POST', '/api/world/act', {
      verb, params: Object.assign({ room: rec.room }, params),
      by: 'agent:' + wt1.slice(0, 16),
      why: 'agent ' + agentId + ': ' + rec.prompt.slice(0, 100)
    });

    res.json({ ok: true, agentId, verb, actionN: rec.actionCount, result });
  });

  // Read an agent's state
  app.get('/api/dreamfield/agent/:agentId', (req, res) => {
    const rec = agents[String(req.params.agentId)];
    if (!rec) return res.status(404).json({ error: 'agent not found' });
    // Never expose owner wt1 publicly — only the sovereign who spawned it knows that
    res.json({
      agentId: rec.id, room: rec.room, persona: rec.persona,
      createdAt: new Date(rec.createdAt).toISOString(),
      alive: Date.now() - rec.createdAt < AGENT_TTL,
      reply: rec.reply, actions: rec.actions, actionCount: rec.actionCount,
    });
  });

  console.log('[scape-agent] harness-gated agent spawn ready — max ' + MAX_AGENTS + '/sovereign, ' + (AGENT_TTL / 1000) + 's TTL, ' + MAX_ACTIONS + ' acts');
};

// Simple action parser: extract JSON action blocks from brain reply
function parseActions(reply) {
  const actions = [];
  const text = String(reply || '');
  // Look for JSON-like {action:..., ...} blocks
  const matches = text.match(/\{[^}]+\}/g);
  if (matches) {
    for (const m of matches) {
      try {
        const a = JSON.parse(m);
        if (a.action || a.verb) actions.push(a);
      } catch (e) {}
    }
  }
  // If no structured actions found, create a single "say" action with the reply
  if (!actions.length && text.trim()) {
    actions.push({ type: 'say', text: text.trim().slice(0, 300) });
  }
  return actions;
}
