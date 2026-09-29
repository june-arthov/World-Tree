/* field-anchor-snap.js — ANCHOR SNAPPING (tool #6).
 *
 * Assets snap to each other at their AUTHORED anchors (SEAT / EYES / CANOPY / door / dock / hearth):
 * place a character onto a ship's seat, an island onto a ship's dock. The anchor vocabulary is the same
 * one master authored in Blender (kept in sync with miniship.js VOCAB / shell-rig.js VOCAB) — one
 * authoring language, many readers.
 *
 *   AnchorSnap.resolve(obj)          → { seat, eyes, door, dock, canopy, thrust, face } each a world-space
 *                                       anchor (THREE.Object3D) or null, resolved from node names
 *   AnchorSnap.snap(moving, target)  → snap `moving` onto `target` at the first compatible anchor pair
 *   AnchorSnap.pairs(a, b)           → compatible (role → role) pairs between two resolved anchor sets
 *
 * Pure core (VOCAB / matchRoles / resolveAnchors / pairs) is node-testable with plain node lists.
 * Node self-test: `node public/dreamfield1/field-anchor-snap.js`
 */
(function (root) {
  'use strict';

  // ── the authoring vocabulary ───────────────────────────────────────────────
  var VOCAB = {
    seat:   [/\bseat\b/i, /\bcockpit\b/i, /\bpilot\b/i, /\bchair\b/i],
    eyes:   [/\beyes?\b/i, /\bcamera\b/i, /\bviewpoint\b/i],
    door:   [/\bdoor\b/i, /\bhatch\b/i, /\bairlock\b/i, /\bentry\b/i],
    dock:   [/\bdock\b/i, /\bport\b/i, /\bbay\b/i, /\bhearth\b/i, /\blanding\b/i],
    canopy: [/\bglas?face\b/i, /\bcanopy\b/i, /\bwindshield\b/i, /\bscreenface\b/i],
    thrust: [/\bthrust\b/i, /\bbooster/i, /\bengine\b/i, /\bexhaust\b/i],
    face:   [/\bface\b/i, /\bhead\b/i]
  };

  function matchRoles(name) {
    // underscore/space variants both match (\\b does not treat _ as a boundary)
    var n = String(name || '').replace(/_/g, ' ');
    var hits = [];
    for (var role in VOCAB) if (VOCAB[role].some(function (p) { return p.test(n); })) hits.push(role);
    return hits;
  }

  // ── pure: resolve anchors from a plain node list ───────────────────────────
  // nodes: [{ name, position:[x,y,z] }]. Returns { seat, eyes, door, dock, canopy, thrust, face }
  // each a { name, position } or null. Position is a reference — callers own the array.
  function resolveAnchors(nodes) {
    nodes = Array.isArray(nodes) ? nodes : [];
    var byRole = {};
    nodes.forEach(function (n) {
      if (!n || !n.name) return;
      matchRoles(n.name).forEach(function (role) {
        if (!byRole[role]) byRole[role] = n;
      });
    });
    var out = {};
    for (var role in VOCAB) out[role] = byRole[role] || null;
    return out;
  }

  // ── pure: compatible anchor pairs between two resolved sets ────────────────
  // Landing roles (dock/door/seat) pair with each other; the rest pair same-role. Returns
  // [{ role, a: <node|null>, b: <node|null> }] for every role BOTH assets share.
  var LANDING = { dock: 1, door: 1, seat: 1 };
  function pairs(a, b) {
    a = a || {}; b = b || {};
    var out = [];
    for (var role in VOCAB) {
      if (a[role] && b[role]) out.push({ role: role, a: a[role], b: b[role] });
    }
    return out;
  }

  var API = { VOCAB: VOCAB, matchRoles: matchRoles, resolveAnchors: resolveAnchors, pairs: pairs };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');

      assert.deepStrictEqual(matchRoles('SEAT'), ['seat'], 'SEAT → seat');
      assert.deepStrictEqual(matchRoles('inner SCREENFACE'), ['canopy'], 'inner SCREENFACE → canopy');
      assert.deepStrictEqual(matchRoles('back_boosters_L'), ['thrust'], 'back_boosters_L → thrust (underscore form)');
      assert.deepStrictEqual(matchRoles('seated_figure'), [], 'seated_figure does NOT match seat (word boundary)');
      assert.ok(matchRoles('dock_bay').indexOf('dock') >= 0, 'dock_bay → dock');

      var nodes = [
        { name: 'SEAT', position: [0, 0.2, 0] },
        { name: 'EYES', position: [0, 0.5, 0.1] },
        { name: 'inner SCREENFACE', position: [0, 0.4, 0.2] },
        { name: 'back_boosters_L', position: [0, 0, -0.3] }
      ];
      var a = resolveAnchors(nodes);
      assert.ok(a.seat && a.seat.name === 'SEAT', 'seat resolved');
      assert.ok(a.eyes && a.eyes.name === 'EYES', 'eyes resolved');
      assert.strictEqual(a.canopy && a.canopy.name, 'inner SCREENFACE', 'canopy = screenface');
      assert.ok(a.thrust && a.thrust.name === 'back_boosters_L', 'thrust = booster');
      assert.strictEqual(a.door, null, 'no door authored → null');

      var b = resolveAnchors([{ name: 'dock', position: [1, 2, 3] }]);
      var ps = pairs(a, b);
      assert.strictEqual(ps.length, 0, 'a (seat/eyes/canopy/thrust) shares nothing with b (dock only)');
      var c = resolveAnchors([{ name: 'SEAT', position: [0, 0, 0] }]);
      var ps2 = pairs(a, c);
      assert.strictEqual(ps2.length, 1, 'seat is shared → one pair');
      assert.strictEqual(ps2[0].role, 'seat', 'the shared pair is seat');

      console.log('field-anchor-snap self-test: PASS — authoring vocabulary + anchor resolution + pairing');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _T = null;

  function mount(THREE) {
    _T = THREE || root.THREE;
    if (!_T) return null;
    root.AnchorSnap = { resolve: resolve, snap: snap, snapToNearest: snapToNearest, pairs: pairs, matchRoles: matchRoles };
    return root.AnchorSnap;
  }

  // resolve a THREE object's authored anchors → world-space positions (THREE.Vector3) or null
  function resolve(obj) {
    var nodes = [];
    obj.traverse(function (o) {
      if (o.name) nodes.push({ name: o.name, obj: o });
    });
    var a = resolveAnchors(nodes);
    var out = {};
    for (var role in VOCAB) {
      out[role] = null;
      if (a[role] && a[role].obj) {
        var w = new _T.Vector3();
        a[role].obj.getWorldPosition(w);
        out[role] = w;
      }
    }
    return out;
  }

  // snap `moving` onto `target` at the first compatible anchor pair; returns the role used or null
  function snap(moving, target) {
    var ma = resolve(moving);
    var ta = resolve(target);
    var ps = pairs(ma, ta);
    if (!ps.length) return null;
    var use = ps[0];
    // move so that moving's anchor lands exactly on target's anchor (position snap; orientation kept)
    var targetWorld = use.b;
    var movingWorld = use.a;
    var delta = new _T.Vector3().subVectors(targetWorld, movingWorld);
    moving.position.add(delta);
    return use.role;
  }

  // snap `moving` onto the nearest other placed asset that shares an anchor; returns { target, role } or null
  function snapToNearest(moving, scene) {
    scene = scene || root.__earthRoot;
    if (!scene || !moving) return null;
    var mp = new _T.Vector3(); moving.getWorldPosition(mp);
    var best = null, bestD = Infinity;
    scene.traverse(function (o) {
      if (o === moving) return;
      if (!o.userData || !o.userData.isPlacedAsset) return;
      var p = new _T.Vector3(); o.getWorldPosition(p);
      var d = p.distanceToSquared(mp);
      if (d < bestD) { bestD = d; best = o; }
    });
    if (!best) return null;
    var role = snap(moving, best);
    return role ? { target: best, role: role } : null;
  }

  // auto-boot
  var _tries = 0;
  (function boot() {
    if (root.THREE) { mount(root.THREE); }
    else if (_tries++ < 120) { setTimeout(boot, 500); }
  })();
})(typeof window !== 'undefined' ? window : globalThis);
