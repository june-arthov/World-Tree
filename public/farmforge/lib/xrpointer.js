/* xrpointer.js — the universal VR interactor (plan 51 P1). WebXR-standard "target and select": every
 * input source (controller trigger OR hand pinch) gets a LASER from its targetRaySpace + a RETICLE at the
 * hit, HOVER-highlights registered UI meshes, and CLICKS the hovered one on the source's `select` event.
 * ONE code path → controllers and hands both work, no gamepad.buttons required. This is what every headset
 * app does (Meta Home, Babylon, r3f/xr). Reticle/hover are the missing feedback that made our UI feel dead.
 *
 *   var xp = XRPointer.mount(THREE, { renderer, scene, camera, maxDist });
 *   xp.register(mesh, { onSelect, onHover });   // make a mesh clickable
 *   xp.unregister(mesh) · xp.update() (call each frame) · xp.setEnabled(b) · xp.dispose()
 *
 * Pure helpers firstRegistered / laserLen are node-testable: `node xrpointer.js`.
 */
(function (root) {
  'use strict';

  // first intersection whose object (or an ancestor) is in the registered set → {entry, hit} or null
  function firstRegistered(intersects, regOf) {
    for (var i = 0; i < (intersects || []).length; i++) {
      var o = intersects[i].object;
      while (o) { var e = regOf(o); if (e) return { entry: e, hit: intersects[i], target: o }; o = o.parent; }
    }
    return null;
  }
  function laserLen(hitDist, maxDist) { maxDist = maxDist || 5; if (hitDist == null || hitDist < 0) return maxDist; return Math.min(hitDist, maxDist); }
  // near/poke: press when the tip is within `cm`; re-arm only after it leaves past 1.6× (hysteresis)
  function pokeState(distM, wasPoked, cm) { var on = (cm || 4) / 100; if (distM <= on) return true; if (wasPoked && distM > on * 1.6) return false; return wasPoked; }

  // which input is driving RIGHT NOW → { icon, label }. The interactor is universal: the same
  // registered mesh is operable by VR hands, VR controllers, a mouse, or a touch — this just names it.
  function inputMode(presenting, hasHand, isTouch) {
    if (presenting) return hasHand ? { icon: '🖐', label: 'Hands' } : { icon: '🎮', label: 'Controllers' };
    return isTouch ? { icon: '👆', label: 'Touch' } : { icon: '🖱', label: 'Mouse' };
  }
  // pixel (clientX,clientY) within a bounding rect → normalized device coords in [-1,1] (y up)
  function ndcFromEvent(clientX, clientY, rect) {
    var w = rect.width || 1, h = rect.height || 1;
    return { x: ((clientX - rect.left) / w) * 2 - 1, y: -(((clientY - rect.top) / h) * 2 - 1) };
  }
  // a "clean tap/click" (not a drag/orbit): moved < maxPx and released within maxMs
  function isTap(dx, dy, dt, maxPx, maxMs) { return (dx * dx + dy * dy) <= (maxPx || 6) * (maxPx || 6) && dt <= (maxMs || 500); }

  if (typeof document === 'undefined') {
    var API0 = { firstRegistered: firstRegistered, laserLen: laserLen, pokeState: pokeState, inputMode: inputMode, ndcFromEvent: ndcFromEvent, isTap: isTap };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var reg = { a: 1 };
      var r = firstRegistered([{ object: { id: 'x' } }, { object: { id: 'a' } }], function (o) { return reg[o.id]; });
      assert.ok(r && r.target.id === 'a');
      assert.strictEqual(firstRegistered([{ object: { id: 'z' } }], function () { return null; }), null);
      // ancestor walk: child of a registered parent counts
      var parent = { id: 'a' }; var child = { id: 'c', parent: parent };
      var r2 = firstRegistered([{ object: child }], function (o) { return reg[o.id]; });
      assert.ok(r2 && r2.entry === 1);
      assert.strictEqual(laserLen(2, 5), 2);
      assert.strictEqual(laserLen(9, 5), 5);
      assert.strictEqual(laserLen(null, 5), 5);
      // poke: press within 4cm; stays pressed until it leaves past 6.4cm (hysteresis)
      assert.strictEqual(pokeState(0.03, false, 4), true);
      assert.strictEqual(pokeState(0.05, true, 4), true);    // in the dead-band → holds
      assert.strictEqual(pokeState(0.08, true, 4), false);   // past 1.6× → releases
      assert.strictEqual(pokeState(0.08, false, 4), false);
      // universal input classifier
      assert.strictEqual(inputMode(true, true, false).label, 'Hands');
      assert.strictEqual(inputMode(true, false, false).label, 'Controllers');
      assert.strictEqual(inputMode(false, false, true).label, 'Touch');
      assert.strictEqual(inputMode(false, false, false).label, 'Mouse');
      // NDC: center → (0,0); top-left → (-1, 1); bottom-right → (1, -1)
      var rect = { left: 0, top: 0, width: 200, height: 100 };
      var c = ndcFromEvent(100, 50, rect); assert.ok(Math.abs(c.x) < 1e-9 && Math.abs(c.y) < 1e-9, 'ndc center');
      var tl = ndcFromEvent(0, 0, rect); assert.ok(Math.abs(tl.x + 1) < 1e-9 && Math.abs(tl.y - 1) < 1e-9, 'ndc top-left');
      var br = ndcFromEvent(200, 100, rect); assert.ok(Math.abs(br.x - 1) < 1e-9 && Math.abs(br.y + 1) < 1e-9, 'ndc bottom-right');
      // tap vs drag
      assert.ok(isTap(2, 2, 120, 6, 500), 'small quick = tap');
      assert.ok(!isTap(40, 0, 120, 6, 500), 'far move = drag');
      assert.ok(!isTap(1, 1, 900, 6, 500), 'slow = not tap');
      console.log('xrpointer self-test: 17/17 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    var renderer = opts.renderer, scene = opts.scene, camGet = opts.camera || function () { return null; };
    if (!THREE || !renderer || !scene) return null;
    var maxDist = opts.maxDist || 5;
    var entries = [];                       // { mesh, onSelect, onHover, hovered }
    var regMap = {};                        // mesh.uuid -> entry
    function regOf(o) { return o && regMap[o.uuid]; }
    var enabled = true;

    var raycaster = new THREE.Raycaster(); raycaster.far = maxDist;
    var tmpM = new THREE.Matrix4(), tipV = new THREE.Vector3(), worldV = new THREE.Vector3();
    var pointers = [];                      // per-source { ctrl, laser, reticle, hover, pickTarget }
    var POKE_CM = opts.pokeCm || 4;
    // "pick" = laser-select ANY object in a group (not just registered UI). setPick(getObjects, onPick)
    // → in VR the laser also targets scene objects and fires onPick(hitObject) on select. Flatscreen
    // pick is opt-in (pickFlat) so it never fights a scape's own mouse-select.
    var pickGet = null, pickCb = null, pickFlat = false;
    function setPick(getObjs, cb, flat) { pickGet = getObjs || null; pickCb = cb || null; pickFlat = !!flat; }
    // the tip to poke with: the index fingertip (hands) or the controller position
    function getTip(i) {
      try { var h = renderer.xr.getHand && renderer.xr.getHand(i); if (h && h.joints) { var j = h.joints['index-finger-tip']; if (j && j.getWorldPosition) { j.getWorldPosition(tipV); if (tipV.lengthSq() > 1e-6) return tipV; } } } catch (e) {}
      var c = pointers[i] && pointers[i].ctrl; if (c) { c.getWorldPosition(tipV); return tipV; } return null;
    }
    function pulse(i) { try { var s = renderer.xr.getSession && renderer.xr.getSession(); var src = s && s.inputSources[i]; var act = src && src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0]; if (act && act.pulse) act.pulse(0.4, 25); } catch (e) {} }

    function makeLaser() {
      var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      var m = new THREE.LineBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.8, depthTest: false });
      var line = new THREE.Line(g, m); line.name = 'xrp-laser'; line.renderOrder = 20; return line;
    }
    function makeReticle() {
      var ring = new THREE.Mesh(new THREE.RingGeometry(0.012, 0.02, 20),
        new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.9, depthTest: false, side: THREE.DoubleSide }));
      ring.name = 'xrp-reticle'; ring.visible = false; ring.renderOrder = 21; scene.add(ring); return ring;
    }

    for (var i = 0; i < 2; i++) {
      (function (i) {
        var ctrl = renderer.xr.getController(i);   // target-ray space (controller trigger AND hand pinch)
        var laser = makeLaser(); laser.scale.z = maxDist; ctrl.add(laser);
        var reticle = makeReticle();
        var p = { ctrl: ctrl, laser: laser, reticle: reticle, hover: null, pickTarget: null };
        pointers.push(p);
        ctrl.addEventListener('select', function () {           // trigger OR pinch → click hovered UI, else pick a scene object
          if (!enabled) return;
          if (p.hover) { try { if (p.hover.onSelect) p.hover.onSelect(p.hover.mesh); } catch (e) {} }
          else if (p.pickTarget && pickCb) { try { pickCb(p.pickTarget); } catch (e) {} pulse(pointers.indexOf(p)); }
        });
      })(i);
    }

    function setHover(entry, on) {
      if (!entry || entry.hovered === on) return; entry.hovered = on;
      if (entry.onHover) { try { entry.onHover(on, entry.mesh); } catch (e) {} return; }
      // default feedback: gentle scale (works for panels/buttons without a custom handler)
      try { entry.mesh.scale.setScalar(on ? (entry._base * 1.12) : entry._base); } catch (e) {}
    }
    function labelOf(mesh) { return (mesh && (mesh.name || (mesh.userData && mesh.userData.label))) || ''; }

    // ── flatscreen (mouse/touch) — the SAME registered meshes, operable without a headset. This is
    //    what makes the interactor UNIVERSAL: register(mesh) once → VR controller, VR hand-pinch,
    //    desktop mouse, and mobile touch all drive it through one code path. ──
    var domEl = opts.domElement || renderer.domElement || null;
    var flatOn = opts.flatscreen !== false && !!domEl;
    var fsNdc = { x: 0, y: 0 }, fsInside = false, isTouch = false, fsHover = null;
    var downX = 0, downY = 0, downT = 0;
    function fsRaycast() {
      var cam = camGet(); if (!cam) return null;
      raycaster.setFromCamera(fsNdc, cam);
      return firstRegistered(raycaster.intersectObjects(entries.map(function (e) { return e.mesh; }), true), regOf);
    }
    function onMove(ev) {
      isTouch = (ev.pointerType === 'touch');
      var n = ndcFromEvent(ev.clientX, ev.clientY, domEl.getBoundingClientRect());
      fsNdc.x = n.x; fsNdc.y = n.y; fsInside = true;
    }
    function onLeave() { fsInside = false; }
    function onDown(ev) { downX = ev.clientX; downY = ev.clientY; downT = ev.timeStamp || 0; }
    function onUp(ev) {
      if (!enabled || !flatOn || (renderer.xr && renderer.xr.isPresenting)) return;
      if (!isTap(ev.clientX - downX, ev.clientY - downY, (ev.timeStamp || 0) - downT)) return;   // a drag/orbit, not a click
      var n = ndcFromEvent(ev.clientX, ev.clientY, domEl.getBoundingClientRect());
      fsNdc.x = n.x; fsNdc.y = n.y;
      var found = fsRaycast();
      if (found && found.entry && found.entry.onSelect) {
        try { found.entry.onSelect(found.entry.mesh); } catch (e) {}
        ev.preventDefault();   // only swallow the event when it actually hit a registered target (orbit/select unaffected otherwise)
      } else if (pickFlat && pickGet && pickCb) {   // opt-in flatscreen object pick (off by default so it can't fight a scape's own mouse-select)
        var cam = camGet();
        if (cam) { raycaster.setFromCamera(fsNdc, cam); var ph = raycaster.intersectObjects(pickGet() || [], true); if (ph.length) { try { pickCb(ph[0].object); } catch (e) {} } }
      }
    }
    if (flatOn) {
      domEl.addEventListener('pointermove', onMove, { passive: true });
      domEl.addEventListener('pointerleave', onLeave, { passive: true });
      domEl.addEventListener('pointerdown', onDown, { passive: true });
      domEl.addEventListener('pointerup', onUp);
    }

    // ── 2D HUD — a compact pill naming the live input mode + the hovered target. Themed to match
    //    the dark UI; pointer-events:none so it never eats clicks. Toggle via setHUD(false). ──
    var hud = null, hudMode = null, hudTarget = null, hudVisible = (opts.hud !== false);
    if (opts.hud !== false && typeof document !== 'undefined' && document.body) {
      hud = document.createElement('div'); hud.className = 'xrp-hud';
      hud.style.cssText = 'position:fixed;left:50%;bottom:14px;transform:translateX(-50%);z-index:40;' +
        'display:flex;gap:8px;align-items:center;padding:5px 12px;border-radius:999px;pointer-events:none;' +
        'background:rgba(13,17,23,.82);border:1px solid #30363d;color:#e6edf3;font:12px/1.2 system-ui,sans-serif;' +
        'box-shadow:0 2px 12px rgba(0,0,0,.4);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);opacity:0;transition:opacity .25s';
      hud.innerHTML = '<span class="xrp-hud-mode"></span><span class="xrp-hud-target" style="opacity:.7"></span>';
      document.body.appendChild(hud);
      hudMode = hud.querySelector('.xrp-hud-mode'); hudTarget = hud.querySelector('.xrp-hud-target');
    }
    function updateHUD(presenting, hasHand, hoverLabel) {
      if (!hud) return;
      var m = inputMode(presenting, hasHand, isTouch);
      hudMode.textContent = m.icon + ' ' + m.label;
      hudTarget.textContent = hoverLabel ? ('→ ' + hoverLabel) : '';
      hud.style.opacity = hudVisible ? '1' : '0';
    }

    function updateVR() {
      var vrLabel = null;
      for (var i = 0; i < pointers.length; i++) {
        var p = pointers[i];
        if (!enabled) { p.laser.visible = false; p.reticle.visible = false; if (p.hover) { setHover(p.hover, false); p.hover = null; } continue; }
        p.laser.visible = true;
        tmpM.identity().extractRotation(p.ctrl.matrixWorld);
        raycaster.ray.origin.setFromMatrixPosition(p.ctrl.matrixWorld);
        raycaster.ray.direction.set(0, 0, -1).applyMatrix4(tmpM);
        var meshes = entries.map(function (e) { return e.mesh; });
        var hits = raycaster.intersectObjects(meshes, true);
        var found = firstRegistered(hits, regOf);
        var newHover = found ? found.entry : null;
        if (p.hover && p.hover !== newHover) setHover(p.hover, false);
        if (newHover) { setHover(newHover, true); vrLabel = labelOf(newHover.mesh); }
        p.hover = newHover; p.pickTarget = null;
        var d = maxDist, hitPoint = found ? found.hit.point : null;
        if (found) { d = found.hit.distance; }
        else if (pickGet) {                                     // no UI under the laser → target a scene object
          var ph = raycaster.intersectObjects(pickGet() || [], true);
          if (ph.length) { p.pickTarget = ph[0].object; d = ph[0].distance; hitPoint = ph[0].point; if (vrLabel == null) vrLabel = labelOf(p.pickTarget); }
        }
        p.laser.scale.z = laserLen(d, maxDist);
        if (hitPoint) { p.reticle.visible = true; p.reticle.position.copy(hitPoint); var cam = camGet(); if (cam) p.reticle.lookAt(cam.getWorldPosition(new THREE.Vector3())); }
        else p.reticle.visible = false;

        // near/poke: press a registered mesh when the tip comes within POKE_CM of it
        var tip = getTip(i);
        if (tip) {
          for (var k = 0; k < entries.length; k++) {
            var e2 = entries[k]; if (!e2.mesh.visible && e2.mesh.parent && !e2.mesh.parent.visible) continue;
            e2.mesh.getWorldPosition(worldV);
            var was = !!e2._poked, now = pokeState(tip.distanceTo(worldV), was, POKE_CM);
            if (now && !was) { try { if (e2.onSelect) e2.onSelect(e2.mesh); } catch (x) {} pulse(i); }
            e2._poked = now;
          }
        }
      }
      return vrLabel;
    }

    function updateFlat() {
      for (var i = 0; i < pointers.length; i++) { var p = pointers[i]; p.laser.visible = false; p.reticle.visible = false; if (p.hover) { setHover(p.hover, false); p.hover = null; } }
      var label = null;
      if (enabled && flatOn && fsInside) {
        var found = fsRaycast(), nh = found ? found.entry : null;
        if (fsHover && fsHover !== nh) setHover(fsHover, false);
        if (nh) { setHover(nh, true); label = labelOf(nh.mesh); }
        fsHover = nh;
        if (domEl) domEl.style.cursor = nh ? 'pointer' : '';
      } else if (fsHover) { setHover(fsHover, false); fsHover = null; if (domEl) domEl.style.cursor = ''; }
      return label;
    }

    function update() {
      var presenting = !!(renderer.xr && renderer.xr.isPresenting);
      var hoverLabel = presenting ? updateVR() : updateFlat();
      var hasHand = false;
      try { var s = renderer.xr.getSession && renderer.xr.getSession(); if (s) for (var i = 0; i < s.inputSources.length; i++) if (s.inputSources[i].hand) hasHand = true; } catch (e) {}
      updateHUD(presenting, hasHand, hoverLabel);
    }

    function register(mesh, o) {
      if (!mesh) return; o = o || {};
      var entry = { mesh: mesh, onSelect: o.onSelect, onHover: o.onHover, hovered: false, _base: (mesh.scale && mesh.scale.x) || 1 };
      entries.push(entry); regMap[mesh.uuid] = entry; return entry;
    }
    function unregister(mesh) { if (!mesh) return; delete regMap[mesh.uuid]; for (var i = entries.length - 1; i >= 0; i--) if (entries[i].mesh === mesh) entries.splice(i, 1); }
    function setEnabled(b) { enabled = !!b; }
    function setHUD(b) { hudVisible = !!b; }
    function dispose() {
      for (var i = 0; i < pointers.length; i++) { try { pointers[i].ctrl.remove(pointers[i].laser); scene.remove(pointers[i].reticle); } catch (e) {} }
      if (flatOn) { try { domEl.removeEventListener('pointermove', onMove); domEl.removeEventListener('pointerleave', onLeave); domEl.removeEventListener('pointerdown', onDown); domEl.removeEventListener('pointerup', onUp); domEl.style.cursor = ''; } catch (e) {} }
      if (hud && hud.parentNode) { try { hud.parentNode.removeChild(hud); } catch (e) {} }
      entries = []; regMap = {};
    }

    return { register: register, unregister: unregister, setPick: setPick, update: update, setEnabled: setEnabled, setHUD: setHUD, dispose: dispose, firstRegistered: firstRegistered, laserLen: laserLen };
  }

  var API = { mount: mount, firstRegistered: firstRegistered, laserLen: laserLen, pokeState: pokeState, inputMode: inputMode, ndcFromEvent: ndcFromEvent, isTap: isTap };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.XRPointer = API;
})(typeof window !== 'undefined' ? window : globalThis);
