/* dreamfield1-hand-rig.js — Phase A: wear a hand addon and drive its verb (the grappler).
 *
 * Mounts the claw at the player's hand and runs the grapple loop against the pure engine
 * (dreamfield1-hands.js): fire (arm shoots along the aim) → grab (claw holds a reachable target,
 * the pivot TRANSFERS to it) → release (catapult: spring-pull the handler toward the grabbed point,
 * applied by the consumer as the re-parent blend + velocity). The pure logic is node-tested; the GLB
 * visual + VR hand-track are the browser half, wired here against an injected hitTest/anchor.
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-hand-rig.js`
 */
(function (root) {
  'use strict';
  var Hands = root.Dreamfield1Hands || (typeof require !== 'undefined' ? require('./dreamfield1-hands') : null);

  // pure: how far the arm is extended at time t. fired 0→1 (out), retracting 1→0 (back), grabbed=1 (held out).
  function armExtension(state, t) {
    switch (state) {
      case 'fired':      return Math.min(1, Math.max(0, t));
      case 'retracting': return Math.max(0, 1 - t);
      case 'grabbed':    return 1;
      default:           return 0;
    }
  }

  var API = { armExtension: armExtension };

  // pure: resolve the structural part names (root/head/claws) inside a loaded scene graph.
  // Matches by exact node name; returns { root, head, claws:[…] } (nulls where absent).
  function resolveNodes(scene, mesh) {
    var out = { root: null, head: null, claws: [] };
    if (!scene || !mesh) return out;
    var want = [mesh.root, mesh.head].concat(Array.isArray(mesh.claws) ? mesh.claws : []);
    var found = {};
    function visit(o) {
      if (!o) return;
      var n = o.name || '';
      if (n && want.indexOf(n) >= 0 && !found[n]) found[n] = o;
      if (o.children) for (var i = 0; i < o.children.length; i++) visit(o.children[i]);
      else if (typeof o.traverse === 'function') o.traverse(function (c) { var cn = (c && c.name) || ''; if (cn && want.indexOf(cn) >= 0 && !found[cn]) found[cn] = c; });
    }
    visit(scene);
    out.root = found[mesh.root] || null;
    out.head = found[mesh.head] || null;
    out.claws = (mesh.claws || []).map(function (c) { return found[c] || null; }).filter(Boolean);
    return out;
  }
  API.resolveNodes = resolveNodes;

  API.mount = function (opts) {
    if (typeof document === 'undefined' || !Hands) return null;
    opts = opts || {};
    var T = opts.THREE || root.THREE;
    var scene = opts.scene || root.__dfScene || root.__earthRoot;
    var addon = opts.addon || Hands.buildHandAddon({});
    var getAnchor = opts.getAnchor || function () { return { x: 0, y: 0, z: 0 }; };   // the wrist/wear-point world pos
    var hitTest = opts.hitTest || function () { return null; };                         // → aimed target world pos or null
    var onEffect = opts.onEffect || function () {};                                     // shoot/grab/miss/catapult side effects
    var range = (addon.verb && addon.verb.params && addon.verb.params.range) || 300;

    var state = 'idle', arm = null, grabbedPoint = null, t = 0, last = Date.now();

    function buildArm() {
      if (!T || !scene || arm) return;
      arm = new T.Group(); arm.name = 'hand-rig-arm';
      var seg = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 1, 6), new T.MeshBasicMaterial({ color: 0xffcc66, transparent: true, opacity: 0.8 }));
      seg.position.z = -0.5; arm.add(seg);
      var head = new T.Mesh(new T.SphereGeometry(0.03, 8, 8), new T.MeshBasicMaterial({ color: 0x7fffd4 }));
      head.position.z = -1; arm.add(head);
      scene.add(arm);
    }
    function placeArm() {
      if (!arm) return;
      var a = getAnchor();
      arm.position.set(a.x, a.y, a.z);
      var ext = armExtension(state, t);
      arm.scale.z = 1 + ext * (range * 0.02);   // extend the gizmo along -z (a stand-in for the real claw mesh)
    }

    function fire() {
      if (state !== 'idle') return;
      state = 'fired'; t = 0; buildArm(); onEffect('shoot', {});
    }
    function release() {
      if (state === 'grabbed') {
        var v = Hands.catapult(getAnchor(), grabbedPoint, addon.verb.params);
        onEffect('catapult', { velocity: v, anchor: grabbedPoint });   // consumer: reparentBlend(player → grabbedPoint) + apply v
        grabbedPoint = null; state = 'idle'; t = 0;
      } else if (state === 'fired') {
        state = 'retracting'; t = 0; onEffect('miss', {});
      }
    }
    function tick() {
      var now = Date.now(); var dt = (now - last) / 1000; last = now; t += dt;
      if (state === 'fired') {
        var target = hitTest();
        if (target) {
          var g = Hands.grapple(getAnchor(), target, { range: range });
          if (g.reachable) { state = 'grabbed'; grabbedPoint = target; onEffect('grab', { point: target }); }
          else { state = 'retracting'; t = 0; onEffect('miss', {}); }
        } else if (armExtension(state, t) >= 1) {
          state = 'retracting'; t = 0; onEffect('miss', {});
        }
      } else if (state === 'retracting' && armExtension(state, t) <= 0) {
        state = 'idle';
      } else if (state === 'grabbed') {
        onEffect('hold', { point: grabbedPoint });
      }
      placeArm();
    }

    root.__handRig = { fire: fire, release: release, tick: tick, state: function () { return state; }, arm: function () { return arm; }, grabbed: function () { return grabbedPoint; } };
    return root.__handRig;
  };

  root.Dreamfield1HandRig = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(armExtension('idle', 5), 0, 'idle = no extension');
    assert.strictEqual(armExtension('fired', 0.5), 0.5);
    assert.strictEqual(armExtension('fired', 9), 1, 'clamped at full extension');
    assert.strictEqual(armExtension('retracting', 0.25), 0.75, 'retracts 1→0');
    assert.strictEqual(armExtension('grabbed', 1), 1, 'grabbed holds the arm out');
    // resolveNodes: find the structural parts in a loaded scene graph
    var sc = { name: 'elbow', children: [
      { name: 'lights_ball_hand', children: [] },
      { name: 'claw_a', children: [] },
      { name: 'claw_b', children: [] }
    ] };
    var rn = resolveNodes(sc, { root: 'elbow', head: 'lights_ball_hand', claws: ['claw_a', 'claw_b'] });
    assert.ok(rn.root && rn.root.name === 'elbow', 'finds the pivot');
    assert.ok(rn.head && rn.head.name === 'lights_ball_hand', 'finds the beacon');
    assert.strictEqual(rn.claws.length, 2, 'finds both claws');
    assert.strictEqual(resolveNodes(null, {}).root, null, 'null scene → nulls');
    console.log('🟢 dreamfield1-hand-rig PASS — arm fires/retracts/holds, resolveNodes finds root/head/claws in a loaded GLB');
  }
})(typeof window !== 'undefined' ? window : globalThis);
