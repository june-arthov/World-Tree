/* dreamfield1-ship.js — procedural miniship for Somnio8.
 * Peer-visible craft + local cockpit attachment + third-person chase.
 * Designed for r128 vanilla, no modules, no build step.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _scene, _cam, _ship, _mode = 'first';   // 'first' | 'chase' | 'orbit'
  var _smoothPos = null, _smoothQuat = null, _orbit = { yaw: 0, pitch: 0.25, dist: 2.8 };
  var _lastT = 0, _blendSpd = 4;

  /* ═══ SOMNIO8 PALETTE ═══ */
  var PAL = {
    hull: 0x1a1a2e,      // deep void
    accent: 0x00d4ff,    // cyan glow
    cockpit: 0x0a1628,   // dark canopy
    glass: 0x88ddff,     // transmissive
    engine: 0xff3366,      // magenta thrust
    stripe: 0xffd700       // gold accent
  };

  /* ═══ PEER SHIP (what others see) ═══ */
  function createPeerShip(THREE, name, opts) {
    opts = opts || {};
    var T = THREE;
    var g = new T.Group();

    // main hull — sleek tapered body
    var hullGeo = new T.CylinderGeometry(.12, .22, .9, 10);
    var hullMat = new T.MeshStandardMaterial({ color: opts.hull || PAL.hull, metalness: .7, roughness: .3, flatShading: true });
    var hull = new T.Mesh(hullGeo, hullMat);
    hull.rotation.x = Math.PI / 2;
    g.add(hull);

    // nose cone
    var noseGeo = new T.ConeGeometry(.12, .35, 10);
    var nose = new T.Mesh(noseGeo, hullMat);
    nose.rotation.x = -Math.PI / 2;
    nose.position.z = .62;
    g.add(nose);

    // cockpit dome
    var domeGeo = new T.SphereGeometry(.13, 12, 12, 0, Math.PI * 2, 0, Math.PI / 2.2);
    var domeMat = new T.MeshPhysicalMaterial({
      color: opts.glass || PAL.glass, transparent: true, opacity: .35, metalness: .9, roughness: .05,
      transmission: .6, thickness: .5, clearcoat: 1, clearcoatRoughness: .05
    });
    var dome = new T.Mesh(domeGeo, domeMat);
    dome.position.set(0, .08, .15);
    g.add(dome);

    // wing fins (swept delta)
    var finShape = new T.Shape();
    finShape.moveTo(0, 0); finShape.lineTo(.55, -.15); finShape.lineTo(.35, -.45); finShape.lineTo(0, -.35);
    var finGeo = new T.ExtrudeGeometry(finShape, { depth: .02, bevelEnabled: false });
    var finMat = new T.MeshStandardMaterial({ color: opts.hull || PAL.hull, metalness: .6, roughness: .35, flatShading: true });
    var finL = new T.Mesh(finGeo, finMat);
    finL.position.set(.15, -.05, -.1);
    finL.rotation.set(.1, .15, 0);
    g.add(finL);
    var finR = finL.clone();
    finR.position.set(-.15, -.05, -.1);
    finR.rotation.set(.1, -.15, 0);
    finR.scale.x = -1;
    g.add(finR);

    // vertical stabilizer
    var tailShape = new T.Shape();
    tailShape.moveTo(0, 0); tailShape.lineTo(.22, -.35); tailShape.lineTo(0, -.55); tailShape.lineTo(-.22, -.35);
    var tailGeo = new T.ExtrudeGeometry(tailShape, { depth: .02, bevelEnabled: false });
    var tail = new T.Mesh(tailGeo, finMat);
    tail.position.set(0, .08, -.35);
    tail.rotation.x = -.1;
    g.add(tail);

    // twin engines
    var engGeo = new T.CylinderGeometry(.06, .09, .25, 8);
    var engMat = new T.MeshStandardMaterial({ color: 0x222222, metalness: .8, roughness: .4 });
    var engL = new T.Mesh(engGeo, engMat);
    engL.rotation.x = Math.PI / 2;
    engL.position.set(.18, 0, -.52);
    g.add(engL);
    var engR = engL.clone();
    engR.position.set(-.18, 0, -.52);
    g.add(engR);

    // engine glow rings
    var glowGeo = new T.TorusGeometry(.065, .015, 8, 16);
    var glowMat = new T.MeshBasicMaterial({ color: opts.engine || PAL.engine, transparent: true, opacity: .9, blending: T.AdditiveBlending });
    var glowL = new T.Mesh(glowGeo, glowMat);
    glowL.position.set(.18, 0, -.64);
    g.add(glowL);
    var glowR = glowL.clone();
    glowR.position.set(-.18, 0, -.64);
    g.add(glowR);

    // engine core light
    var engLight = new T.PointLight(opts.engine || PAL.engine, .8, 3, 2);
    engLight.position.set(0, 0, -.7);
    g.add(engLight);

    // antenna spike
    var antGeo = new T.CylinderGeometry(.005, .008, .35, 4);
    var antMat = new T.MeshStandardMaterial({ color: 0x999999, metalness: .9, roughness: .2 });
    var ant = new T.Mesh(antGeo, antMat);
    ant.position.set(0, .28, -.15);
    g.add(ant);

    // antenna tip glow
    var tipGeo = new T.SphereGeometry(.02, 6, 6);
    var tipMat = new T.MeshBasicMaterial({ color: opts.accent || PAL.accent, transparent: true, opacity: .7, blending: T.AdditiveBlending });
    var tip = new T.Mesh(tipGeo, tipMat);
    tip.position.set(0, .46, -.15);
    g.add(tip);

    // running lights (nav)
    var navGeo = new T.SphereGeometry(.015, 6, 6);
    var navGreen = new T.MeshBasicMaterial({ color: 0x00ff66, blending: T.AdditiveBlending });
    var navRed = new T.MeshBasicMaterial({ color: 0xff0044, blending: T.AdditiveBlending });
    var nL = new T.Mesh(navGeo, navGreen); nL.position.set(.22, .05, -.1); g.add(nL);
    var nR = new T.Mesh(navGeo, navRed); nR.position.set(-.22, .05, -.1); g.add(nR);

    // gold accent stripe
    var stripeGeo = new T.TorusGeometry(.225, .008, 6, 24);
    var stripeMat = new T.MeshBasicMaterial({ color: opts.stripe || PAL.stripe });
    var stripe = new T.Mesh(stripeGeo, stripeMat);
    stripe.rotation.x = Math.PI / 2;
    stripe.position.z = .05;
    g.add(stripe);

    // name label sprite
    var lcv = document.createElement('canvas'); lcv.width = 512; lcv.height = 96;
    var lc = lcv.getContext('2d');
    var accentCss = opts.accent ? ('#' + new T.Color(opts.accent).getHexString()) : '#00d4ff';
    lc.fillStyle = 'rgba(8,14,26,.78)'; lc.beginPath(); lc.roundRect(0, 0, 512, 96, 12); lc.fill();
    lc.strokeStyle = accentCss; lc.lineWidth = 2;
    lc.beginPath(); lc.roundRect(0, 0, 512, 96, 12); lc.stroke();
    lc.fillStyle = accentCss; lc.font = 'bold 34px system-ui'; lc.textAlign = 'center'; lc.textBaseline = 'middle';
    lc.fillText(String(name || 'voyager').slice(0, 20), 256, 48);
    var label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(lcv), transparent: true, depthTest: false }));
    label.scale.set(2.2, .42, 1); label.position.set(0, .7, 0); g.add(label);

    // halo
    var haloGeo = new T.SphereGeometry(.55, 12, 12);
    var haloMat = new T.MeshBasicMaterial({ color: opts.accent || PAL.accent, transparent: true, opacity: .08, blending: T.AdditiveBlending });
    var halo = new T.Mesh(haloGeo, haloMat);
    g.add(halo);

    g.userData.isShip = true;
    g.userData.shipName = name || 'voyager';
    return g;
  }

  /* ═══ MATH ═══ */
  function lerpVec3(out, a, b, t) { out.x = a.x + (b.x - a.x) * t; out.y = a.y + (b.y - a.y) * t; out.z = a.z + (b.z - a.z) * t; return out; }
  function slerpQuat(out, a, b, t) { out.copy(a).slerp(b, t); return out; }
  function shortAngle(d) { while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }

  /* ═══ LOCAL MOUNT — first + chase + orbit ═══ */
  function mountLocal(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE;
    if (!_scene || !_cam || !_T) return null;

    _ship = createPeerShip(_T, opts.name || 'Somnio8', opts.palette);
    _scene.add(_ship);
    _smoothPos = new _T.Vector3().copy(_cam.position);
    _smoothQuat = new _T.Quaternion().copy(_cam.quaternion);

    var mouseDown = false, mx = 0, my = 0;
    addEventListener('mousedown', function (e) { if (e.button === 2 && _mode === 'orbit') { mouseDown = true; mx = e.clientX; my = e.clientY; e.preventDefault(); } });
    addEventListener('mousemove', function (e) {
      if (!mouseDown || _mode !== 'orbit') return;
      var dx = (e.clientX - mx) * 0.005, dy = (e.clientY - my) * 0.005;
      _orbit.yaw -= dx; _orbit.pitch = Math.max(-0.4, Math.min(1.0, _orbit.pitch + dy));
      mx = e.clientX; my = e.clientY;
    });
    addEventListener('mouseup', function () { mouseDown = false; });
    addEventListener('contextmenu', function (e) { if (_mode === 'orbit') e.preventDefault(); });

    addEventListener('keydown', function (e) {
      if (e.key.toLowerCase() === 'v' && !e.repeat) toggle();
      if (_mode === 'orbit') {
        if (e.key === 'q' || e.key === 'Q') _orbit.dist = Math.max(1.5, _orbit.dist - 0.3);
        if (e.key === 'e' || e.key === 'E') _orbit.dist = Math.min(8.0, _orbit.dist + 0.3);
      }
    });

    function setMode(m) {
      _mode = m;
      if (_ship) {
        if (m === 'first') _ship.visible = false;
        else {
          _ship.visible = true;
          _ship.traverse(function (o) {
            if (o.material && o.material.map && o.scale && o.scale.y < .5) o.visible = (m === 'orbit');
          });
        }
      }
      toast(m === 'first' ? '◈ cockpit view' : m === 'chase' ? '◈ chase camera' : '◈ orbit camera — drag to rotate · Q/E zoom');
    }

    function toggle() { setMode(_mode === 'first' ? 'chase' : _mode === 'chase' ? 'orbit' : 'first'); }

    function tick(dt) {
      if (!_ship || !_cam) return;
      var t = Math.min(1, dt * _blendSpd);

      if (_mode === 'first') {
        // ship follows camera with strong lag (smooth trail for engine effects)
        lerpVec3(_smoothPos, _smoothPos, _cam.position, t);
        slerpQuat(_smoothQuat, _smoothQuat, _cam.quaternion, t);
        _ship.position.copy(_smoothPos);
        _ship.quaternion.copy(_smoothQuat);
        _ship.visible = false;
        return;
      }

      // CHASE MODE: camera leads, ship follows, camera then pulled back
      if (_mode === 'chase') {
        // step 1: smooth ship toward camera position (ship trails the camera)
        lerpVec3(_smoothPos, _smoothPos, _cam.position, t * 0.35);
        slerpQuat(_smoothQuat, _smoothQuat, _cam.quaternion, t * 0.4);
        _ship.position.copy(_smoothPos);
        _ship.quaternion.copy(_smoothQuat);

        // step 2: compute chase camera offset (behind and above ship)
        var fwd = new _T.Vector3(0, 0, -1).applyQuaternion(_smoothQuat);
        var up = new _T.Vector3(0, 1, 0);
        var right = new _T.Vector3().crossVectors(up, fwd).normalize();
        var trueUp = new _T.Vector3().crossVectors(fwd, right).normalize();
        var chaseOffset = new _T.Vector3()
          .addScaledVector(fwd, -2.0)
          .addScaledVector(trueUp, 0.6)
          .addScaledVector(right, 0.0);
        var chasePos = _smoothPos.clone().add(chaseOffset);
        var lookAt = _smoothPos.clone().add(fwd.clone().multiplyScalar(4));

        // step 3: gently pull camera toward chase position (creates momentum)
        lerpVec3(_cam.position, _cam.position, chasePos, t * 0.15);
        _cam.lookAt(lookAt);
        return;
      }

      // ORBIT MODE: camera orbits around ship at fixed distance
      if (_mode === 'orbit') {
        // ship stays at smoothed position (where you last were)
        lerpVec3(_smoothPos, _smoothPos, _cam.position, t * 0.08);
        slerpQuat(_smoothQuat, _smoothQuat, _cam.quaternion, t * 0.15);
        _ship.position.copy(_smoothPos);
        _ship.quaternion.copy(_smoothQuat);

        var cy = Math.cos(_orbit.pitch), sy = Math.sin(_orbit.pitch);
        var cx = Math.cos(_orbit.yaw), sx = Math.sin(_orbit.yaw);
        var ox = sx * cy * _orbit.dist;
        var oy = sy * _orbit.dist;
        var oz = cx * cy * _orbit.dist;
        var orbitPos = _smoothPos.clone().add(new _T.Vector3(ox, oy, oz));
        lerpVec3(_cam.position, _cam.position, orbitPos, t * 2.5);
        _cam.lookAt(_smoothPos);
      }
    }

    return { ship: _ship, tick: tick, setMode: setMode, toggle: toggle, getMode: function () { return _mode; } };
  }

  /* ═══ PEER SHIP RENDERER (used by crew.js) ═══ */
  function getPeerShip(THREE, name, palette) {
    return createPeerShip(THREE, name, palette);
  }

  root.Dreamfield1Ship = {
    createPeerShip: createPeerShip,
    mountLocal: mountLocal,
    getPeerShip: getPeerShip,
    palette: PAL
  };
})(typeof window !== 'undefined' ? window : globalThis);
