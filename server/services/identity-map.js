'use strict';
// identity-map.js — SL2 (rnd/SYSTEM-LOOM.md gap 1), the READ-ONLY half of the identity keystone.
//
// The dojo's identity is fractured 4 ways (wt1 IdentiKey / Supabase user / ws._id / free-text handle)
// with no map between them. This resolver composes everything ALREADY KNOWN about an identity across
// the subsystems into one view, and — critically — flags what is cryptographically PROVEN (a signed
// wt1 key) vs merely ASSERTED (a free-text `by` string). It NEVER invents a link between two ids; it
// only reports proven ones (a wt1 whose name equals a handle). So it surfaces the fragmentation
// honestly and is the safe foundation the eventual write/link flow (SL2b, owner-designed) builds on.
//
// GET /api/identity/resolve?id=<wt1|handle|name>  → the unified identity view
// GET /api/identity/roll                          → every proven identity (wt1 keys), PII-free
// READ-ONLY. No write path = no new impersonation surface. Public (only public keys + counts).

const fs = require('fs');
const path = require('path');

const DATA = '/root/dashboard_v3/data';
function readJSON(file, fb) { try { if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) {} return fb; }
const isWt1 = s => typeof s === 'string' && /^wt1[a-z0-9]{40,60}$/i.test(s);

function wishesBy(id) {
  const d = readJSON(path.join(DATA, 'wishlist.json'), []);
  const arr = Array.isArray(d) ? d : (d.wishes || d.items || []);
  return arr.filter(w => (w.context && w.context.by === id) || w.agent === id || (w.helper === id));
}
function ballsOf(wt1) {
  const d = readJSON(path.join(DATA, 'inventory.json'), {});
  const list = d[wt1]; return Array.isArray(list) ? list : [];
}

// resolve any id into the unified view. Only PROVEN links (a signed wt1 whose name === the id, or
// vice-versa) are asserted; everything else is reported as its own asserted-only signal.
function resolve(id) {
  if (!id) return { error: 'id required' };
  const keys = readJSON(path.join(DATA, 'identikeys.json'), {});
  const out = { query: id, kind: isWt1(id) ? 'identikey' : 'handle', proven: false,
                identikey: null, links: [], owns: { balls: 0, wishes: 0 }, signals: [] };

  // 1. IdentiKey (cryptographically proven identity)
  let wt1 = null;
  if (isWt1(id) && keys[id]) { wt1 = id; }
  else { // a handle/name that a signed key claims as its name = a PROVEN link handle→wt1
    for (const k in keys) { if (keys[k].name === id) { wt1 = k; out.links.push({ id: k, via: 'signed-name', proven: true }); break; } }
  }
  if (wt1 && keys[wt1]) {
    out.proven = true;
    out.identikey = { wt1, name: keys[wt1].name, statement: keys[wt1].statement, firstSeen: keys[wt1].firstSeen, count: keys[wt1].count };
    out.signals.push({ subsystem: 'identity', proven: true, detail: 'signed IdentiKey ' + wt1.slice(0, 12) + '…' });
    const balls = ballsOf(wt1); out.owns.balls = balls.length;
    if (balls.length) out.signals.push({ subsystem: 'inventory', proven: true, detail: balls.length + ' signed DreamBalls in the catalogue' });
  }

  // 2. Wishes / quests by this id or its proven wt1 (asserted — free-text `by`)
  const ids = [id]; if (wt1 && wt1 !== id) ids.push(wt1);
  const wishes = ids.flatMap(wishesBy);
  const uniq = [...new Map(wishes.map(w => [w.id, w])).values()];
  out.owns.wishes = uniq.length;
  if (uniq.length) out.signals.push({ subsystem: 'wishing-tree', proven: false, detail: uniq.length + ' wishes/helps under this handle (asserted, not signed)' });

  // 3. honesty note — the fragmentation this resolver exposes
  if (!out.proven) out.note = 'ASSERTED only — no signed IdentiKey backs this id. Anyone can use this free-text handle; it is not a verified identity.';
  else if (out.owns.wishes > 0) out.note = 'PROVEN identity (signed key), but its wishes are matched by free-text handle — the SL2 write/link flow would bind them cryptographically.';
  return out;
}

module.exports = function (app) {
  app.get('/api/identity/resolve', (req, res) => res.json(resolve(String(req.query.id || '').trim())));
  app.get('/api/identity/roll', (req, res) => {
    const keys = readJSON(path.join(DATA, 'identikeys.json'), {});
    res.json({ count: Object.keys(keys).length,
      identities: Object.keys(keys).map(k => ({ wt1: k, name: keys[k].name, firstSeen: keys[k].firstSeen, balls: ballsOf(k).length })),
      law: 'only signed IdentiKeys are PROVEN identities; free-text handles are asserted. SL2b write/link flow (owner-designed) will bind them.' });
  });
  console.log('[identity-map] /api/identity/resolve ready — SL2 read-only resolver (proven vs asserted)');
};

// SL2 → loom wiring: the identity FRACTURE — proven (signed key) vs asserted (free-text handle).
// The loom's identity node consumes this so the connectome shows the honest split, not just a count.
function fracture() {
  const keys = readJSON(path.join(DATA, 'identikeys.json'), {});
  const keyNames = new Set(Object.values(keys).map(k => k && k.name).filter(Boolean));
  const wishes = (() => { const d = readJSON(path.join(DATA, 'wishlist.json'), []); return Array.isArray(d) ? d : (d.wishes || d.items || []); })();
  const asserted = new Set();
  (wishes || []).forEach(function (w) {
    var by = (w && w.context && w.context.by) || '';
    if (by && !keyNames.has(by)) asserted.add(by);
  });
  return { proven: Object.keys(keys).length, asserted: asserted.size };
}

module.exports.resolve = resolve;
module.exports.fracture = fracture;
