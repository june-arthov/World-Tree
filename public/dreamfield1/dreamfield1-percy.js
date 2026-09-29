/* dreamfield1-percy.js — Percy's body + sight: the miniship that gives the Council's eye perception.
 *
 * Percy 🐝 is named "perception, THE EYES" but has only ever had a proxy beat tick and a 2D page
 * sweep (the sentinel). This gives him a BODY (the miniship3 scout — which literally has an authored
 * EYES part) and SIGHT — a raycast out of those eyes, plus a scan of what is near, folded with the
 * sentinel's web sweep into one honest report. Perception is a VERB, same pattern as the hands.
 *
 *   see(origin, dir, targets, range, coneDeg)  -> the nearest thing in Percy's sight cone
 *   scan(origin, targets, range)               -> everything within range (the sphere query)
 *   perceive(origin, dir, targets, range, web) -> the aggregate (sight + scan + web)
 *   report(p)                                  -> the one-line honest read
 *   mount(THREE, opts)                         -> Percy's miniship body + eyes-origin sight
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-percy.js`
 */
(function (root) {
  'use strict';
  var ScoutBody = root.Dreamfield1ScoutBody || (typeof require !== 'undefined' ? require('./dreamfield1-scout-body') : null);

  var PERCY_COLOR = 0xffc83d;   // 🐝 bee gold — Percy's miniship tint

  function vlen(dx, dy, dz) { return Math.sqrt(dx * dx + dy * dy + dz * dz); }

  // pure: the nearest target in Percy's sight cone (forward-projected, within range, inside the cone)
  function see(origin, dir, targets, range, coneDeg) {
    origin = origin || { x: 0, y: 0, z: 0 };
    dir = dir || { x: 0, y: 0, z: -1 };
    range = range || 300;
    var halfTan = Math.tan(((coneDeg || 34) * Math.PI) / 360);   // default ~17° half-angle
    var best = null, bestDist = Infinity;
    (targets || []).forEach(function (t) {
      if (!t || !t.pos) return;
      var dx = t.pos.x - origin.x, dy = t.pos.y - origin.y, dz = t.pos.z - origin.z;
      var proj = dx * dir.x + dy * dir.y + dz * dir.z;
      if (proj <= 0 || proj > range) return;                      // behind or out of range
      var perp = Math.sqrt(Math.max(0, dx * dx + dy * dy + dz * dz - proj * proj));
      if (perp > proj * halfTan) return;                          // outside the sight cone
      if (proj < bestDist) { bestDist = proj; best = t; }
    });
    return best ? { label: best.label || best.name || 'something', distance: bestDist, target: best } : null;
  }

  // pure: everything near Percy (the sphere query) — the "I feel the field around me" sense
  function scan(origin, targets, range) {
    origin = origin || { x: 0, y: 0, z: 0 };
    range = range || 100;
    return (targets || []).filter(function (t) {
      if (!t || !t.pos) return false;
      return vlen(t.pos.x - origin.x, t.pos.y - origin.y, t.pos.z - origin.z) <= range;
    }).map(function (t) { return { label: t.label || t.name || 'something', target: t }; });
  }

  // pure: the aggregate — what Percy perceives (3D sight + 3D scan + the 2D web sweep)
  function perceive(origin, dir, targets, range, web) {
    var sight = see(origin, dir, targets, range);
    var nearby = scan(origin, targets, range);
    return {
      sight: sight ? sight.label : null,
      sightDist: sight ? Math.round(sight.distance) : null,
      nearby: nearby.length,
      nearbyLabels: nearby.map(function (n) { return n.label; }).slice(0, 6),
      web: web || null,
      // the honest one-line: what the eye sees, in the fewest true words
      summary: (sight ? ('👁 ' + sight.label + ' at ' + Math.round(sight.distance) + 'u') : '👁 nothing in sight')
        + (nearby.length ? (' · ' + nearby.length + ' near') : '')
        + (web ? (' · web: ' + web) : ''),
    };
  }

  function report(p) { return (p && p.summary) || ''; }

  // pure: the fleet's shared eyes — every scout perceives from its own position, one aggregate read.
  // Percy's grammar (see/scan/perceive) is the fleet's grammar: the same eyes, N bodies.
  function perceiveFleet(scouts, targets, range, web) {
    var rows = (scouts || []).map(function (s) {
      var p = perceive(s.pos || s.origin || { x: 0, y: 0, z: 0 }, s.dir || { x: 0, y: 0, z: -1 }, targets, range, web);
      return { scout: s.name || s.label || 'scout', sight: p.sight, sightDist: p.sightDist, nearby: p.nearby, summary: p.summary };
    });
    var seeing = rows.filter(function (r) { return r.sight; }).length;
    return {
      rows: rows,
      seeing: seeing,
      summary: rows.length + ' scouts · ' + seeing + ' see something' + (web ? ' · web: ' + web : ''),
    };
  }

  var API = { PERCY_COLOR: PERCY_COLOR, see: see, scan: scan, perceive: perceive, perceiveFleet: perceiveFleet, report: report };

  function mount(THREE, opts) {
    if (typeof document === 'undefined') return null;
    // resolve the scout body LAZILY — scout-body.js may load after this module (script order),
    // so a top-level capture would grab undefined and silently no-op.
    var SB = root.Dreamfield1ScoutBody || ScoutBody;
    if (!SB) return null;
    opts = opts || {};
    var scene = opts.scene || root.__earthRoot || root.__dfScene;
    var onReady = opts.onReady || function () {};

    SB.load(THREE, function (factory) {
      if (!factory) { onReady(null); return; }
      var body = factory({ roleColor: opts.color != null ? opts.color : PERCY_COLOR, stateColor: 0x3ddc5c, name: 'percy' });
      if (scene) scene.add(body.group);

      // Percy's sight: a raycast out of the EYES part (the authored "EYES" node)
      function eyesOrigin() {
        if (body.parts.eyes && body.parts.eyes.getWorldPosition) return body.parts.eyes.getWorldPosition(new THREE.Vector3());
        if (body.group.position) return { x: body.group.position.x, y: body.group.position.y, z: body.group.position.z };
        return { x: 0, y: 0, z: 0 };
      }
      function forward() {
        // the body looks down its local -Z (three.js convention); fall back to toward Earth centre
        return { x: 0, y: 0, z: -1 };
      }
      function perceive3D(targets, range, web) {
        return perceive(eyesOrigin(), forward(), targets, range, web);
      }

      onReady({ body: body, perceive: perceive3D, eyesOrigin: eyesOrigin, color: body.setEmissive ? null : null, setEmissive: body.setEmissive });
    });

    return { mounted: true };
  }

  API.mount = mount;
  root.Dreamfield1Percy = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var targets = [
      { name: 'earth', pos: { x: 0, y: 0, z: -200 } },
      { name: 'scout', pos: { x: 0, y: 0, z: -40 } },
      { name: 'behind', pos: { x: 0, y: 0, z: 40 } },
      { name: 'aside', pos: { x: 80, y: 0, z: -40 } },
    ];
    var s = see({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, targets, 300);
    assert.ok(s && s.label === 'scout', 'nearest in sight wins (scout before earth)');
    assert.ok(Math.abs(s.distance - 40) < 1e-6, 'distance carried');
    assert.strictEqual(see({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, [{ name: 'behind', pos: { x: 0, y: 0, z: 40 } }], 300), null, 'behind is not seen');
    assert.strictEqual(see({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, [{ name: 'far', pos: { x: 0, y: 0, z: -999 } }], 300), null, 'out of range is not seen');
    var near = scan({ x: 0, y: 0, z: 0 }, targets, 50);
    assert.strictEqual(near.length, 2, 'scan is a sphere — scout (z=-40) AND behind (z=40) are both within 50u');
    assert.strictEqual(near[0].label, 'scout', 'scan labels');
    var p = perceive({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -1 }, targets, 300, '5 pages healthy');
    assert.strictEqual(p.sight, 'scout', 'perceive folds sight');
    assert.ok(p.summary.indexOf('scout at 40u') >= 0, 'summary names the sight');
    assert.ok(p.summary.indexOf('web: 5 pages healthy') >= 0, 'summary folds the web sweep');
    // the fleet shares the eyes — every scout perceives from its own position, one aggregate
    var fleet = perceiveFleet([
      { name: 'scout-a', pos: { x: 0, y: 0, z: 0 } },
      { name: 'scout-b', pos: { x: 0, y: 0, z: 50 } },
    ], targets, 300, null);
    assert.strictEqual(fleet.rows.length, 2, 'two scouts perceive');
    assert.strictEqual(fleet.seeing, 2, 'both see (scout-a sees scout, scout-b sees behind)');
    assert.strictEqual(fleet.summary, '2 scouts · 2 see something', 'fleet summary counts');
    console.log('🟢 dreamfield1-percy PASS — sight cone, nearby scan, the honest perceive report, and the fleet shares the eyes');
  }
})(typeof window !== 'undefined' ? window : globalThis);
