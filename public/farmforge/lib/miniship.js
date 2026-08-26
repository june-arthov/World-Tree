/* miniship.js — the miniship/helmet as a presence body (Phase 2: the avatar IS the miniship).
 *
 * Loads a miniship GLB and resolves its AUTHORED anchors from the node names master wrote in
 * Blender — SEAT / EYES / CANOPY / GLASFACE / SCREENFACE / thrust / face — so three existing
 * systems can adopt the ship without any of them inventing a second rig:
 *
 *   - avatar.js      → the ship is the peer's body (instead of the light-orb cylinder+sphere)
 *   - mediapanel.js  → the inner SCREENFACE is the media surface (screen-share / streamed URL)
 *   - camera-rig.js  → the SEAT/EYES become the pilot's viewpoint (the camera-placement layer)
 *
 * The pure core (resolveAnchors / screenMesh / facingFrom) operates on a PLAIN {name, position}
 * node list — no THREE — so it is node-testable exactly like shell-rig.js's rig(json). The browser
 * mount() walks the loaded THREE scene into that plain list, then hands it to the pure core.
 *
 *   var ms = Miniship.mount(THREE, { scene, url, onReady });
 *   ms.anchors.seat / .eyes / .canopy / .screen / .thrust / .face   (THREE.Object3D or null)
 *   ms.screen()   → the inner screen mesh, ready for a mediapanel VideoTexture
 *   ms.facing()   → normalized forward vector (inferred from face-minus-thrust) or null
 *
 * Node self-test: `node public/farmforge/lib/miniship.js`
 */
(function (root) {
  'use strict';

  // The same vocabulary shell-rig.js speaks, matched case-insensitively on word-ish boundaries so
  // "back_boosters_L" matches thrust but "seated_figure" does not match seat. Kept in sync with
  // server/services/shell-rig.js VOCAB — one authoring vocabulary, two readers (server JSON + client scene).
  var VOCAB = {
    seat:   [/\bseat\b/i, /\bcockpit\b/i, /\bpilot\b/i, /\bchair\b/i],
    eyes:   [/\beyes?\b/i, /\bcamera\b/i, /\bviewpoint\b/i],
    door:   [/\bdoor\b/i, /\bhatch\b/i, /\bairlock\b/i, /\bentry\b/i],
    canopy: [/\bglas?face\b/i, /\bcanopy\b/i, /\bwindshield\b/i, /\bscreenface\b/i],
    socket: [/\bsockets?\b/i, /\bport\b/i, /\bmount\b/i],
    thrust: [/booster/i, /thrust/i, /\bengine\b/i, /\bnozzle\b/i, /\bexhaust\b/i],
    face:   [/\bface\b/i, /\btophead\b/i, /\bhead\b/i, /\bnose\b/i, /\bmouth\b/i, /\blip\b/i],
  };

  function classify(name) {
    // Normalize underscores to spaces before matching: master's Blender names use BOTH
    // "inner SCREENFACE" (space) and "inner_SCREENFACE" (underscore) across uploads, and \b does
    // not treat _ as a word boundary — so the underscore form silently failed to match screenface.
    var n = String(name || '').replace(/_/g, ' ');
    var hits = [];
    for (var role in VOCAB) if (VOCAB[role].some(function (p) { return p.test(n); })) hits.push(role);
    return hits;
  }

  // ── pure: resolve anchors from a plain node list ──────────────────────────────────────────────
  // nodes: [{ name, position:[x,y,z] }]. Returns { seat, eyes, canopy, screen, thrust, face } each
  // a { name, position } or null. `screen` is the INNER screen specifically (SCREENFACE), falling
  // back to the canopy (GLASFACE) when no inner screen is authored — the media surface.
  function resolveAnchors(nodes) {
    nodes = Array.isArray(nodes) ? nodes : [];
    var byRole = {};
    nodes.forEach(function (n) {
      if (!n || !n.name) return;
      classify(n.name).forEach(function (role) {
        (byRole[role] = byRole[role] || []).push(n);
      });
    });
    function centroid(list) {
      if (!list || !list.length) return null;
      var s = [0, 0, 0];
      list.forEach(function (n) { var p = n.position || [0, 0, 0]; s[0] += p[0]; s[1] += p[1]; s[2] += p[2]; });
      return { name: list[0].name, position: [s[0] / list.length, s[1] / list.length, s[2] / list.length] };
    }
    // the inner screen: an explicit SCREENFACE wins; else the canopy (GLASFACE) is the surface
    var screenface = (byRole.canopy || []).filter(function (n) { return /screen/i.test(n.name); });
    var screen = screenface.length ? centroid(screenface) : centroid(byRole.canopy);
    return {
      seat: centroid(byRole.seat),
      eyes: centroid(byRole.eyes),
      canopy: centroid(byRole.canopy),
      screen: screen,
      thrust: centroid(byRole.thrust),
      face: centroid(byRole.face),
    };
  }

  // ── pure: the inner screen mesh name (the mediapanel target) ──────────────────────────────────
  // Returns the node name to attach a media surface to, or null. Prefers an explicit inner screen
  // (SCREENFACE) over the canopy, so a ship with both gets the inner one.
  function screenMesh(nodes) {
    var a = resolveAnchors(nodes);
    return a.screen ? a.screen.name : null;
  }

  // ── pure: forward vector from face-minus-thrust, or null when it cannot be inferred ──────────
  // Same rule as shell-rig.js: thrust sits behind, face sits ahead; the vector between them points
  // forward. Only claimed when BOTH ends exist and are far enough apart to be meaningful.
  function facingFrom(thrust, face) {
    if (!thrust || !face) return null;
    var v = [face.position[0] - thrust.position[0], face.position[1] - thrust.position[1], face.position[2] - thrust.position[2]];
    var l = Math.hypot(v[0], v[1], v[2]);
    if (l <= 1e-4) return null;
    return [v[0] / l, v[1] / l, v[2] / l];
  }

  // ── browser: walk a loaded THREE scene into a plain node list, then resolve ──────────────────
  function mount(THREE, opts) {
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene;
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    var group = new THREE.Group(); group.name = 'miniship'; scene.add(group);
    var anchors = { seat: null, eyes: null, canopy: null, screen: null, thrust: null, face: null };
    var _facing = null;

    function walk() {
      var nodes = [];
      group.traverse(function (o) {
        if (!o.name) return;
        var p = new THREE.Vector3(); o.getWorldPosition(p);
        nodes.push({ name: o.name, position: [p.x, p.y, p.z] });
      });
      var a = resolveAnchors(nodes);
      function find(name) { var o = null; group.traverse(function (x) { if (!o && x.name === name) o = x; }); return o; }
      anchors.seat = a.seat ? find(a.seat.name) : null;
      anchors.eyes = a.eyes ? find(a.eyes.name) : null;
      anchors.canopy = a.canopy ? find(a.canopy.name) : null;
      anchors.screen = a.screen ? find(a.screen.name) : null;
      anchors.thrust = a.thrust ? find(a.thrust.name) : null;
      anchors.face = a.face ? find(a.face.name) : null;
      _facing = facingFrom(a.thrust, a.face);
    }

    function load(url, onReady) {
      if (!root.GLTFLoader && !opts.loader) { if (onReady) onReady(new Error('no GLTFLoader')); return; }
      var L = opts.loader || new root.GLTFLoader();
      L.load(url, function (gltf) {
        group.add(gltf.scene);
        walk();
        if (onReady) onReady(null, anchors);
      }, undefined, function (err) { if (onReady) onReady(err); });
    }

    return {
      group: group,
      anchors: anchors,
      screen: function () { return anchors.screen; },
      facing: function () { return _facing; },
      load: load,
      resolve: function () { walk(); return anchors; },
    };
  }

  var API = { mount: mount, resolveAnchors: resolveAnchors, screenMesh: screenMesh, facingFrom: facingFrom, VOCAB: VOCAB };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Miniship = API;

  // ── self-test (node): `node public/farmforge/lib/miniship.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');

    // anchors resolve from the author's own node names
    var a = resolveAnchors([
      { name: 'SEAT', position: [0, 0, 0] },
      { name: 'EYES', position: [0, 0.02, 0] },
      { name: 'GLASFACE', position: [0, 0.03, 0.1] },
      { name: 'inner_SCREENFACE', position: [0, 0.03, 0.05] },
      { name: 'back_boosters_L', position: [0, 0, -1] },
      { name: 'tophead', position: [0, 0, 1] },
    ]);
    assert.ok(a.seat, 'SEAT resolves');
    assert.deepStrictEqual(a.seat.position, [0, 0, 0]);
    assert.ok(a.eyes, 'EYES resolves');
    assert.ok(a.thrust, 'back_boosters_L is thrust');
    assert.ok(a.face, 'tophead is face');

    // the inner screen wins over the canopy
    assert.strictEqual(a.screen.name, 'inner_SCREENFACE', 'an explicit inner screen beats the canopy');
    assert.strictEqual(screenMesh([{ name: 'GLASFACE', position: [0, 0, 0] }]), 'GLASFACE', 'no inner screen -> canopy is the surface');
    assert.strictEqual(screenMesh([{ name: 'BODY', position: [0, 0, 0] }]), null, 'no screen at all -> null');

    // facing is inferred from face-minus-thrust, pointing away from the engines
    var f = facingFrom({ position: [0, 0, -1] }, { position: [0, 0, 1] });
    assert.ok(f && f[2] > 0.9, 'forward points from thrust toward face (+Z)');
    assert.strictEqual(facingFrom(null, { position: [0, 0, 1] }), null, 'no thrust -> no facing');
    assert.strictEqual(facingFrom({ position: [0, 0, 0] }, { position: [0, 0, 0] }), null, 'coincident -> no facing (not a guess)');

    // vocabulary matches on word boundaries, not substrings
    assert.ok(classify('back_boosters_L').indexOf('thrust') >= 0, 'back_boosters_L is thrust');
    assert.ok(classify('SEAT.001').indexOf('seat') >= 0, 'SEAT.001 is a seat');
    assert.ok(classify('seated_figure').indexOf('seat') < 0, 'seated_figure is NOT a seat');

    console.log('miniship self-test: PASS — anchors resolve from authored names, inner screen beats canopy, facing inferred not guessed');
  }
})(typeof window !== 'undefined' ? window : globalThis);
