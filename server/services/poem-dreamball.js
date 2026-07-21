// ═══ POEM DREAMBALL — the memory corpus becomes a signed DreamBall agent ═══
// Seals the POEM vault + session memory into a sovereign, content-addressed
// jelly.dreamball.agent. The agent's memory/knowledge-graph slots are built from
// the same markdown graph that SkyGraph and the connectome already walk, so the
// poem oracle is literally the corpus made queryable.
//
// Routes:
//   POST /api/poem/seal              — mint/re-mint the POEM agent
//   GET  /api/poem/dreamball/:fp     — rehydrate slots
//   GET  /api/poem/dreamball/:fp/verify — proxy signature verify
//   GET  /api/poem/dreamballs        — list sealed poem agents
//
// The bridge lives in dashboard_v3 because that is where POEM, IdentiKey, and
// the tree-trunk deed log already live. It talks to jelly-server (:9808) exactly
// like forge-dreamball.js does.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const identikey = require('./identikey');

const JELLY = process.env.JELLY_SERVER_URL || 'http://localhost:9808';
const POEM_DREAMBALLS_FILE = 'poem-dreamballs.json';
const MAX_NAME_LEN = 80;

function loadIndex(DATA_DIR) {
  const p = path.join(DATA_DIR, POEM_DREAMBALLS_FILE);
  try { if (fs.existsSync(p)) return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (_) {}
  return { agents: [] };
}

function saveIndex(DATA_DIR, idx) {
  idx.updated = new Date().toISOString();
  fs.writeFileSync(path.join(DATA_DIR, POEM_DREAMBALLS_FILE), JSON.stringify(idx, null, 2));
}

function safeName(n) {
  return String(n || 'POEM · Palace of Memory').slice(0, MAX_NAME_LEN);
}

function safeFp(fp) {
  return typeof fp === 'string' && /^[A-Za-z0-9]{20,80}$/.test(fp) ? fp : null;
}

// ── corpus loader ───────────────────────────────────────────────────────────
// poemgraph.mjs is ESM, so we dynamic-import it from this CommonJS module.
async function loadGraph() {
  const ROOT = path.resolve(__dirname, '..', '..');
  const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
  const poemgraph = await import(path.join(ROOT, 'tools', 'poemgraph.mjs'));
  const sources = [
    path.join(ROOT, 'poem-vault'),
    MEM,
    path.join(ROOT, 'rnd'),
    path.join(ROOT, 'plans')
  ].filter((d) => fs.existsSync(d));
  return poemgraph.buildFromDirs(sources, { comention: true, star: true });
}

// ── slot builders ───────────────────────────────────────────────────────────
function buildMemorySlots(graph) {
  const nodes = graph.nodes.map((n) => ({
    id: n.id,
    kind: n.kind,
    title: n.title,
    desc: n.desc,
    degree: n.degree
  }));
  const connections = graph.links.map((l) => ({
    from: l.source,
    to: l.target,
    kind: l.relation || 'semantic',
    strength: l.co ? 0.4 : 0.8
  }));
  return { nodes, connections };
}

function buildKnowledgeGraph(graph) {
  const triples = [];
  const seen = new Set();
  const add = (s, p, o) => {
    const k = `${s}|${p}|${o}`;
    if (seen.has(k)) return;
    seen.add(k);
    triples.push([s, p, o]);
  };

  for (const n of graph.nodes) {
    add(n.id, 'is-a', n.kind);
    if (n.degree > 0) add(n.id, 'has-degree', String(n.degree));
  }
  for (const l of graph.links) {
    const relation = l.relation || 'references';
    add(l.source, relation, l.target);
  }
  // Star anchors (already injected by poemgraph --star, but ensure explicit triples)
  add('duke-star', 'authored-by', 'captain-duke');
  add('duke-star', 'rendered-in', 'starseed');
  add('starseed', 'hosts', 'duke-star');
  return triples;
}

function buildEmotionalRegister(graph) {
  // Derive a coarse emotional tint from the corpus balance.
  const counts = {};
  for (const n of graph.nodes) {
    counts[n.kind] = (counts[n.kind] || 0) + 1;
  }
  const total = graph.nodes.length || 1;
  const warmth = ((counts['poem-warm'] || 0) / total) * 2;
  const clarity = ((counts['poem-cold'] || 0) / total) * 2;
  const conviction = ((counts['poem-manifesto'] || 0) / total) * 2;
  const mystery = ((counts['poem-boundary'] || 0) / total) * 2;
  const curiosity = 0.5 + ((counts['rnd'] || 0) / total);
  return {
    axes: [
      { name: 'warmth', value: Math.min(1, warmth), range: [0, 1] },
      { name: 'clarity', value: Math.min(1, clarity), range: [0, 1] },
      { name: 'conviction', value: Math.min(1, conviction), range: [0, 1] },
      { name: 'mystery', value: Math.min(1, mystery), range: [0, 1] },
      { name: 'curiosity', value: Math.min(1, curiosity), range: [0, 1] }
    ]
  };
}

function buildInteractionSet() {
  // Seed with the sealing act itself; ship-log/session-log can be folded in later.
  return {
    interactions: [{
      actor: 'poem-dreamball-service',
      kind: 'act',
      content: 'sealed POEM corpus into jelly.dreamball.agent',
      timestamp: new Date().toISOString()
    }]
  };
}

function buildLook(graph) {
  return {
    note: 'POEM memory palace — render hint',
    nodes: graph.stats.nodes,
    links: graph.stats.links,
    asset: [{
      'media-type': 'application/json',
      url: ['/noda/poem-connectome-scape.json'],
      note: 'Noda-format poem connectome'
    }]
  };
}

// ── World Tree announce ─────────────────────────────────────────────────────
async function announceRoom(fingerprint, name) {
  try {
    await fetch(`${JELLY}/worldtree/announce`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fingerprint,
        name: `POEM · ${name}`,
        kind: 'room',
        tags: ['poem', 'palace', 'memory', 'duke-bridge'],
        signal_path: `/signal/${fingerprint}`
      })
    });
  } catch (e) {
    // announcement is best-effort; the agent is still sealed
    console.warn('[poem-dreamball] worldtree announce failed:', e.message);
  }
}

// ── module export ───────────────────────────────────────────────────────────
module.exports = function mount(app, DATA_DIR) {
  const INDEX_FILE = path.join(DATA_DIR, POEM_DREAMBALLS_FILE);

  // POST /api/poem/seal
  app.post('/api/poem/seal', async (req, res) => {
    try {
      const body = req.body || {};
      const graph = await loadGraph();
      if (!graph || !graph.nodes || graph.nodes.length === 0) {
        return res.status(400).json({ error: 'no poem corpus found' });
      }

      // 🗝 THE BINDING: same IdentiKey contract as forge-dreamball.js
      let maker = null;
      const mk = body.maker;
      if (mk && mk.pub && mk.sig && typeof mk.ts === 'number' && Math.abs(Date.now() - mk.ts) <= 5 * 60000) {
        try {
          const v = await identikey.verifySig(mk.pub, 'poem-seal', mk.ts, mk.sig);
          if (v.ok) maker = { identikey: v.name, pub: String(mk.pub), verifiedAt: new Date().toISOString() };
        } catch (_) { /* the binding never blocks a seal */ }
      }

      const name = safeName(body.name || `POEM · Palace of Memory (${graph.nodes.length} nodes)`);
      const slots = {
        look: buildLook(graph),
        memory: buildMemorySlots(graph),
        'knowledge-graph': buildKnowledgeGraph(graph),
        'emotional-register': buildEmotionalRegister(graph),
        'interaction-set': buildInteractionSet()
      };
      if (maker) slots.maker = maker;

      const resp = await fetch(`${JELLY}/dreamballs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: 'agent', name, slots })
      }).catch((e) => { throw new Error('jelly-server unreachable: ' + e.message); });

      if (!resp.ok) {
        const txt = await resp.text().catch(() => '');
        return res.status(502).json({ error: 'mint failed', status: resp.status, detail: txt.slice(0, 200) });
      }
      const minted = await resp.json();
      const fingerprint = minted.fingerprint;

      // persist the seal record
      const idx = loadIndex(DATA_DIR);
      idx.agents.unshift({
        fingerprint,
        name,
        sealedAt: new Date().toISOString(),
        nodes: graph.stats.nodes,
        links: graph.stats.links,
        maker: maker ? maker.identikey : null
      });
      // keep last 20
      idx.agents = idx.agents.slice(0, 20);
      saveIndex(DATA_DIR, idx);

      // 🌳 tributary: every sealed poem is a leaf
      try {
        require('./tree-trunk').record({
          who: maker ? maker.identikey : null,
          what: { kind: 'poem-sealed', ref: fingerprint, note: name }
        }, 'poem');
      } catch (e) {}

      // announce as World-Tree room
      await announceRoom(fingerprint, name);

      console.log(`[PoemDreamBall] sealed "${name}" (${graph.stats.nodes} nodes, ${graph.stats.links} links) -> ${fingerprint}`);
      res.json({
        success: true,
        fingerprint,
        name,
        nodes: graph.stats.nodes,
        links: graph.stats.links,
        maker: maker ? maker.identikey : null
      });
    } catch (e) {
      res.status(503).json({ error: 'seal failed', detail: String(e.message || e).slice(0, 200) });
    }
  });

  // GET /api/poem/dreamball/:fp
  app.get('/api/poem/dreamball/:fp', async (req, res) => {
    const fp = safeFp(req.params.fp);
    if (!fp) return res.status(400).json({ error: 'bad fingerprint' });
    try {
      const r = await fetch(`${JELLY}/dreamballs/${fp}/slots`);
      if (!r.ok) return res.status(r.status).json({ error: 'not found' });
      const slots = await r.json();
      res.json({ success: true, fingerprint: fp, slots });
    } catch (e) {
      res.status(503).json({ error: 'jelly-server unreachable' });
    }
  });

  // GET /api/poem/dreamball/:fp/verify
  app.get('/api/poem/dreamball/:fp/verify', async (req, res) => {
    const fp = safeFp(req.params.fp);
    if (!fp) return res.status(400).json({ error: 'bad fingerprint' });
    try {
      const r = await fetch(`${JELLY}/dreamballs/${fp}/verify`);
      res.status(r.status).json(await r.json().catch(() => ({ ok: false })));
    } catch (e) {
      res.status(503).json({ error: 'jelly-server unreachable' });
    }
  });

  // GET /api/poem/dreamballs
  app.get('/api/poem/dreamballs', (req, res) => {
    try {
      const idx = loadIndex(DATA_DIR);
      res.json({ success: true, count: idx.agents.length, agents: idx.agents });
    } catch (e) {
      res.status(500).json({ error: 'could not read index' });
    }
  });

  console.log('[poem-dreamball] ready — POST /api/poem/seal (corpus -> signed .jelly via ' + JELLY + ')');
};
