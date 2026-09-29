/* dreamfield1-claw-hand.js — Phase A render: wear claw1 (scene 36566435) as a grappler.
 *
 * The pure core (verbs, mirror, grapple physics, state machine) lives in dreamfield1-hands.js and
 * is fully node-tested. THIS is the browser half — the piece that was owed: load the claw GLB,
 * resolve its real parts (elbow = pivot, lights_ball_hand = beacon, laser_pointer = grappler finger,
 * forearm = segment), and mount the grapple loop on the living hand. The rig's arm gizmo is a
 * stand-in; the loaded claw replaces it, driven by the same fire → grab → catapult state machine.
 *
 *   Dreamfield1ClawHand.clawAddon(hand)          -> the grounded manifest (real node names)
 *   Dreamfield1ClawHand.mount(THREE, opts)       -> load GLB + mount the rig (async; onReady)
 *     opts: { scene, hand, scale, getAnchor, hitTest, onEffect, onReady }
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-claw-hand.js`
 */
(function (root) {
  'use strict';
  var Hands = root.Dreamfield1Hands || (typeof require !== 'undefined' ? require('./dreamfield1-hands') : null);
  var Rig = root.Dreamfield1HandRig || (typeof require !== 'undefined' ? require('./dreamfield1-hand-rig') : null);
  var Spec = root.Dreamfield1SpectralHands || (typeof require !== 'undefined' ? require('./dreamfield1-spectral-hands') : null);

  var CLAW = { sceneId: '36566435', url: '/scenes/36566435/scene.glb' };

  // pure: the claw1 addon manifest, grounded in the REAL node names read from the GLB (not recalled).
  // The "claw" is laser_pointer — the grappler fires a beam, not physical fingers.
  function clawAddon(hand) {
    return Hands.buildHandAddon({
      name: 'claw1', hand: hand === 'L' ? 'L' : 'R', sceneId: CLAW.sceneId,
      mesh: { root: 'elbow', head: 'lights_ball_hand', claws: ['laser_pointer', 'forearm'] },
      verb: { kind: 'grapple', pivot: 'elbow', head: 'lights_ball_hand', params: { range: 300, pull: 3.2, torque: 2.1 } },
    });
  }

  function mount(THREE, opts) {
    if (typeof document === 'undefined') return null;
    opts = opts || {};
    var scene = opts.scene || root.__earthRoot || root.__dfScene;
    if (!THREE || !THREE.GLTFLoader || !scene || !Rig || !Hands) return null;
    var addon = opts.addon || clawAddon(opts.hand || 'R');
    var onReady = opts.onReady || function () {};
    var onEffect = opts.onEffect || function () {};

    var loader = new THREE.GLTFLoader();
    try { if (root.MeshoptDecoder && loader.setMeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) {}
    loader.load(CLAW.url, function (gltf) {
      var parts = Rig.resolveNodes(gltf.scene, addon.mesh);
      if (!parts.root && !parts.head) { onReady(null); return; }
      var claw = gltf.scene;
      claw.name = 'claw1';
      claw.scale.setScalar(opts.scale || 1);
      scene.add(claw);

      // the wear-point: the elbow's world position (the pivot the grapple shoots from)
      function getAnchor() {
        if (opts.getAnchor) return opts.getAnchor();
        if (parts.root && parts.root.getWorldPosition) return parts.root.getWorldPosition(new THREE.Vector3());
        return { x: 0, y: 0, z: 0 };
      }

      var rig = Rig.mount({
        THREE: THREE, scene: scene, addon: addon,
        getAnchor: getAnchor,
        hitTest: opts.hitTest || function () { return null; },
        onEffect: function (kind, data) {
          // consumer animates the real claw (head extend/retract, claw grip) + applies the
          // catapult velocity to the player via compass.reparentBlend. The state machine is the
          // rig's; this is the visual/kinematic hand-off.
          onEffect(kind, data);
        },
      });
      onReady({ rig: rig, parts: parts, claw: claw, addon: addon });
    }, undefined, function () { onReady(null); });

    return addon;   // the manifest returns synchronously; the rig + claw arrive via onReady
  }

  var API = { CLAW: CLAW, clawAddon: clawAddon, mount: mount };
  root.Dreamfield1ClawHand = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;

  // ── self-test (pure only) ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var a = clawAddon('R');
    assert.strictEqual(a.name, 'claw1', 'name set');
    assert.strictEqual(a.sceneId, '36566435', 'scene grounded');
    assert.strictEqual(a.mesh.root, 'elbow', 'pivot = elbow');
    assert.strictEqual(a.mesh.head, 'lights_ball_hand', 'beacon = lights_ball_hand');
    assert.deepStrictEqual(a.mesh.claws, ['laser_pointer', 'forearm'], 'the "claw" is the laser pointer + forearm');
    assert.strictEqual(a.verb.kind, 'grapple', 'verb = grapple');
    assert.strictEqual(a.hand, 'R', 'hand side set');
    var ok = Hands.validateHandAddon(a);
    assert.strictEqual(ok.ok, true, 'a valid addon');
    // mirror keeps the verb, mirrors the part names
    var m = Hands.mirrorManifest(a);
    assert.strictEqual(m.verb.kind, 'grapple', 'mirror keeps the grapple');
    assert.strictEqual(m.hand, 'L', 'mirror flips to the left hand');
    assert.strictEqual(m.mesh.root, 'elbow_L', 'mirror renames the pivot');
    assert.strictEqual(m.mesh.head, 'lights_ball_hand_L', 'mirror renames the beacon');
    console.log('🟢 dreamfield1-claw-hand PASS — claw1 manifest grounded in the real GLB nodes; mirror keeps the grapple');
  }
})(typeof window !== 'undefined' ? window : globalThis);
