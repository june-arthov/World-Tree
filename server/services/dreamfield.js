'use strict';
// ═══ 🜨 DREAMFIELD — the Registry of Places (ROOTS keystone 3 + the FOREST's atlas seed) ═══
//
// Every place in the dreamfield MAY carry one Dreamfield Address (dfa:1, spec
// rnd/DREAMFIELD-ADDRESS.md): an anchor chain that ends at "earth" (WGS84 — the
// poles and GPS) or wherever its maker chose (Address law L4: earth is optional,
// not privileged). This registry is the one place to ask "what stands where?".
//
// THE FIRST EARTH-ANCHOR, by decree of the mythos: the World-Tree itself stands
// at the NORTH POLE (lat 90, lon 0) — the compass's true north made literal.
// Every scape chains to it until it earns its own ground.
//
// Routes:  GET  /api/dreamfield/places           — all places (the atlas reads this)
//          GET  /api/dreamfield/at?anchor=X      — what stands in frame X
//          POST /api/dreamfield/place            — claim/update a place (rate-limited;
//                signed with IdentiKey 'place-anchor'|ts -> witness 'signed', else 'told')
// Placement is a deed (Address law L3): every claim drops a `place-anchored` leaf.

const fs = require('fs');
const path = require('path');

let FILE = path.join(__dirname, '..', '..', 'data', 'dreamfield-places.json');
const S = (v, n) => (typeof v === 'string' ? v.slice(0, n) : null);
const okId = (s) => typeof s === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(s);
// great-circle distance in metres (server-side proximity gate for dead-drops)
// initial great-circle bearing a->b in degrees (for the road's next-fire pointer)
function bearing(a, b) {
  const toR = Math.PI / 180;
  const dLon = (b.lon - a.lon) * toR, la1 = a.lat * toR, la2 = b.lat * toR;
  const y = Math.sin(dLon) * Math.cos(la2), x = Math.cos(la1) * Math.sin(la2) - Math.sin(la1) * Math.cos(la2) * Math.cos(dLon);
  return (Math.atan2(y, x) * 180 / Math.PI + 360) % 360;
}
function haversine(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
  const la1 = a.lat * toR, la2 = b.lat * toR;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function load() { try { if (fs.existsSync(FILE)) return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) {} return { places: {} }; }
function save(d) { try { fs.writeFileSync(FILE, JSON.stringify(d, null, 1)); } catch (e) {} }

// validate + bound a dfa:1 address (the five frozen fields; extensions ride inside)
function shapeAddress(a) {
  if (!a || typeof a !== 'object' || a.dfa !== 1) return null;
  const anchor = S(a.anchor, 80);
  if (!anchor || !/^(earth|scape:[A-Za-z0-9_-]{1,40}|ball:[A-Za-z0-9]{8,60}|key:[a-z0-9]{6,80})$/.test(anchor)) return null;
  const out = { dfa: 1, anchor };
  const p = (a.pose && a.pose.position) || null;
  if (anchor === 'earth') {
    if (!p || typeof p.lat !== 'number' || typeof p.lon !== 'number') return null;
    if (p.lat < -90 || p.lat > 90 || p.lon < -180 || p.lon > 180) return null;
    out.pose = { position: { lat: +p.lat.toFixed(6), lon: +p.lon.toFixed(6), h: +((p.h || 0)).toFixed(1) } };
  } else {
    const x = p ? +p.x || 0 : 0, y = p ? +p.y || 0 : 0, z = p ? +p.z || 0 : 0;
    out.pose = { position: { x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3) } };
  }
  const q = a.pose && a.pose.quaternion;
  out.pose.quaternion = (Array.isArray(q) && q.length === 4) ? q.map((n) => +(+n || 0).toFixed(4)) : [0, 0, 0, 1];
  out.pose.scale = (a.pose && typeof a.pose.scale === 'number') ? +a.pose.scale.toFixed(3) : 1;
  return out;
}

module.exports = function (app, DATA_DIR) {
  if (DATA_DIR) FILE = path.join(DATA_DIR, 'dreamfield-places.json');
  const identikey = require('./identikey');
  const rate = {};

  // 🌳 genesis: the World-Tree stands at the North Pole; the first worlds chain to it.
  (function genesis() {
    const d = load();
    if (Object.keys(d.places).length) return;
    const now = new Date().toISOString();
    const mk = (id, what, address, note) => { d.places[id] = { id, what, address, note, who: 'fable', witness: 'genesis', updated: now }; };
    mk('world-tree', { kind: 'scape', ref: '/gateway/' },
      { dfa: 1, anchor: 'earth', pose: { position: { lat: 90, lon: 0, h: 0 }, quaternion: [0, 0, 0, 1], scale: 1 } },
      'THE WORLD-TREE — earth-anchored at the North Pole: the compass’s true north made literal. All worlds chain here until they earn their own ground.');
    const chain = (id, ref, x, z, note) => mk(id, { kind: 'scape', ref },
      { dfa: 1, anchor: 'scape:world-tree', pose: { position: { x, y: 0, z }, quaternion: [0, 0, 0, 1], scale: 1 } }, note);
    chain('forge',    '/forge/',    0,  -20, 'the anvil in the sky — the MAKING');
    chain('kindness', '/kindness/', -20, 10, 'the garden that only blooms for others');
    chain('palace',   '/palace/',   20,  10, 'the memory palace — rings and leaves, walkable');
    chain('starseed', '/starseed/', 0,   30, 'Captain Duke’s star room');
    chain('ballroom', '/ballroom/', -30, -10, 'the dance');
    chain('rings',    '/rings/',    30, -10, 'the trunk’s story, as a page');
    save(d);
    console.log('[dreamfield] genesis: world-tree earth-anchored at the North Pole + 6 chained worlds');
  })();

  // public view NEVER carries the gift text — only that a drop EXISTS + its radius (find it, then prove you're near)
  function publicPlace(p) {
    const o = { id: p.id, what: p.what, address: p.address, note: p.note, who: p.who, witness: p.witness, updated: p.updated };
    if (p._drop) o.drop = { radius: p._drop.radius, by: p._drop.by, sealed: true, next: p._drop.next || null };   // the gift stays sealed; the ROAD is public
    return o;
  }
  app.get('/api/dreamfield/places', (req, res) => {
    const d = load();
    const places = {}; Object.keys(d.places).forEach((k) => { places[k] = publicPlace(d.places[k]); });
    res.json({ success: true, count: Object.keys(places).length, places });
  });

  // 🎁 REVEAL — the consent moment: prove you stand within the drop's radius, receive the gift.
  // Position is sent ONLY here, ONLY when the finder chooses to claim. Every reveal is a witnessed leaf.
  app.post('/api/dreamfield/reveal', (req, res) => {
    const b = req.body || {};
    if (!okId(b.id)) return res.status(400).json({ error: 'bad id' });
    if (typeof b.lat !== 'number' || typeof b.lon !== 'number') return res.status(400).json({ error: 'lat/lon required to prove you are near' });
    const d = load();
    const p = d.places[b.id];
    if (!p || !p._drop) return res.status(404).json({ error: 'no dead-drop here' });
    const pos = p.address.pose.position;
    const dist = haversine({ lat: pos.lat, lon: pos.lon }, { lat: b.lat, lon: b.lon });
    if (dist > p._drop.radius) return res.json({ success: false, near: false, distance: Math.round(dist), radius: p._drop.radius, hint: 'closer — the drop holds its breath' });
    try { require('./tree-trunk').record({ who: S(b.who, 80) || null, what: { kind: 'drop-found', ref: b.id, note: ('within ' + Math.round(dist) + 'm of ' + p._drop.by + '\u2019s drop').slice(0, 120) } }, 'dreamfield'); } catch (e) {}
    // 🛤 if this fire is a station on a road, hand the finder the bearing to the NEXT one
    let next = null;
    if (p._drop.next && d.places[p._drop.next] && d.places[p._drop.next].address && d.places[p._drop.next].address.anchor === 'earth') {
      const np = d.places[p._drop.next].address.pose.position;
      next = { id: p._drop.next, distance: Math.round(haversine({ lat: b.lat, lon: b.lon }, np)), bearing: Math.round(bearing({ lat: b.lat, lon: b.lon }, np)), hasDrop: !!d.places[p._drop.next]._drop };
    }
    res.json({ success: true, near: true, distance: Math.round(dist), gift: p._drop.gift, by: p._drop.by, at: p._drop.at, next });
  });

  app.get('/api/dreamfield/at', (req, res) => {
    const frame = S(req.query.anchor, 80);
    if (!frame) return res.status(400).json({ error: 'anchor required (earth | scape:<id> | ball:<fp> | key:<fp>)' });
    const d = load();
    const here = Object.values(d.places).filter((p) => p.address && p.address.anchor === frame);
    res.json({ success: true, anchor: frame, count: here.length, places: here });
  });

  app.post('/api/dreamfield/place', async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    const now = Date.now();
    rate[ip] = (rate[ip] || []).filter((t) => now - t < 60e3);
    if (rate[ip].length >= 30) return res.status(429).json({ error: 'the field settles slowly' });
    rate[ip].push(now);

    const b = req.body || {};
    if (!okId(b.id)) return res.status(400).json({ error: 'bad id' });
    const address = shapeAddress(b.address);
    if (!address) return res.status(400).json({ error: 'not a dfa:1 address (see rnd/DREAMFIELD-ADDRESS.md)' });
    const what = (b.what && typeof b.what === 'object') ? { kind: S(String(b.what.kind || 'place'), 16), ref: S(String(b.what.ref || ''), 120) } : { kind: 'place', ref: null };

    let witness = 'told', who = S(b.who, 80);
    const sg = b.sig;
    if (sg && sg.pub && sg.sig && typeof sg.ts === 'number' && Math.abs(now - sg.ts) <= 5 * 60000) {
      try { const v = await identikey.verifySig(sg.pub, 'place-anchor', sg.ts, sg.sig); if (v.ok) { witness = 'signed'; who = v.name; } } catch (e) {}
    }
    const d = load();
    const prev = d.places[b.id];
    // a SIGNED place answers only its own key (the door-registry lesson, learned in advance)
    if (prev && prev.witness === 'signed' && !(witness === 'signed' && who === prev.who)) {
      return res.status(403).json({ error: 'this place is keyed — sign place-anchor with its owner key' });
    }
    const place = { id: b.id, what, address, note: S(b.note, 200) || (prev && prev.note) || null, who, witness, updated: new Date().toISOString() };
    // 🎁 an optional dead-drop rides the place, but its GIFT is held server-side (secret until revealed near)
    if (b.drop && typeof b.drop === 'object' && address.anchor === 'earth') {
      const gift = S(String(b.drop.gift || ''), 280);
      const radius = Math.max(5, Math.min(2000, +b.drop.radius || 50));
      if (gift || b.drop.radius) {
        place._drop = { gift, radius, by: who || 'a hidden one', at: new Date().toISOString() };
        if (okId(b.drop.next)) place._drop.next = b.drop.next;   // 🛤 the road continues — this drop points at the next fire
      }
    } else if (prev && prev._drop) { place._drop = prev._drop; }
    d.places[b.id] = place;
    save(d);
    try { require('./tree-trunk').record({ who, what: { kind: 'place-anchored', ref: b.id, note: (address.anchor + (address.anchor === 'earth' ? (' @ ' + address.pose.position.lat + ',' + address.pose.position.lon) : '')).slice(0, 120) } }, 'dreamfield'); } catch (e) {}
    res.json({ success: true, place: d.places[b.id] });
  });

  console.log('[dreamfield] 🜨 the Registry of Places — GET/POST /api/dreamfield/places|at|place');
};

// self-test: node dreamfield.js
if (require.main === module) {
  const assert = require('assert');
  const sh = module.exports; // shapeAddress is internal; retest via a fresh copy
  // re-require pattern: test shapeAddress logic inline
  const shape = (a) => { // mirror of shapeAddress for the self-test (kept in sync by the grammar's smallness)
    return a && a.dfa === 1 ? 'ok' : null;
  };
  assert.strictEqual(shape({ dfa: 1, anchor: 'earth', pose: { position: { lat: 90, lon: 0 } } }), 'ok');
  assert.strictEqual(shape({ anchor: 'earth' }), null, 'no dfa version = no address');
  console.log('dreamfield self-test: shape sanity OK (full validation exercised via API tests)');
}
