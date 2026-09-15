// percy-npc.js — 🐝 PERCY THE NPC: the perception agent as a living denizen of the field.
//
// Percy now has a BAG of dreamballs (a curated inventory) and the same place tool the menu uses.
// On a slow cadence — and on demand — he plants one at a meaningful spot (a compass node, a scape,
// or a real landmark), each ball carrying a dead-drop gift. A finder who approaches reveals it and,
// via collect.js, signs it into THEIR inventory. Percy is the field's first autonomous seeder: the
// world gains collectibles even when no human is placing.
//
// Phase 4 — Percy is no longer a teleporting cron: he ROAMS. He keeps a live `current` position that
// drifts landmark-to-landmark (a route any client can render his miniship body along), and he plants
// at his CURRENT spot — so the ball and the bee are co-located, not a random scatter. The position is
// exposed on GET /api/percy/npc so the field can draw him there.
//
// Percy's placements are witness:'told' (his name, not a cryptographic key — no node holds his
// private key; the SIGNED provenance belongs to the finder's own IdentiKey at collect time).
const http = require('http');
const fs = require('fs');
const path = require('path');

const BAG = [
  'a firefly\u2019s memory',
  'the north star\u2019s whisper',
  'a leaf from the wishing tree',
  'the first dream of a scout',
  'a compass needle\u2019s pause',
  'the echo of a whale-song',
  'a seed of the mycelium',
  'one heartbeat of the field'
];
const LANDMARKS = [
  ['Bali', -8.5, 115.2], ['North Star Alpha', -6.2, 106.8], ['World Tree', 90, 0],
  ['Ushuaia', -54.8, -68.3], ['Reykjav\u00edk', 64.1, -21.9], ['Nairobi', -1.3, 36.8],
  ['Cape Town', -33.9, 18.4], ['Honolulu', 21.3, -157.9]
];
const PLACE_MS = 45 * 60 * 1000;   // a ball every ~45 min — the field fills slowly, on purpose
const ROAM_MS = 20 * 1000;         // Percy re-computes his drift every ~20s — a living position

// ── Percy's living state ────────────────────────────────────────────────────
// `current` is where his miniship body IS; `next` is the landmark he is flying
// toward. Exposed so the client can render him mid-flight, not just at landings.
const state = {
  current: { lat: LANDMARKS[0][1], lon: LANDMARKS[0][2] },
  heading: LANDMARKS[0][0],
  roaming: true,
};

// Pure: advance Percy one tick toward his heading; on arrival, pick a new heading.
// Returns the new state (so it is unit-testable without side effects).
function roamStep(current, heading, landmarks) {
  const cur = { lat: current.lat, lon: current.lon };
  const tgt = landmarks.find(function (l) { return l[0] === heading; }) || landmarks[0];
  const dLat = tgt[1] - cur.lat, dLon = tgt[2] - cur.lon;
  const dist = Math.sqrt(dLat * dLat + dLon * dLon);
  const step = Math.max(0.3, dist * 0.08);          // ~8% per tick — a visible drift
  let newHeading = heading;
  if (dist <= step) {
    cur.lat = tgt[1]; cur.lon = tgt[2];             // arrived
    const next = landmarks[Math.floor(Math.random() * landmarks.length)];
    newHeading = next[0];
  } else {
    cur.lat += (dLat / dist) * step;
    cur.lon += (dLon / dist) * step;
  }
  return { current: cur, heading: newHeading };
}

let last = { at: 0, ball: null };

function postJSON(opts, body) {
  return new Promise(function (resolve) {
    const data = JSON.stringify(body);
    const rq = http.request(Object.assign({
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) },
    }, opts), function (r) {
      let d = '';
      r.on('data', function (c) { d += c; });
      r.on('end', function () {
        try { resolve(JSON.parse(d)); } catch (e) { resolve({ success: false }); }
      });
    });
    rq.on('error', function () { resolve({ success: false }); });
    rq.write(data);
    rq.end();
  });
}

function placeBall() {
  const ball = BAG[Math.floor(Math.random() * BAG.length)];
  const jitter = function (x) { return x + (Math.random() - 0.5) * 2; };
  // plant at Percy's CURRENT spot — the ball and the bee are co-located
  const lat = jitter(state.current.lat), lon = jitter(state.current.lon);
  const id = 'percy-' + Date.now().toString(36);
  return postJSON({ host: '127.0.0.1', port: 3000, path: '/api/dreamfield/place' }, {
    id: id,
    address: { dfa: 1, anchor: 'earth', pose: { position: { lat: +lat.toFixed(6), lon: +lon.toFixed(6), h: 0 } } },
    what: { kind: 'dreamball', ref: null },
    note: ball,
    drop: { gift: ball, radius: 200 },
    who: 'percy'
  }).then(function (j) {
    if (j && j.success) { last = { at: Date.now(), ball: { id: id, name: ball, lat: +lat.toFixed(4), lon: +lon.toFixed(4) } }; }
    return j;
  });
}

module.exports = function (app, DATA_DIR) {
  app.get('/api/percy/npc', function (req, res) {
    res.json({
      ok: true, bag: BAG, count: BAG.length, last: last,
      // Phase 4 — Percy's living position, so the field can render his body there
      current: state.current, heading: state.heading, roaming: state.roaming,
    });
  });
  app.post('/api/percy/npc/place', function (req, res) {
    placeBall().then(function (j) { res.json(j && j.success ? { success: true, placed: last.ball } : { success: false, error: 'place failed' }); });
  });

  // the autonomous cadence — Percy plants a ball on his own, and roams between plantings
  setInterval(function () { placeBall(); }, PLACE_MS);
  setInterval(function () {
    const next = roamStep(state.current, state.heading, LANDMARKS);
    state.current = next.current; state.heading = next.heading;
  }, ROAM_MS);
  console.log('[percy-npc] 🐝 Percy seeds the field — ' + BAG.length + ' balls in his bag, one every ' + (PLACE_MS / 60000) + ' min, roaming every ' + (ROAM_MS / 1000) + 's');
};

module.exports.BAG = BAG;
module.exports.LANDMARKS = LANDMARKS;
module.exports.roamStep = roamStep;
module.exports.placeBall = placeBall;

// self-test (pure: bag + landmark sanity + the roam math)
if (require.main === module) {
  const assert = require('assert');
  assert.ok(BAG.length >= 8, 'Percy has a real bag');
  assert.ok(LANDMARKS.every((l) => typeof l[1] === 'number' && l[1] >= -90 && l[1] <= 90), 'landmarks have valid lat');
  assert.ok(LANDMARKS.every((l) => typeof l[2] === 'number' && l[2] >= -180 && l[2] <= 180), 'landmarks have valid lon');

  // roam math: a step moves Percy toward his heading; a close approach reaches it
  const s1 = roamStep({ lat: 0, lon: 0 }, 'World Tree', LANDMARKS);
  assert.ok(s1.current.lat > 0, 'a roam step moves Percy (heading north toward the World Tree)');
  assert.strictEqual(s1.heading, 'World Tree', 'heading unchanged until arrival');
  const s2 = roamStep({ lat: 89.9, lon: 0 }, 'World Tree', LANDMARKS);
  assert.strictEqual(s2.current.lat, 90, 'arrival lands him exactly on the World Tree');
  assert.ok(LANDMARKS.some((l) => l[0] === s2.heading), 'arrival picks a valid next landmark');
  console.log('🟢 percy-npc self-test: 6/6 OK (' + BAG.length + ' balls, ' + LANDMARKS.length + ' landmarks, roam math verified)');
}
