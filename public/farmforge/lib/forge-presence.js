/* forge-presence.js — see where every builder is, in real time. A thin presence layer over the
 * proven avatar.js rig (head + halo + name-label + snapshot interpolation) + net.js player-move.
 *
 * Master: "a parented null object on camera as a head — an avatar-like system that evolves with an
 * upload module." This is that seed: each peer's camera pose is broadcast; every other client renders
 * an avatar HEAD at that pose, glided through history (avatar.js buffers ~150ms → game-engine-grade
 * consistency, no jitter/snap). The rig is swap-ready — Avatar.setFace() drops a peer's uploaded
 * image / live webcam onto the head later, same channel.
 *
 *   var pres = ForgePresence.mount(THREE, { scene, getCamera:()=>camera, send:fn, name:()=>'me' });
 *   // in the render loop:            pres.tick(dt);
 *   // on an incoming player-move:    pres.onMove(peerId, peerName, position, rotation);
 *   // on a peer leaving:             pres.remove(peerId);
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') { root.ForgePresence = { mount: function () { return { tick: function () {}, onMove: function () {}, remove: function () {} }; } }; return; }

  function mount(THREE, opts) {
    opts = opts || {};
    var Avatar = root.Avatar;
    var scene = opts.scene, getCam = opts.getCamera || function () { return opts.camera || null; }, send = opts.send || function () {};
    if (!THREE || !scene || !Avatar) return { tick: function () {}, onMove: function () {}, remove: function () {}, count: function () { return 0; } };
    var rigs = {}, lastSend = 0, _lp = new THREE.Vector3(NaN, NaN, NaN), _lry = NaN, seq = 0, myFace = '', texCache = {};

    // load (cache) an image URL as a face texture; a peer's uploaded avatar image or live webcam frame
    function faceTex(url) { if (!texCache[url]) { try { texCache[url] = new THREE.TextureLoader().load(url); } catch (e) { texCache[url] = null; } } return texCache[url]; }

    function onMove(id, name, pos, rot, face) {
      if (!id || !pos) return;
      var r = rigs[id];
      if (!r) { r = rigs[id] = Avatar.makePeer(THREE, scene, id, name || 'builder'); }
      r.tp.set(+pos.x || 0, +pos.y || 0, +pos.z || 0);
      if (rot) { r.tRotY = +rot.y || 0; r.tPitch = Math.max(-0.6, Math.min(0.6, +rot.x || 0)); }
      // avatar face — a peer's uploaded image drops onto their head (Avatar.setFace); '' clears it
      if (typeof face === 'string' && face !== r._face) {
        r._face = face;
        if (face) { var t = faceTex(face); if (t && Avatar.setFace) Avatar.setFace(THREE, r, t); }
        else if (Avatar.clearFace) Avatar.clearFace(r);
      }
    }
    // set MY avatar face (an /uploads/ image URL) — broadcast to peers on the next tick
    function setMyFace(url) { myFace = String(url || ''); lastSend = 0; if (myFace && Avatar.setFace) { /* local self-preview optional */ } }
    // upload an image → my avatar face (the avatar-upload module)
    function uploadFace() {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
      inp.onchange = function () { var f = inp.files && inp.files[0]; if (!f || f.size > 8 * 1024 * 1024) return;
        var rd = new FileReader(); rd.onload = function () {
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: String(rd.result).split(',')[1] }) })
            .then(function (x) { return x.json(); }).then(function (j) { if (j && j.url) setMyFace(j.url); }).catch(function () {}); };
        rd.readAsDataURL(f); };
      inp.click();
    }
    function remove(id) { var r = rigs[id]; if (r) { try { scene.remove(r.g); } catch (e) {} delete rigs[id]; } }
    function clear() { Object.keys(rigs).forEach(remove); }
    function tick(dt) {
      dt = (typeof dt === 'number' && dt > 0 && dt < 0.5) ? dt : 0.016;
      // broadcast MY camera pose — throttled ~12Hz, only when I actually moved (no idle spam)
      var cam = getCam(), now = Date.now();
      if (cam && cam.position && now - lastSend > 80) {
        var p = cam.position, ry = (cam.rotation && cam.rotation.y) || 0;
        if (!(p.distanceTo(_lp) < 0.02) || Math.abs(ry - _lry) > 0.01) {
          lastSend = now; _lp.copy(p); _lry = ry;
          try { send({ type: 'player-move', position: { x: p.x, y: p.y, z: p.z }, rotation: { x: cam.rotation.x, y: ry, z: cam.rotation.z }, seq: ++seq, face: myFace || undefined }); } catch (e) {}
        }
      }
      // glide every peer through its buffered history (avatar.js does the interpolation)
      for (var id in rigs) { try { Avatar.interpPeer(rigs[id], dt); } catch (e) {} }
    }
    var API = { onMove: onMove, remove: remove, clear: clear, tick: tick,
      rigs: function () { return rigs; }, count: function () { return Object.keys(rigs).length; },
      setMyFace: setMyFace, uploadFace: uploadFace, myFace: function () { return myFace; },
      // set a LIVE video (e.g. the devterm webcam stream) as MY face texture directly (no upload)
      faceFromStream: function (stream) { if (!stream) return; try { var v = document.createElement('video'); v.srcObject = stream; v.muted = true; v.play().catch(function () {}); var t = new THREE.VideoTexture(v); myFace = '@stream'; API._localFaceTex = t; } catch (e) {} },
      face: function (id, tex, aspect) { var r = rigs[id]; if (r && Avatar.setFace) Avatar.setFace(THREE, r, tex, aspect); } };   // avatar-upload / webcam-face hook
    root.__forgePresence = API;
    return API;
  }
  root.ForgePresence = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.ForgePresence;
})(typeof window !== 'undefined' ? window : this);
