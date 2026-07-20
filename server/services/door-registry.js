// ═══ door-registry.js — the world-graph's memory (Portal Doors P6, 2026-07-17) ═══
// Every placed/retargeted door reports here, so the constellation map can draw the
// graph of connected worlds. Additive service, one require in index.js:
//   GET  /api/doors            — all door records
//   POST /api/doors            — upsert {id, scene, dest:{kind,ref}, lock, guardian?, owner?}
//   GET  /api/doors/graph      — {nodes:[{id,kind,label}], edges:[{from,to,lock,door}]} for the map
// Persists to data/doors.json. Fingerprint-friendly ids, size-capped, write-rate-limited.
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, '..', '..', 'data', 'doors.json');
function load() { try { if (fs.existsSync(FILE)) return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) {} return { doors: {} }; }
function save(d) { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, JSON.stringify(d, null, 1)); } catch (_) {} }
const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s);
const isKeyName = (s) => typeof s === 'string' && /^wt1[a-z0-9]{6,}$/.test(s);   // short handles (wt1 + ~9) AND full names both count as keyed
// lazy sweep: doors past their `expires` fall from the graph — each fall is a leaf
function sweep(d) {
  const now = Date.now(); let fell = 0;
  for (const id of Object.keys(d.doors)) {
    const ex = d.doors[id].expires;
    if (ex && new Date(ex).getTime() < now) {
      try { require('./tree-trunk').record({ who: d.doors[id].owner || null, what: { kind: 'door-expired', ref: id }, where: { scape: d.doors[id].scene } }, 'doors'); } catch (e) {}
      delete d.doors[id]; fell++;
    }
  }
  if (fell) save(d);
  return d;
}
const clean = (s, n) => String(s == null ? '' : s).slice(0, n);

module.exports = function (app) {
  const rate = {}; // ip -> timestamps (30 writes/min)

  app.get('/api/doors', (req, res) => {
    const d = sweep(load());
    res.json({ doors: Object.values(d.doors) });
  });

  app.post('/api/doors', (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 30) return res.status(429).json({ error: 'slow down' });
    rate[ip].push(now);

    const b = req.body || {};
    if (!okId(b.id)) return res.status(400).json({ error: 'bad id' });
    const dest = b.dest || {};
    const kind = ['scene', 'world', 'ball', 'url'].includes(dest.kind) ? dest.kind : 'url';
    const d = sweep(load());
    if (Object.keys(d.doors).length > 5000 && !d.doors[b.id]) return res.status(507).json({ error: 'registry full' });
    d.doors[b.id] = {
      id: b.id,
      scene: clean(b.scene, 64) || 'lobby',          // where the door STANDS
      dest: { kind, ref: clean(dest.ref, 300) },      // where it LEADS
      lock: ['open', 'knock', 'key', 'ceremony', 'timed'].includes(b.lock) ? b.lock : 'open',
      guardian: b.guardian ? { type: clean(b.guardian.type, 12), name: clean(b.guardian.name, 24) } : null,
      owner: clean(b.owner, 40) || null,
      updated: new Date().toISOString(),
    };
    // 🚪 mortality (Phase 5 DOOR law): a door MAY carry an expiry — ttlDays (1..365) or ISO `expires`
    const ttl = +b.ttlDays;
    if (ttl >= 1 && ttl <= 365) d.doors[b.id].expires = new Date(Date.now() + ttl * 864e5).toISOString();
    else if (b.expires) { const t = new Date(b.expires).getTime(); if (t > Date.now() && t < Date.now() + 400 * 864e5) d.doors[b.id].expires = new Date(t).toISOString(); }
    save(d);
    // 🌳 tributary: a hung door is a leaf — the world-graph grows on the trunk
    try { require('./tree-trunk').record({ who: d.doors[b.id].owner, what: { kind: 'door-hung', ref: b.id, note: (d.doors[b.id].dest.kind + ' → ' + (d.doors[b.id].dest.ref || '?')).slice(0, 120) }, where: { scape: d.doors[b.id].scene } }, 'doors'); } catch (e) {}
    res.json({ success: true, door: d.doors[b.id] });
  });

  // the constellation: nodes = places (scene:<id>, world:<key>, ball:<fp>, url:<host>), edges = doors
  // 🚪 DELETE — a door comes down. Keyed owners must sign; free doors fall under rate-limit.
  // Every removal is a leaf (accountability lives on the trunk, not in silence).
  app.delete('/api/doors/:id', async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 30) return res.status(429).json({ error: 'slow down' });
    rate[ip].push(now);
    if (!okId(req.params.id)) return res.status(400).json({ error: 'bad id' });
    const d = sweep(load());
    const door = d.doors[req.params.id];
    if (!door) return res.status(404).json({ error: 'no such door' });
    let by = clean((req.body || {}).by, 40) || null;
    if (isKeyName(door.owner)) {   // a keyed door only answers its own key
      const sg = (req.body || {}).sig;
      if (!(sg && sg.pub && sg.sig && typeof sg.ts === 'number' && Math.abs(now - sg.ts) <= 5 * 60000)) {
        return res.status(401).json({ error: 'this door is keyed — sign door-remove with its owner key' });
      }
      try {
        const v = await require('./identikey').verifySig(sg.pub, 'door-remove', sg.ts, sg.sig);
        if (!v.ok || v.name !== door.owner) return res.status(403).json({ error: 'not the keeper of this door' });
        by = v.name;
      } catch (e) { return res.status(401).json({ error: 'signature did not verify' }); }
    }
    delete d.doors[req.params.id]; save(d);
    try { require('./tree-trunk').record({ who: by, what: { kind: 'door-removed', ref: req.params.id, note: (door.dest && (door.dest.kind + ' → ' + (door.dest.ref || '?'))).slice(0, 120) }, where: { scape: door.scene } }, 'doors'); } catch (e) {}
    res.json({ success: true, removed: req.params.id });
  });

  app.get('/api/doors/graph', (req, res) => {
    const d = load();
    const nodes = new Map(); const edges = [];
    const nodeOf = (kind, ref) => {
      let id, label;
      if (kind === 'url') { try { label = new URL(ref, 'https://x').pathname || ref; } catch (_) { label = ref; } id = 'url:' + label; }
      else { id = kind + ':' + ref; label = ref; }
      if (!nodes.has(id)) nodes.set(id, { id, kind, label: String(label).slice(0, 40) });
      return id;
    };
    for (const door of Object.values(d.doors)) {
      const from = nodeOf('scene', door.scene);
      if (!door.dest || !door.dest.ref) continue;
      const to = nodeOf(door.dest.kind, door.dest.ref);
      edges.push({ from, to, lock: door.lock, guardian: door.guardian ? door.guardian.name : null, door: door.id });
    }
    res.json({ nodes: [...nodes.values()], edges });
  });

  console.log('[door-registry] ready — the world-graph remembers its doors');
};
