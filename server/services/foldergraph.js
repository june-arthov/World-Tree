// foldergraph.js — L1 of the Folder-VR OS (plan 45). Unifies the wishing tree + SkyGraph compositions +
// the poemgraph knowledge into ONE {nodes,links} via the canonical L0 core, and lets the lens be filled
// (wish→folder). Read is public (share-first, like /api/skygraph + /api/wishlist); writes are AUTH-gated
// in index.js and land ONLY under data/foldergraph/. The core does all the model logic (one source of truth).
const fs = require('fs');
const path = require('path');
const core = require('../../public/farmforge/lib/foldergraph-core.js');

module.exports = function (app, DATA_DIR) {
  const DIR = path.join(DATA_DIR, 'foldergraph');
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) {}
  const GRAPH = path.join(DIR, 'graph.json');            // canonical folder nodes (created via /node + /promote)
  const WISHLIST = path.join(DATA_DIR, 'wishlist.json');  // the wish source (owned by the wishlist service)
  const SKYDIR = path.join(DATA_DIR, 'skygraph');         // saved compositions (folders)
  const KNOW = path.join(__dirname, '..', '..', 'public', 'skygraph', 'knowledge.json'); // poemgraph (learned)

  function readJSON(p, d) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } }
  function loadGraph() { const g = readJSON(GRAPH, null); return (g && g.nodes && typeof g.nodes === 'object') ? g : { nodes: {} }; }
  function saveGraph(g) { fs.writeFileSync(GRAPH, JSON.stringify(g, null, 2)); }

  function sources() {
    let wl = readJSON(WISHLIST, []); if (!Array.isArray(wl)) wl = [];
    // live wishes = not yet promoted, not raw seeds (seeds are curator noise)
    const wishes = wl.filter((w) => w && w.status !== 'promoted' && !w.seed);
    const gnodes = Object.keys(loadGraph().nodes).map((k) => loadGraph().nodes[k]);
    const comp = [];
    try {
      fs.readdirSync(SKYDIR).filter((f) => f.endsWith('.json')).forEach((f) => {
        const c = readJSON(path.join(SKYDIR, f), null);
        if (c && Array.isArray(c.nodes)) c.nodes.forEach((n) => comp.push({ id: 'sky:' + n.id, label: n.label, realm: n.realm, note: n.note, files: n.files }));
      });
    } catch (e) {}
    const kn = (readJSON(KNOW, { nodes: [] }).nodes || []).map((n) => ({ id: 'k:' + n.id, label: n.label || n.id, realm: n.realm, desc: '' }));
    return { wishes: wishes, folders: gnodes.concat(comp), knowledge: kn };
  }

  // ── read (public) ──
  app.get('/api/foldergraph', (req, res) => {
    const g = core.unify(sources());
    res.json({ nodes: g.nodes, links: g.links, stats: { nodes: g.nodes.length, links: g.links.length } });
  });

  // ── create/update a folder node (AUTH) ──
  app.post('/api/foldergraph/node', (req, res) => {
    const n = req.body && req.body.node;
    if (!n || !n.id) return res.status(400).json({ error: 'node {id,…} required' });
    n.quality = core.withScore(n.quality);
    const v = core.validateNode(n);
    if (!v.ok) return res.status(400).json({ error: v.errors.join('; ') });
    const g = loadGraph(); g.nodes[n.id] = n; saveGraph(g);
    res.json({ ok: true, node: n });
  });

  // ── promote a wish → folder by filling the lens (AUTH) ──
  app.post('/api/foldergraph/promote', (req, res) => {
    const b = req.body || {};
    let wl = readJSON(WISHLIST, []); if (!Array.isArray(wl)) wl = [];
    const w = wl.find((x) => x && x.id === b.wishId);
    if (!w) return res.status(404).json({ error: 'wish not found: ' + b.wishId });
    const pr = core.promote(core.wishToNode(w), b.quality || {});
    if (!pr.ok) return res.status(400).json({ error: pr.error });
    const g = loadGraph(); g.nodes[pr.node.id] = pr.node; saveGraph(g);
    w.status = 'promoted'; try { fs.writeFileSync(WISHLIST, JSON.stringify(wl, null, 2)); } catch (e) {}
    res.json({ ok: true, node: pr.node });
  });

  // ── the AI lane: propose a seed for a human to promote (AUTH, rate-limited). Never auto-builds. ──
  app.post('/api/foldergraph/propose', (req, res) => {
    const b = req.body || {};
    const why = String(b.why || b.text || '').slice(0, 400);
    if (!why) return res.status(400).json({ error: 'why/text required' });
    const n = core.wishToNode({ id: 'prop-' + Date.now().toString(36), text: why, realm: b.realm, agent: b.who || 'ai' });
    n.proposed = true;
    const g = loadGraph(); g.nodes[n.id] = n; saveGraph(g);
    res.json({ ok: true, node: n, note: 'proposed — a human fills the lens + promotes' });
  });

  console.log('[foldergraph] /api/foldergraph ready (' + Object.keys(loadGraph().nodes).length + ' canonical node(s))');
};
