/* field-cache.js — 📻⚱ AETHERWAVE P2: MEDIA AS TREASURE (the cache protocol)
 *
 * BURY: a soul picks media (image/audio/splat url from the Golden Thread lane) →
 *   drops it at their position as a CACHE: {id, pos[], kind:'cache', media:{k,url,name},
 *   hint, crest, by}. Emitted via room-object-sync kind 'cache' → the field room's
 *   kinded store REPLAYS it on join (persistence free) and the dig race uses the
 *   DREAM-TRANSFER verb (single-owner arbitration, already proven Keystone-3).
 * DIG: fly the carrier gradient (field-signal.js's B5 strength math — the cache's
 *   stored pos IS the signal origin) → within 8 units the chest manifests →
 *   press G/click → dream-transfer pickup → EXACTLY one winner room-wide; the
 *   loser hears 'the chest closed'. Winner: wallet + deed leaf + FINDER'S HORN
 *   (a room-wide wavecast the server makes on 'taken').
 *
 * Carrier tone: each cache loops a soft B5 tone AT ITS POSITION — spatial, so the
 * strength-falloff is the hunt. WebAudio panner driven from the audio tree.
 *
 * Public: root.FieldCache = { mount, bury(media, hint), handle(msg), list, near() }
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var REACH = 8;            // dig reach (units) — ~509 km at field scale (generous, it's space)
  var C = {
    T: null, scene: null, send: null, getCamera: null, V3: null,
    chests: {},             // id → { group, cache, audio }
    _horns: 0,
  };

  function buildChest(T, cache) {
    var g = new T.Group();
    // the chest: a chamfered octahedron shell (the Dreamball silhouette, faceted)
    var shell = new T.Mesh(new T.OctahedronGeometry(1.1, 0), new T.MeshStandardMaterial({ color: 0xe8d44d, metalness: 0.7, roughness: 0.25, flatShading: true, emissive: 0xa08010, emissiveIntensity: 0.25 }));
    g.add(shell);
    // the seam: a thin ring-box around the equator (opening hint)
    var seam = new T.Mesh(new T.BoxGeometry(2.05, 0.12, 2.05), new T.MeshBasicMaterial({ color: 0x171a1e }));
    g.add(seam);
    // the crest tag: canvas plaque with the crest + name
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 96;
    var c2 = cv.getContext('2d');
    c2.fillStyle = 'rgba(8,10,12,0.9)'; c2.fillRect(0, 0, 256, 96);
    c2.strokeStyle = '#eb9d3f'; c2.lineWidth = 4; c2.strokeRect(3, 3, 250, 90);
    c2.fillStyle = '#eb9d3f'; c2.font = '600 30px monospace'; c2.fillText('⚱ ' + (cache.crest || 'cache'), 16, 40);
    c2.fillStyle = '#9aa0aa'; c2.font = '18px monospace';
    c2.fillText(String(cache.media && cache.media.name || 'media').slice(0, 20), 16, 72);
    var tex = new T.CanvasTexture(cv);
    var tag = new T.Mesh(new T.PlaneGeometry(2.2, 0.825), new T.MeshBasicMaterial({ map: tex, transparent: true }));
    tag.position.y = 1.8;
    g.add(tag);
    g.userData.spin = shell;
    return g;
  }

  /* the carrier tone: soft looping B5 tone, spatial panner at the cache position */
  function attachTone(T, g, cache, audioCtx) {
    if (!audioCtx) return;
    try {
      var o = audioCtx.createOscillator(); o.type = 'sine'; o.frequency.value = 210 + (hashOf(cache.crest || 'c') % 7) * 18;
      var gn = audioCtx.createGain(); gn.gain.value = 0.05;
      var pan = audioCtx.createPanner ? audioCtx.createPanner() : null;
      if (pan) {
        pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 40; pan.maxDistance = 40000; pan.rolloffFactor = 0.4;
        pan.positionX ? (pan.positionX.value = g.position.x, pan.positionY.value = g.position.y, pan.positionZ.value = g.position.z) : pan.setPosition(g.position.x, g.position.y, g.position.z);
        o.connect(gn); gn.connect(pan); pan.connect(audioCtx.destination);
      } else { o.connect(gn); gn.connect(audioCtx.destination); }
      o.start();
      g.userData.tone = { o: o, gn: gn };
    } catch (e) {}
  }
  function hashOf(s) { var h = 7; s = String(s); for (var i = 0; i < s.length; i++) h = ((h * 31 + s.charCodeAt(i)) >>> 0); return h; }

  function addCache(cache) {
    if (!C.T || !C.scene || C.chests[cache.id]) return;
    var T = C.T;
    var g = buildChest(T, cache);
    g.position.set(cache.pos[0], cache.pos[1], cache.pos[2]);
    g.userData.isCache = true; g.userData.cacheId = cache.id;
    (root.__earthRoot || C.scene).add(g);
    C.chests[cache.id] = { group: g, cache: cache };
    attachTone(T, g, cache, root.__aetherCtx && root.__aetherCtx());
  }

  function removeCache(id) {
    var c = C.chests[id]; if (!c) return;
    if (c.group.userData.tone) { try { c.group.userData.tone.o.stop(); } catch (e) {} }
    (root.__earthRoot || C.scene).remove(c.group);
    delete C.chests[id];
  }

  /* ── BURY (public): emit the cache via the room's object-sync lane ── */
  C.bury = function (media, hint) {
    if (!C.send || !C.getCamera) return null;
    var cam = C.getCamera(); if (!cam || !cam.position) return null;
    var cache = {
      id: 'cache-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      kind: 'cache',
      pos: [+cam.position.x.toFixed(2), +cam.position.y.toFixed(2), +cam.position.z.toFixed(2)],
      media: { k: media.k || 'image', url: media.url, name: media.name || 'media' },
      hint: String(hint || '').slice(0, 80),
      crest: 'c' + hashOf(media.name || 'media').toString(36).slice(0, 6),
      by: (function () { try { return JSON.parse(localStorage.getItem('worldtree_avatar') || '{}').displayName || 'dreamer'; } catch (e) { return 'dreamer'; } })(),
      ts: Date.now(),
    };
    C.send({ type: 'room-object-sync', action: 'add', objectData: cache });
    addCache(cache);   // own echo, instant
    return cache;
  };

  /* ── DIG: the pickup race (dream-transfer arbitrates ONE winner) ── */
  C.dig = function () {
    var cam = C.getCamera && C.getCamera(); if (!cam) return null;
    var best = null, bestD = 1e9;
    for (var id in C.chests) {
      var g = C.chests[id].group;
      var d = g.position.distanceTo(cam.position);
      if (d < REACH && d < bestD) { best = id; bestD = d; }
    }
    if (!best) return null;
    C.send({ type: 'dream-transfer', action: 'pickup', id: best });   // server arbitrates
    return best;
  };

  /* ── inbound routing (field-crew calls) ── */
  C.handle = function (d) {
    if (!d) return false;
    if (d.type === 'room-object-sync' && d.objectData && d.objectData.kind === 'cache') {
      if (d.action === 'add') addCache(d.objectData);
      else if (d.action === 'remove') removeCache(d.objectData.id);
      return true;
    }
    if (d.type === 'dream-transfer' && d.action === 'taken') {     // THE FINDER'S HORN (room-wide)
      removeCache(d.id);
      C.horn(d.id, d.owner);
      return true;
    }
    return false;
  };

  /* the horn: room-wide wavecast (text) + a rising chime */
  C.horn = function (cacheId, ownerId) {
    C._horns++;
    var c = root.__aetherCtx && root.__aetherCtx();
    if (c) {
      var t0 = c.currentTime;
      [440, 554, 659, 880].forEach(function (f, k) {
        var o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        var g = c.createGain(); g.gain.setValueAtTime(0.0001, t0 + k * 0.12);
        g.gain.exponentialRampToValueAtTime(0.2, t0 + k * 0.12 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + k * 0.12 + 0.5);
        o.connect(g); g.connect(c.destination); o.start(t0 + k * 0.12); o.stop(t0 + k * 0.12 + 0.55);
      });
    }
    if (window.FieldSignal) window.FieldSignal.handle({ type: 'wavecast', band: 5, name: '⚱ SALVAGE', text: 'a chest was taken — ' + (C.chests[cacheId] ? (C.chests[cacheId].cache.crest || '') : ''), crest: 'horn', pos: [0, 0, 0], ts: Date.now() });
  };

  C.near = function () {
    var cam = C.getCamera && C.getCamera(); if (!cam) return null;
    for (var id in C.chests) if (C.chests[id].group.position.distanceTo(cam.position) < REACH) return id;
    return null;
  };
  C.list = function () { return Object.keys(C.chests); };
  C.count = function () { return Object.keys(C.chests).length; };

  C.mount = function (T, opts) {
    C.T = T; C.V3 = T.Vector3;
    C.scene = opts.scene || root.__dfScene || root.__scene;
    C.send = opts.send || root.__crewSend;
    C.getCamera = opts.getCamera || function () { return root.__dfCam; };
    /* slow spin: every chest's shell rotates (the treasure is alive) */
    (function loop() { requestAnimationFrame(loop); var dt = 0.016; for (var id in C.chests) { var s = C.chests[id].group.userData.spin; if (s) s.rotation.y += dt * 0.6; } })();
    console.log('[field-cache] the salvage lane is open —', C.count(), 'chests known');
    return C;
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  root.FieldCache = C;
})(typeof window !== 'undefined' ? window : this);