/* env-layers.js — the Skydome Layer Compositor v1 (plan 59). A LAYER STACK on the dome: up to 4 equirect
 * layers (base + 3 overlays), each an image / 32-bit HDRI / video, blended in-shader (Hydra modes:
 * normal/add/multiply/screen/difference) with per-layer opacity, yaw rotation, and — the epic part —
 * AUDIO-REACTIVITY: a Web-Audio AnalyserNode reads the room (mic) or a media element, and per-layer `react`
 * makes opacity + rotation PULSE to the bass. Plus a master fade-to-black + timed crossfades (transitions).
 * MP-shared via serialize()/applyRemote() so the whole table sees one dome mix — a shared VJ session.
 * Reuses THREE r128 globals + RGBELoader. Extensible to gl-transitions / screenshare / Web-MIDI (plan 59).
 *
 * Pure helpers blendId / clampMix / lerp / bassOf are node-testable: `node env-layers.js`.
 */
(function (root) {
  'use strict';

  var BLENDS = ['normal', 'add', 'multiply', 'screen', 'difference'];
  var MAX = 4;
  function blendId(name) { var i = BLENDS.indexOf(String(name)); return i < 0 ? 0 : i; }
  function blendName(id) { return BLENDS[(id | 0)] || 'normal'; }
  function clampMix(v) { v = +v; if (v !== v) return 0; return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t) { return a + (b - a) * clampMix(t); }
  // average of the low-frequency bins (1..4) as a 0..1 bass level — the beat driver
  function bassOf(freq) { if (!freq || !freq.length) return 0; var n = Math.min(4, freq.length - 1), s = 0, i; for (i = 1; i <= n; i++) s += freq[i]; return (s / n) / 255; }

  var API = { BLENDS: BLENDS, MAX: MAX, blendId: blendId, blendName: blendName, clampMix: clampMix, lerp: lerp, bassOf: bassOf };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(blendId('screen'), 3);
      assert.strictEqual(blendId('nope'), 0);
      assert.strictEqual(blendName(2), 'multiply');
      assert.strictEqual(clampMix(1.7), 1);
      assert.strictEqual(clampMix(-3), 0);
      assert.strictEqual(lerp(0, 10, 0.5), 5);
      assert.strictEqual(bassOf([0, 255, 255, 255, 255]), 1);
      assert.strictEqual(bassOf([]), 0);
      assert.ok(Math.abs(bassOf([0, 128, 128, 128, 128]) - 0.5019) < 0.01);
      console.log('env-layers v1 self-test: 9/9 OK');
    }
    return;
  }

  // per-layer blocks unrolled (WebGL1: sampler indices must be constant)
  var FRAG = [
    'uniform sampler2D uTex0,uTex1,uTex2,uTex3;',
    'uniform float uOp[4]; uniform float uBl[4]; uniform float uRot[4]; uniform float uReact[4]; uniform float uOn[4];',
    'uniform float uBeat; uniform float uFade;',
    'varying vec2 vUv;',
    'vec3 bl(vec3 b, vec3 t, float m){',
    '  if(m<0.5) return t;',
    '  else if(m<1.5) return min(b+t, vec3(1.0));',
    '  else if(m<2.5) return b*t;',
    '  else if(m<3.5) return vec3(1.0)-(vec3(1.0)-b)*(vec3(1.0)-t);',
    '  else return abs(b-t);',
    '}',
    'void main(){',
    '  float b0 = 1.0 + uReact[0]*uBeat;',
    '  vec3 col = texture2D(uTex0, vec2(fract(vUv.x + uRot[0] + uReact[0]*uBeat*0.05), vUv.y)).rgb;',
    '  if(uOn[1]>0.5){ vec3 t=texture2D(uTex1, vec2(fract(vUv.x+uRot[1]+uReact[1]*uBeat*0.05),vUv.y)).rgb; col=mix(col, bl(col,t,uBl[1]), clamp(uOp[1]*(1.0+uReact[1]*uBeat),0.0,1.0)); }',
    '  if(uOn[2]>0.5){ vec3 t=texture2D(uTex2, vec2(fract(vUv.x+uRot[2]+uReact[2]*uBeat*0.05),vUv.y)).rgb; col=mix(col, bl(col,t,uBl[2]), clamp(uOp[2]*(1.0+uReact[2]*uBeat),0.0,1.0)); }',
    '  if(uOn[3]>0.5){ vec3 t=texture2D(uTex3, vec2(fract(vUv.x+uRot[3]+uReact[3]*uBeat*0.05),vUv.y)).rgb; col=mix(col, bl(col,t,uBl[3]), clamp(uOp[3]*(1.0+uReact[3]*uBeat),0.0,1.0)); }',
    '  gl_FragColor = vec4(col * uFade, 1.0);',
    '}'
  ].join('\n');
  var VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

  function gradTex(THREE, a, b) {
    var c = document.createElement('canvas'); c.width = 8; c.height = 256; var x = c.getContext('2d');
    var g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 8, 256);
    return new THREE.CanvasTexture(c);
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var scene = opts.scene, renderer = opts.renderer, toast = opts.toast || function () {};
    if (!scene) return null;
    var uni = {
      uTex0: { value: gradTex(THREE, '#0a0f1a', '#1a2340') }, uTex1: { value: null }, uTex2: { value: null }, uTex3: { value: null },
      uOp: { value: [1, 0, 0, 0] }, uBl: { value: [0, 0, 0, 0] }, uRot: { value: [0, 0, 0, 0] }, uReact: { value: [0, 0, 0, 0] }, uOn: { value: [1, 0, 0, 0] },
      uBeat: { value: 0 }, uFade: { value: 1 }
    };
    var mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), mat);
    dome.renderOrder = -1; scene.add(dome);
    var urls = ['', '', '', ''], fades = [null, null, null, null], vids = [null, null, null, null];
    var analyser = null, freq = null, actx = null;

    function texKey(i) { return ['uTex0', 'uTex1', 'uTex2', 'uTex3'][i]; }
    function loadEquirect(url, cb) {
      if (!url) return cb && cb(null);
      var lower = String(url).toLowerCase();
      if (/\.hdr$/.test(lower) && THREE.RGBELoader) new THREE.RGBELoader().load(url, function (t) { t.mapping = THREE.EquirectangularReflectionMapping; cb(t); }, undefined, function () { cb(null); });
      else if (/\.(mp4|webm|mov)$/.test(lower)) { var v = document.createElement('video'); v.src = url; v.loop = true; v.muted = true; v.crossOrigin = 'anonymous'; v.playsInline = true; v.play().catch(function () {}); var vt = new THREE.VideoTexture(v); cb(vt); return v; }
      else new THREE.TextureLoader().load(url, function (t) { cb(t); }, undefined, function () { cb(null); });
    }
    function setLayer(i, p) {
      i = i | 0; if (i < 0 || i >= MAX) return; p = p || {};
      if (p.url !== undefined) { urls[i] = p.url || ''; var vid = loadEquirect(p.url, function (t) { uni[texKey(i)].value = t; uni.uOn.value[i] = (i === 0 || t) ? 1 : 0; }); vids[i] = vid || null; }
      if (p.opacity !== undefined) uni.uOp.value[i] = clampMix(p.opacity);
      if (p.blend !== undefined) uni.uBl.value[i] = blendId(p.blend);
      if (p.rotation !== undefined) uni.uRot.value[i] = (+p.rotation || 0) / 360;
      if (p.react !== undefined) uni.uReact.value[i] = Math.max(0, Math.min(3, +p.react || 0));
      if (p.on !== undefined) uni.uOn.value[i] = p.on ? 1 : 0;
    }

    var self = {
      dome: dome, MAX: MAX,
      setLayer: setLayer,
      setBase: function (url) { setLayer(0, { url: url }); },
      // back-compat v0 API (overlay = layer 1)
      setOverlay: function (url) { setLayer(1, { url: url, on: 1 }); if (!uni.uOp.value[1]) uni.uOp.value[1] = 1; },
      setOpacity: function (v) { uni.uOp.value[1] = clampMix(v); },
      setBlend: function (name) { uni.uBl.value[1] = blendId(name); },
      setRotation: function (layer, deg) { uni.uRot.value[layer === 'top' ? 1 : (layer | 0)] = (+deg || 0) / 360; },
      setReact: function (i, amt) { uni.uReact.value[i | 0] = Math.max(0, Math.min(3, +amt || 0)); },
      setFade: function (v) { uni.uFade.value = clampMix(v); },
      crossfadeOverlay: function (to, ms) { self.crossfade(1, to, ms); },
      crossfade: function (i, to, ms) { i = i | 0; fades[i] = { from: uni.uOp.value[i], to: clampMix(to), t: 0, dur: Math.max(1, ms || 1200) / 1000 }; uni.uOn.value[i] = 1; },
      // AUDIO-REACTIVE: listen to the room (mic) so the sky dances to whatever's playing
      listenMic: function () {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('🎧 no mic for reactive'); return; }
        navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
          try { actx = actx || (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext || window.webkitAudioContext)(); var src = actx.createMediaStreamSource(stream); analyser = actx.createAnalyser(); analyser.fftSize = 64; freq = new Uint8Array(analyser.frequencyBinCount); src.connect(analyser); toast('🎧 sky is listening — set a layer\'s react'); } catch (e) {}
        }).catch(function () { toast('🎧 mic denied'); });
      },
      listenEl: function (el) { try { actx = actx || (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext || window.webkitAudioContext)(); var src = actx.createMediaElementSource(el); analyser = actx.createAnalyser(); analyser.fftSize = 64; freq = new Uint8Array(analyser.frequencyBinCount); src.connect(analyser); analyser.connect(actx.destination); } catch (e) {} },
      update: function (dt) {
        for (var i = 0; i < MAX; i++) { var f = fades[i]; if (f) { f.t += dt; var k = Math.min(1, f.t / f.dur); uni.uOp.value[i] = lerp(f.from, f.to, k); if (k >= 1) { fades[i] = null; if (uni.uOp.value[i] <= 0.001) uni.uOn.value[i] = 0; } } if (vids[i]) uni[texKey(i)].value && (uni[texKey(i)].value.needsUpdate = true); }
        if (analyser) { analyser.getByteFrequencyData(freq); uni.uBeat.value = uni.uBeat.value * 0.6 + bassOf(freq) * 0.4; }
      },
      serialize: function () { var L = []; for (var i = 0; i < MAX; i++) L.push({ url: urls[i], op: uni.uOp.value[i], blend: blendName(uni.uBl.value[i]), rot: uni.uRot.value[i] * 360, react: uni.uReact.value[i], on: uni.uOn.value[i] }); return { layers: L, fade: uni.uFade.value }; },
      applyRemote: function (s) { if (!s) return; if (s.fade != null) uni.uFade.value = clampMix(s.fade); (s.layers || []).forEach(function (l, i) { if (i >= MAX) return; if (l.url !== undefined && l.url !== urls[i]) setLayer(i, { url: l.url }); uni.uOp.value[i] = clampMix(l.op); uni.uBl.value[i] = blendId(l.blend); uni.uRot.value[i] = (+l.rot || 0) / 360; uni.uReact.value[i] = +l.react || 0; uni.uOn.value[i] = l.on ? 1 : 0; }); },
      setVisible: function (b) { dome.visible = !!b; },
      dispose: function () { try { scene.remove(dome); mat.dispose(); } catch (e) {} }
    };
    return self;
  }

  API.mount = mount;
  root.EnvLayers = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
