// dreamfield1-honeypot11.js — honeypot 11, the lure ship: load + occupy + sovereign interior.
//
// The honeypot 11 (scene a69a9c61, a sculpted brass horn with eyes) is the test vessel for the
// three-camera embodiment. This bridge loads its GLB into the field, fits it by bounding box,
// places it in a low honeypot orbit, and lets the player BOARD it — the head-rig's playerRoot is
// parented to an interior anchor, so the ship owns the camera. Then the three cameras are the
// three ways to inhabit it:
//   camera 1  first-person eyes (the ship's 'eys')
//   camera 2  orbit / exterior (forge selection view)
//   camera 3  interior — opens the SOVEREIGN CORE (SovereignCore.open)
//
// Non-obliterating: reads the live GLB + head-rig, edits nothing, boots only when the field is up.
(function (root) {
  'use strict';

  var _T = null, _scene = null, _cam = null, _R = 100;
  var _ship = null;
  var _tries = 0;
  var SCENE_GLB = '/scenes/a69a9c61/scene.glb';

  // pure — the fit scale factor for a hull of bounding-size sz (node-testable)
  function fitScale(sz, R) {
    R = R || 100;
    var target = Math.max(10, Math.min(30, R * 0.3));   // ~10–30 field units
    var s = Math.max(sz.x || 0, sz.y || 0, sz.z || 0) || 1;
    return target / s;
  }

  function loadGLB(cb) {
    if (!_T || !_T.GLTFLoader) { cb(new Error('GLTFLoader missing')); return; }
    var loader = new _T.GLTFLoader();
    if (root.MeshoptDecoder) { try { loader.setMeshoptDecoder(root.MeshoptDecoder); } catch (e) {} }
    loader.load(SCENE_GLB, function (gltf) { cb(null, gltf.scene); }, undefined, function (e) { cb(e); });
  }

  function place(ship) {
    var box = new _T.Box3().setFromObject(ship);
    var sz = box.getSize(new _T.Vector3());
    var k = fitScale(sz, _R);
    ship.scale.setScalar(k);
    var c = box.getCenter(new _T.Vector3()).multiplyScalar(k);
    ship.position.sub(c);
    // low honeypot orbit: a lure just above the surface, on the equatorial ring
    var alt = 4;                                   // field units above the surface
    ship.position.set(_R + alt, 0, 0);
    ship.userData = ship.userData || {};
    ship.userData.honeypot = true;
    ship.userData.scene = 'a69a9c61';
    ship.name = 'honeypot11';
    return ship;
  }

  function board() {
    if (!_ship || !root.__headRig || !root.__headRig.getRig) return false;
    var rig = root.__headRig.getRig();
    if (!rig || !rig.playerRoot) return false;
    var anchor = new _T.Object3D();
    anchor.position.set(0, 1.5, 0);                 // the pilot seat inside the hull
    _ship.add(anchor);
    anchor.attach(rig.playerRoot);
    rig.playerRoot.position.set(0, 0, 0);
    rig.playerRoot.quaternion.set(0, 0, 0, 1);
    root.__aboardXela = true;                       // reuse the "ship owns the camera" flag
    root.__onionCamOverride = true;
    if (root.__sovereignCore) root.__sovereignCore.open(root.__me || null);
    if (root.__headRig && root.__headRig.setMode) { try { root.__headRig.setMode('interior'); } catch (e) {} }
    return true;
  }

  function mount(opts) {
    opts = opts || {};
    _T = opts.THREE; _scene = opts.scene; _cam = opts.camera;
    _R = opts.earthRadius || 100;
    if (!_T || !_scene) return null;
    loadGLB(function (err, ship) {
      if (err || !ship) { console.warn('[honeypot11] load failed', err && err.message); return; }
      place(ship);
      _scene.add(ship);
      _ship = ship;
      console.log('[honeypot11] hull loaded + placed — board() to occupy');
    });
    return { board: board, getShip: function () { return _ship; } };
  }

  root.Dreamfield1Honeypot11 = { mount: mount, fitScale: fitScale };

  // auto-boot when the field is ready (matches the field-tool pattern)
  (function boot() {
    if (root.THREE && root.__earthRoot && root.__dfCam) {
      if (!root.__honeypot11) {
        root.__honeypot11 = mount({ THREE: root.THREE, scene: root.__earthRoot || root.__dfScene, camera: root.__dfCam });
      }
    } else if (++_tries < 240) setTimeout(boot, 500);
  })();

  // self-test (node)
  if (typeof require !== 'undefined' && require.main === module) {
    var s1 = fitScale({ x: 100, y: 100, z: 100 }, 100);   // target 30 / 100
    var s2 = fitScale({ x: 1, y: 1, z: 1 }, 100);         // target 30 / 1 → clamped 30
    var s3 = fitScale({ x: 0, y: 0, z: 0 }, 100);         // zero → 30 (clamped)
    var ok = (Math.abs(s1 - 0.3) < 1e-9) && (s2 === 30) && (s3 === 30);
    console.log(ok ? '🟢 honeypot11 PASS — fitScale ' + s1.toFixed(3) + ' / ' + s2 + ' / ' + s3 : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
