/* forge-presence.js — see where every builder is, in real time, AND see their VR hands + where they
 * point. A thin presence layer over the proven avatar.js rig (head + halo + name-label + snapshot
 * interpolation + 2 spectral-hand pools) + net.js player-move.
 *
 * Master: "the most amazing multiplayer VR system ever … compose dreamballs together." This is the
 * presence half: each builder broadcasts their WORLD head pose and, in VR, their two hand positions +
 * laser-ray directions; every other client renders that builder's head billboard, glowing hands, and
 * a laser beam showing exactly where they're pointing — so collaborative building feels alive.
 * Avatar.setFace() still drops an uploaded image / live webcam onto the head.
 *
 *   var pres = ForgePresence.mount(THREE, { scene, getCamera:()=>camera, renderer, send:fn });
 *   pres.tick(dt);                                        // in the render loop
 *   pres.onMove(peerId, peerName, position, rotation, face, xr);   // on an incoming player-move
 *   pres.remove(peerId);                                  // on a peer leaving
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') { root.ForgePresence = { mount: function () { return { tick: function () {}, onMove: function () {}, remove: function () {} }; } }; return; }

  function mount(THREE, opts) {
    opts = opts || {};
    var Avatar = root.Avatar;
    var scene = opts.scene, getCam = opts.getCamera || function () { return opts.camera || null; }, send = opts.send || function () {};
    var renderer = opts.renderer || null;
    if (!THREE || !scene || !Avatar) return { tick: function () {}, onMove: function () {}, remove: function () {}, count: function () { return 0; } };
    var rigs = {}, lastSend = 0, lastBeat = 0, _lp = new THREE.Vector3(NaN, NaN, NaN), _lry = NaN, seq = 0, myFace = '', texCache = {}, _shipScene = null;
    // scratch — WORLD transforms (robust to the VR dolly reparenting the camera) + hand/ray sampling
    var _wp = new THREE.Vector3(), _wq = new THREE.Quaternion(), _we = new THREE.Euler(0, 0, 0, 'YXZ');
    var _hp = new THREE.Vector3(), _hm = new THREE.Matrix4(), _hd = new THREE.Vector3(), _zN = new THREE.Vector3(0, 0, -1);

    function faceTex(url) { if (!texCache[url]) { try { texCache[url] = new THREE.TextureLoader().load(url); } catch (e) { texCache[url] = null; } } return texCache[url]; }
    function makeRay() {
      var g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]);
      var l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.6, depthTest: false }));
      l.visible = false; l.renderOrder = 19; scene.add(l); return l;
    }

    function onMove(id, name, pos, rot, face, xr) {
      if (!id || !pos) return;
      var r = rigs[id];
      if (!r) { r = rigs[id] = Avatar.makePeer(THREE, scene, id, name || 'builder'); r._rays = [makeRay(), makeRay()];
        if (_shipScene) Avatar.setShip(THREE, r, _shipScene); }   // a late joiner wears the ship too
      r.tp.set(+pos.x || 0, +pos.y || 0, +pos.z || 0);
      if (rot) { r.tRotY = +rot.y || 0; r.tPitch = Math.max(-0.6, Math.min(0.6, +rot.x || 0)); }
      // VR: peer hands (Avatar renders the hand pools from r.th) + laser-ray directions (we draw them)
      if (xr) {
        if (xr.h) r.th = xr.h;
        r._tr = xr.r || null;
        if (typeof xr.p === 'number') r.tPitch = Math.max(-0.6, Math.min(0.6, xr.p));
      }
      // avatar face — a peer's uploaded image drops onto their head (Avatar.setFace); '' clears it
      if (typeof face === 'string' && face !== r._face) {
        r._face = face;
        if (face) { var t = faceTex(face); if (t && Avatar.setFace) Avatar.setFace(THREE, r, t); }
        else if (Avatar.clearFace) Avatar.clearFace(r);
      }
    }
    // set MY avatar face (an /uploads/ image URL) — broadcast to peers on the next tick
    function setMyFace(url) { myFace = String(url || ''); lastSend = 0; }
    // ── the avatar IS the miniship (Phase 2) ────────────────────────────────────────────────────
    // Load a miniship GLB once and wear it on EVERY peer rig (present + future). The ship is shared
    // across peers (one GLTF scene, parented into each rig's group) — cheap, and each peer's pose
    // still drives their own group. A peer without a ship (or before it loads) stays the light-orb.
    function setShip(url) {
      url = String(url || '').trim();
      if (!url) { _shipScene = null; Object.keys(rigs).forEach(function (id) { Avatar.clearShip(rigs[id]); }); return; }
      if (!root.GLTFLoader) return;
      var L = new root.GLTFLoader();
      L.load(url, function (gltf) {
        _shipScene = gltf.scene;
        Object.keys(rigs).forEach(function (id) { Avatar.setShip(THREE, rigs[id], _shipScene); });
      }, undefined, function () { /* ship failed to load — peers stay orbs */ });
    }
    function uploadFace() {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f || f.size > 8 * 1024 * 1024) return;
        var rd = new FileReader(); rd.onload = function () {
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: String(rd.result).split(',')[1] }) })
            .then(function (x) { return x.json(); }).then(function (j) { if (j && j.url) setMyFace(j.url); }).catch(function () {}); };
        rd.readAsDataURL(f); };
      inp.click();
    }
    function remove(id) { var r = rigs[id]; if (r) { try { scene.remove(r.g); if (r._rays) r._rays.forEach(function (l) { scene.remove(l); }); } catch (e) {} delete rigs[id]; } }
    function clear() { Object.keys(rigs).forEach(remove); }

    // draw a peer's laser beam: from their (interpolated) hand, along the ray direction they sent
    function renderRays(r) {
      if (!r._rays) return;
      for (var i = 0; i < 2; i++) {
        var line = r._rays[i], dir = r._tr && r._tr[i], hand = r.th && r.th[i] && r.th[i][0];
        if (line && dir && hand) {
          line.visible = true;
          line.position.set(r.g.position.x + hand[0], r.g.position.y + hand[1] + 0.1, r.g.position.z + hand[2]);
          _hd.set(dir[0], dir[1], dir[2]);
          if (_hd.lengthSq() > 1e-6) line.quaternion.setFromUnitVectors(_zN, _hd.normalize());
          line.scale.z = 2.5;
        } else if (line) { line.visible = false; }
      }
    }

    function tick(dt) {
      dt = (typeof dt === 'number' && dt > 0 && dt < 0.5) ? dt : 0.016;
      var cam = getCam(), now = Date.now();
      if (cam && now - lastSend > 80) {
        cam.getWorldPosition(_wp); cam.getWorldQuaternion(_wq); _we.setFromQuaternion(_wq, 'YXZ');
        var presenting = !!(renderer && renderer.xr && renderer.xr.isPresenting);
        // in VR hands move even when the head doesn't → stream every tick; on flatscreen, moved-only —
        // PLUS a ~1s HEARTBEAT even when stationary, so a builder who joins after you (or who just
        // wasn't looking) still receives your pose and spawns your avatar. Without this, two people
        // standing still were invisible to each other.
        var moved = !(_wp.distanceTo(_lp) < 0.02) || Math.abs(_we.y - _lry) > 0.01;
        var heartbeat = (now - lastBeat > 1000);
        if (presenting || moved || heartbeat) {
          if (heartbeat) lastBeat = now;
          lastSend = now; _lp.copy(_wp); _lry = _we.y;
          var xr = null;
          if (presenting && renderer.xr.getController) {
            xr = { p: _we.x, h: [null, null], r: [null, null] };
            for (var i = 0; i < 2; i++) {
              var c = renderer.xr.getController(i);
              if (c) {
                c.getWorldPosition(_hp);
                xr.h[i] = [[+(_hp.x - _wp.x).toFixed(3), +(_hp.y - _wp.y).toFixed(3), +(_hp.z - _wp.z).toFixed(3)]];
                _hm.identity().extractRotation(c.matrixWorld); _hd.set(0, 0, -1).applyMatrix4(_hm).normalize();
                xr.r[i] = [+_hd.x.toFixed(3), +_hd.y.toFixed(3), +_hd.z.toFixed(3)];
              }
            }
          }
          try { send({ type: 'player-move', position: { x: _wp.x, y: _wp.y, z: _wp.z }, rotation: { x: _we.x, y: _we.y, z: _we.z }, seq: ++seq, face: myFace || undefined, xr: xr || undefined }); } catch (e) {}
        }
      }
      for (var id in rigs) { var r = rigs[id]; try { Avatar.interpPeer(r, dt); renderRays(r); } catch (e) {} }
    }

    var API = { onMove: onMove, remove: remove, clear: clear, tick: tick,
      rigs: function () { return rigs; }, count: function () { return Object.keys(rigs).length; },
      setMyFace: setMyFace, uploadFace: uploadFace, myFace: function () { return myFace; },
      setShip: setShip,
      faceFromStream: function (stream) { if (!stream) return; try { var v = document.createElement('video'); v.srcObject = stream; v.muted = true; v.play().catch(function () {}); var t = new THREE.VideoTexture(v); myFace = '@stream'; API._localFaceTex = t; } catch (e) {} },
      face: function (id, tex, aspect) { var r = rigs[id]; if (r && Avatar.setFace) Avatar.setFace(THREE, r, tex, aspect); } };
    root.__forgePresence = API;
    return API;
  }
  root.ForgePresence = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ForgePresence;
})(typeof window !== 'undefined' ? window : this);
