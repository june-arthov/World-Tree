'use strict';
/* earstone.js — 🔊 SONG keystone 2 (bible /poems/bible/): the EAR-STONE, spatial sound placed
 * in a world with ONE call — the voice.js move for ambient/placed audio. Rides the ONE audio
 * tree (audiobus): panners route through a named bus, so the master mixer governs every stone.
 *
 * An ear-stone is a positioned sound: a URL (loop) or an oscillator tone, wrapped in a WebAudio
 * PannerNode at a world point, with an optional visible pebble. Distance + rolloff make it
 * spatial; the AudioListener (the scape's camera) hears it get louder as you approach.
 *
 *   var ears = Earstone.mount(THREE, { scene, camera:()=>cam, bus:'ambient', toast });
 *   ears.place({ url:'/uploads/x.mp3', p:[x,y,z], ref:2.5, roll:1, vol:.8, pebble:true });
 *   ears.tone({ hz:220, p:[x,y,z], ref:3 });        // a placed drone (no file)
 *   ears.update();   // call in the render loop — keeps the listener at the camera
 *   ears.all()       // the placed stones (for seal/serialize)
 *
 * Autoplay law: WebAudio needs a user gesture; ears.resume() (or audiobus.resume()) on first
 * click. Pure helpers gain/attn are node-testable: `node earstone.js`.
 */
(function (root) {

  // pure: inverse-distance attenuation (the model a PannerNode approximates) — node-testable
  function attn(dist, ref, roll) {
    ref = ref > 0 ? ref : 1; roll = roll >= 0 ? roll : 1; dist = dist > 0 ? dist : 0;
    if (dist <= ref) return 1;
    return ref / (ref + roll * (dist - ref));
  }
  function clampVol(v) { v = +v; if (!(v >= 0)) return 1; return v > 1 ? 1 : v; }

  function mount(THREE, opts) {
    opts = opts || {};
    if (typeof document === 'undefined' || !THREE || !opts.scene) return null;
    var scene = opts.scene, toast = opts.toast || function () {};
    var cameraOf = typeof opts.camera === 'function' ? opts.camera : function () { return opts.camera; };
    var busName = opts.bus || 'ambient';
    var group = new THREE.Group(); group.name = 'earstones'; scene.add(group);
    var stones = [];

    function ctx() { return (root.Audiobus && root.Audiobus.ctx()) || null; }
    function busNode(c) { return (root.Audiobus && root.Audiobus.bus(busName)) || (c && c.destination); }
    function resume() { try { if (root.Audiobus && root.Audiobus.resume) root.Audiobus.resume(); var c = ctx(); if (c && c.state === 'suspended') c.resume(); } catch (e) {} }

    function panner(c, p) {
      var pan = c.createPanner();
      pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse';
      pan.refDistance = 2.5; pan.rolloffFactor = 1; pan.maxDistance = 200;
      try { pan.positionX.value = p[0]; pan.positionY.value = p[1]; pan.positionZ.value = p[2]; }
      catch (e) { pan.setPosition(p[0], p[1], p[2]); }   // older browsers
      return pan;
    }

    // a placed sound from a URL (loops)
    function place(o) {
      o = o || {}; var p = o.p || [0, 1, 0]; var c = ctx();
      var pebble = null;
      if (o.pebble !== false) {
        pebble = new THREE.Mesh(new THREE.IcosahedronGeometry(0.14, 0), new THREE.MeshStandardMaterial({ color: 0x6fd8ff, emissive: 0x1f6f99, emissiveIntensity: 0.6, flatShading: true }));
        pebble.position.set(p[0], p[1], p[2]); pebble.userData.earstone = true; group.add(pebble);
      }
      if (!c) { toast('🔊 audio tree not here — pebble placed, silent'); stones.push({ o: o, pebble: pebble, media: null }); return null; }
      var el = document.createElement('audio');
      el.crossOrigin = 'anonymous'; el.src = o.url; el.loop = o.loop !== false; el.preload = 'auto';
      var src = c.createMediaElementSource(el);
      var g = c.createGain(); g.gain.value = clampVol(o.vol != null ? o.vol : 0.8);
      var pan = panner(c, p);
      if (o.ref != null) pan.refDistance = +o.ref || 2.5;
      if (o.roll != null) pan.rolloffFactor = +o.roll || 1;
      src.connect(g); g.connect(pan); pan.connect(busNode(c));
      resume(); el.play().catch(function () { /* waits for a gesture */ });
      var st = { o: o, pebble: pebble, media: el, gain: g, pan: pan, kind: 'url' };
      stones.push(st); return st;
    }

    // a placed tone (a drone, no file)
    function tone(o) {
      o = o || {}; var p = o.p || [0, 1, 0]; var c = ctx();
      var pebble = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), new THREE.MeshStandardMaterial({ color: 0xffd86a, emissive: 0xd0a04a, emissiveIntensity: 0.7, flatShading: true }));
      pebble.position.set(p[0], p[1], p[2]); pebble.userData.earstone = true; group.add(pebble);
      if (!c) { stones.push({ o: o, pebble: pebble, media: null }); return null; }
      var osc = c.createOscillator(); osc.type = o.wave || 'sine'; osc.frequency.value = +o.hz || 220;
      var g = c.createGain(); g.gain.value = clampVol(o.vol != null ? o.vol : 0.15);
      var pan = panner(c, p); if (o.ref != null) pan.refDistance = +o.ref || 3;
      osc.connect(g); g.connect(pan); pan.connect(busNode(c));
      resume(); try { osc.start(); } catch (e) {}
      var st = { o: o, pebble: pebble, osc: osc, gain: g, pan: pan, kind: 'tone' };
      stones.push(st); return st;
    }

    // keep the WebAudio listener glued to the scape camera (so approaching a stone swells it)
    var _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _f = new THREE.Vector3(), _u = new THREE.Vector3();
    function update() {
      var c = ctx(); var cam = cameraOf(); if (!c || !cam || !c.listener) return;
      cam.getWorldPosition(_p); cam.getWorldQuaternion(_q);
      _f.set(0, 0, -1).applyQuaternion(_q); _u.set(0, 1, 0).applyQuaternion(_q);
      var L = c.listener;
      try {
        if (L.positionX) { L.positionX.value = _p.x; L.positionY.value = _p.y; L.positionZ.value = _p.z;
          L.forwardX.value = _f.x; L.forwardY.value = _f.y; L.forwardZ.value = _f.z; L.upX.value = _u.x; L.upY.value = _u.y; L.upZ.value = _u.z; }
        else { L.setPosition(_p.x, _p.y, _p.z); L.setOrientation(_f.x, _f.y, _f.z, _u.x, _u.y, _u.z); }
      } catch (e) {}
      // gentle pebble shimmer + level pulse for placed tones
      for (var i = 0; i < stones.length; i++) { var s = stones[i]; if (s.pebble) s.pebble.rotation.y += 0.01; }
    }

    function remove(st) { if (!st) return; try { if (st.osc) st.osc.stop(); if (st.media) { st.media.pause(); st.media.src = ''; } if (st.pebble) group.remove(st.pebble); } catch (e) {} var i = stones.indexOf(st); if (i >= 0) stones.splice(i, 1); }
    function clear() { stones.slice().forEach(remove); }
    function all() { return stones.map(function (s) { return { kind: s.kind, o: s.o }; }); }   // for seal/serialize

    return { place: place, tone: tone, update: update, resume: resume, remove: remove, clear: clear, all: all, group: group, count: function () { return stones.length; } };
  }

  var API = { mount: mount, attn: attn };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Earstone = API;

  // self-test: node earstone.js
  if (typeof module !== 'undefined' && typeof require !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.strictEqual(attn(0, 2.5, 1), 1, 'at source = full');
    assert.strictEqual(attn(2.5, 2.5, 1), 1, 'at ref = full');
    assert.ok(attn(7.5, 2.5, 1) > 0.3 && attn(7.5, 2.5, 1) < 0.4, 'inverse falloff past ref');
    assert.ok(attn(100, 2.5, 1) < 0.03, 'far = quiet');
    assert.ok(attn(10, 2.5, 2) < attn(10, 2.5, 1), 'higher rolloff = quieter');
    assert.strictEqual(attn(5, 0, 1) <= 1, true, 'zero ref safe');
    console.log('earstone self-test: 6/6 OK — the stones hear true');
  }
})(typeof window !== 'undefined' ? window : globalThis);
