'use strict';
// loom.js — SL9 (rnd/SYSTEM-LOOM.md): the System Loom as ONE read-only endpoint.
//
// GET /api/loom → the whole dojo as one connectome: the subsystem nodes (sized by LIVE data volume),
// the WIRED tributaries (connections that flow today), and the MISSING tributaries (the audit gaps,
// each quest-able). This is the projections' net.js — one node model + one classifier, composed
// server-side so /loom/ and any future surface (dashboard, skygraph3d) read ONE source, not five.
//
// READ-ONLY. Composes counts from the existing read endpoints (tree/wishlist/recall/identikey/forge)
// by reading the same files they do — no secrets, no writes, no auth surface. Cached briefly.

const fs = require('fs');
const path = require('path');

const DATA = '/root/dashboard_v3/data';
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
const SCENES_INDEX = '/var/www/scenes/scenes.json';

function readJSON(file, fallback) {
  try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {}
  return fallback;
}
function countLines(dir, filter) {
  try { return fs.readdirSync(dir).filter(filter).length; } catch (e) { return 0; }
}

// ── the connectome model (the cited system map — mirrors public/loom/index.html) ──
const NODES = [
  { id: 'mp',       label: 'Multiplayer',  emoji: '🌐', slot: 'mp',       desc: 'The backbone — every scape → net.js → one WS handler → kinded-store + event log. The one truly-unified system.' },
  { id: 'identity', label: 'Identity',     emoji: '🔑', slot: 'identity', desc: 'IdentiKey (wt1) + Passport + Supabase + ws._id. Fractured 4 ways — no id maps to another.' },
  { id: 'audio',    label: 'Audio',        emoji: '🔊', slot: 'audio',    desc: 'audiobus + audionode — a sound is a kinded object that MP-syncs + persists. But carries no owner.' },
  { id: 'vr',       label: 'VR',           emoji: '🥽', slot: 'vr',       desc: 'Spectral hands + avatars + wrist palette. Pose rides one opaque xr field on player-move.' },
  { id: 'forge',    label: 'Forge',        emoji: '⚒️', slot: 'forge',    desc: 'Composition tools — co-edit rides the kinded lane; copilot grounds in Recall.' },
  { id: 'inv',      label: 'DreamBalls',   emoji: '🔮', slot: 'inv',      desc: 'Inventory + 3 dreamball formats (catalogue / harvest / signed .jelly) — one word, three ids.' },
  { id: 'agent',    label: 'Copilot',      emoji: '🧞', slot: 'agent',    desc: 'The council brain (/api/brain) — personas share Recall + journals; forge-copilot & percy-wake call it.' },
  { id: 'wish',     label: 'Wishing Tree', emoji: '🌱', slot: 'wish',     desc: 'Every wish carries origin circuitry + is placed on the tree anatomy; feeds foldergraph/tree/dreamballs/quests.' },
  { id: 'trunk',    label: 'Tree Trunk',   emoji: '🌳', slot: 'trunk',    desc: 'Phase 2: ONE deed stream (leaf:1) — six tributaries emit; the Asking answers who/what/where/when. /rings/ shows it; the /palace/ walks it.' },
];
const WIRED = [
  ['mp', 'audio'], ['mp', 'vr'], ['mp', 'forge'], ['mp', 'inv'], ['mp', 'identity'],
  ['agent', 'wish'], ['forge', 'agent'], ['forge', 'inv'], ['wish', 'inv'], ['wish', 'identity'],
  ['trunk', 'wish'], ['trunk', 'forge'], ['trunk', 'mp'], ['trunk', 'identity'],
];
const MISSING = [
  { a: 'identity', b: 'mp',    gap: 1, q: 'Canonical identity join-table: map wt1 ↔ supabase ↔ ws._id ↔ handle so every subsystem shares one user identity', why: 'Identity is fractured 4 ways; every join is fragile string-matching.' },
  { a: 'wish',     b: 'forge', gap: 2, q: 'Wish ⇄ origin object/scene: stamp the dreamball_id / kinded-object id a wish was raised from', why: 'A wish knows its scape but not the exact thing that inspired it.' },
  { a: 'inv',      b: 'wish',  gap: 3, q: 'Unify the 3 DreamBall formats onto ONE fingerprint — same object at different lifecycle states', why: 'Three formats, three ids, one word.' },
  { a: 'mp',       b: 'wish',  gap: 4, q: 'Project the live kinded world (objects/rooms/players/audionodes) as first-class loom nodes', why: 'The live 3D world is disconnected from every projection graph.' },
  { a: 'agent',    b: 'wish',  gap: 5, q: 'One shared DIMS taxonomy every projection consumes (kill the 3 copies of REALMS)', why: 'treelens declares the shared lens but nobody else imports it.' },
  { a: 'agent',    b: 'mp',    gap: 6, q: 'Copilot ⇄ the tree: ground agents in the live tree/foldergraph/world graph, not only Recall markdown', why: 'Agents read text notes but cannot see the node graph.' },
  { a: 'audio',    b: 'identity', gap: 7, q: 'Audio ⇄ identity: carry by/owner on audionodes like every other kinded object', why: 'Placed sounds are anonymous — they do not know who dropped them.' },
  { a: 'wish',     b: 'agent', gap: 8, q: 'Wish → quest promotion lane linking the dynamic wishlist to the quest board', why: 'The wishlist and the hardcoded quest board are unlinked.' },
];

// SL4 (gap 4): fold the LIVE kinded world into the loom. The 3D world (objects/rooms/audionodes/
// portals/seeds/wishes placed across rooms) was invisible to every projection; read it from the same
// kinded-objects.json the MP spine persists, and map each kind to its subsystem node so the connectome
// reflects the ACTUAL living world, not just static config.
const ROOMS_DIR = '/root/dashboard_v3/game-workspace/rooms';
const KIND_TO_NODE = {
  audionode: 'audio', audiozone: 'audio', vizwave: 'audio',
  forgeobj: 'forge', forgeworld: 'forge',
  wish: 'wish', seed: 'wish',
  portal: 'mp', node: 'mp', wire: 'mp', feedevt: 'mp', eggdone: 'mp', wallitem: 'mp', env: 'mp', skynode: 'mp',
};
function buildWorld() {
  const byKind = {}, byRoom = {}, byNode = {}; let total = 0;
  let rooms = []; try { rooms = fs.readdirSync(ROOMS_DIR); } catch (e) { rooms = []; }
  rooms.forEach(room => {
    const map = readJSON(path.join(ROOMS_DIR, room, 'kinded-objects.json'), null);
    if (!map || typeof map !== 'object') return;
    let live = 0;
    Object.values(map).forEach(o => {
      if (!o || typeof o !== 'object' || o._dead || !o.kind) return;
      live++; total++;
      byKind[o.kind] = (byKind[o.kind] || 0) + 1;
      const node = KIND_TO_NODE[o.kind]; if (node) byNode[node] = (byNode[node] || 0) + 1;
    });
    if (live) byRoom[room] = live;
  });
  return { total, byKind, byRoom, byNode };
}

let _cache = null, _cacheAt = 0;

function buildVolumes() {
  // live data-volume per subsystem, read straight from the same files the projections use
  const wishes = (() => { const d = readJSON(path.join(DATA, 'wishlist.json'), []); return Array.isArray(d) ? d : (d.wishes || d.items || []); })();
  const identikeys = readJSON(path.join(DATA, 'identikeys.json'), {});
  const inventory = readJSON(path.join(DATA, 'inventory.json'), {});
  const scenes = (readJSON(SCENES_INDEX, {}).scenes) || [];
  const dreamballScenes = scenes.filter(s => s.dreamball_id).length;
  const recallDocs = countLines(MEM, f => f.endsWith('.md') && f !== 'MEMORY.md');
  const personas = ['hermes', 'xibu', 'alethia', 'percy', 'drxr', 'tars', 'default'];
  const invCount = Object.values(inventory).reduce((n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0);

  return {
    mp:       { n: scenes.length || 12,           label: (scenes.length || 12) + ' scenes' },
    identity: { n: Object.keys(identikeys).length, label: Object.keys(identikeys).length + ' keys' },
    audio:    { n: 7,                              label: '7 buses' },
    vr:       { n: 6,                              label: 'hands·wrist·xr' },
    forge:    { n: scenes.length,                 label: scenes.length + ' scenes' },
    inv:      { n: invCount + dreamballScenes,     label: (invCount + dreamballScenes) + ' balls' },
    agent:    { n: personas.length,               label: personas.length + ' personas' },
    wish:     { n: wishes.length,                 label: wishes.length + ' wishes' },
    trunk:    (function () { let n = 0; try { n = require('fs').readFileSync('/root/dashboard_v3/data/tree-leaves.jsonl', 'utf8').trim().split('\n').filter(Boolean).length; } catch (e) {} return { n, label: n + ' leaves' }; })(),
  };
}

function project() {
  if (_cache && Date.now() - _cacheAt < 20000) return _cache;
  const vols = buildVolumes();
  const world = buildWorld();   // SL4: the live 3D world, folded in
  const nodes = NODES.map(n => {
    const v = vols[n.slot] || { n: 0, label: '—' };
    const liveHere = world.byNode[n.slot] || 0;   // live placed objects that belong to this subsystem
    // volume = config volume + the living world it hosts; the label names the living part when present
    const volume = v.n + liveHere;
    const volumeLabel = liveHere ? (v.label + ' · ' + liveHere + ' live') : v.label;
    return { id: n.id, label: n.label, emoji: n.emoji, desc: n.desc, volume, volumeLabel, live: liveHere };
  });
  // degree (how connected each node is today) — a coherence metric
  const degree = {}; WIRED.forEach(([a, b]) => { degree[a] = (degree[a] || 0) + 1; degree[b] = (degree[b] || 0) + 1; });
  nodes.forEach(n => { n.degree = degree[n.id] || 0; });

  _cache = {
    success: true,
    builtAt: new Date().toISOString(),
    law: 'the dojo has ONE unified backbone (the MP spine) and SIX un-unified projections; the loom gives them one node model + one classifier. Each MISSING tributary is a quest the tribe weaves.',
    nodes,
    wired: WIRED.map(([a, b]) => ({ from: a, to: b, kind: 'wired' })),
    missing: MISSING.map(m => ({ from: m.a, to: m.b, kind: 'missing', gap: m.gap, quest: m.q, why: m.why })),
    world: { total: world.total, byKind: world.byKind, byRoom: world.byRoom },   // SL4: the living world in the loom
    counts: { nodes: nodes.length, wired: WIRED.length, missing: MISSING.length, liveObjects: world.total,
              coherence: +(WIRED.length / (WIRED.length + MISSING.length)).toFixed(2) },
  };
  _cacheAt = Date.now();
  return _cache;
}

module.exports = function (app) {
  app.get('/api/loom', (req, res) => res.json(project()));
  // just the quest-able gaps (what the tribe can claim), for a lighter poll
  app.get('/api/loom/quests', (req, res) => {
    const p = project();
    res.json({ quests: p.missing, coherence: p.counts.coherence });
  });
  // SL4: the live kinded world, projected into the loom's node vocabulary (which subsystem each
  // placed object belongs to) — the 3D world made queryable in the connectome.
  app.get('/api/loom/world', (req, res) => {
    const w = buildWorld();
    res.json({ total: w.total, byKind: w.byKind, byRoom: w.byRoom, byNode: w.byNode,
               law: 'the live 3D world is first-class in the loom — every placed object belongs to a subsystem node' });
  });
  console.log('[loom] /api/loom ready — ' + NODES.length + ' subsystem nodes, ' + WIRED.length + ' wired + ' + MISSING.length + ' missing tributaries');
};
