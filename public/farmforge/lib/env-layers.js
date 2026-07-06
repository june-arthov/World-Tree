/* env-layers.js — the Skydome Layer Compositor v0 (plan 59). A LAYER STACK on top of env.js: composite a
 * base + an overlay equirect (image / 32-bit HDRI / video) on an inward skydome sphere via a blend shader
 * (Hydra-style modes: normal/add/multiply/screen/difference), with per-layer opacity, yaw rotation, and a
 * timed crossfade (the transition-in/out). MP-shareable via serialize()/applyRemote() so the whole table
 * sees the same mix — a shared VJ dome. Reuses THREE globals (r128) + RGBELoader (like env.js). Extensible
 * to N layers + video/screenshare/stream/gl-transitions/audio-reactive/MIDI (plan 59 build order).
 *
 * Pure helpers blendId / clampMix / lerp are node-testable: `node env-layers.js`.
 */
(function (root) {
  'use strict';

  var BLENDS = ['normal', 'add', 'multiply', 'screen', 'difference'];
  function blendId(name) { var i = BLENDS.indexOf(String(name)); return i < 0 ? 0 : i; }
  function blendName(id) { return BLENDS[(id | 0)] || 'normal'; }
  function clampMix(v) { v = +v; if (v !== v) return 0; return v < 0 ? 0 : (v > 1 ? 1 : v); }
  function lerp(a, b, t) { return a + (b - a) * clampMix(t); }

  var API = { BLENDS: BLENDS, blendId: blendId, blendName: blendName, clampMix: clampMix, lerp: lerp };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(blendId('screen'), 3);
      assert.strictEqual(blendId('nope'), 0);
      assert.strictEqual(blendName(2), 'multiply');
      assert.strictEqual(clampMix(1.7), 1);
      assert.strictEqual(clampMix(-3), 0);
      assert.strictEqual(clampMix('x'), 0);
      assert.strictEqual(lerp(0, 10, 0.5), 5);
      assert.strictEqual(lerp(0, 10, 2), 10);      // clamped
      console.log('env-layers self-test: 8/8 OK');
    }
    return;
  }

  var FRAG = [
    'uniform sampler2D uBase; uniform sampler2D uTop;',
    'uniform float uTopOpacity; uniform float uTopBlend; uniform float uBaseRot; uniform float uTopRot; uniform float uHasTop; uniform float uFade;',
    'varying vec2 vUv;',
    'vec3 bl(vec3 b, vec3 t, float m){',
    '  if(m<0.5) return t;',
    '  else if(m<1.5) return min(b+t, vec3(1.0));',
    '  else if(m<2.5) return b*t;',
    '  else if(m<3.5) return vec3(1.0)-(vec3(1.0)-b)*(vec3(1.0)-t);',
    '  else return abs(b-t);',
    '}',
    'void main(){',
    '  vec3 base = texture2D(uBase, vec2(fract(vUv.x + uBaseRot), vUv.y)).rgb;',
    '  vec3 outc = base;',
    '  if(uHasTop > 0.5){',
    '    vec3 top = texture2D(uTop, vec2(fract(vUv.x + uTopRot), vUv.y)).rgb;',
    '    outc = mix(base, bl(base, top, uTopBlend), clamp(uTopOpacity, 0.0, 1.0));',
    '  }',
    '  gl_FragColor = vec4(outc * uFade, 1.0);',   // uFade = master fade-to-black
    '}'
  ].join('\n');
  var VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';

  function mount(THREE, opts) {
    opts = opts || {};
    var scene = opts.scene, renderer = opts.renderer, toast = opts.toast || function () {};
    if (!scene) return null;
    var uni = {
      uBase: { value: gradTex(THREE, '#0a0f1a', '#1a2340') }, uTop: { value: null },
      uTopOpacity: { value: 0 }, uTopBlend: { value: 0 }, uBaseRot: { value: 0 }, uTopRot: { value: 0 },
      uHasTop: { value: 0 }, uFade: { value: 1 }
    };
    var mat = new THREE.ShaderMaterial({ uniforms: uni, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false });
    var dome = new THREE.Mesh(new THREE.SphereGeometry(500, 48, 32), mat);
    dome.renderOrder = -1; scene.add(dome);
    var fade = { active: false }; // crossfade state

    function gradTex(THREE, a, b) {
      var c = document.createElement('canvas'); c.width = 8; c.height = 256; var x = c.getContext('2d');
      var g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(1, b); x.fillStyle = g; x.fillRect(0, 0, 8, 256);
      var t = new THREE.CanvasTexture(c); return t;
    }
    // (re-expose for the initial uBase above — hoisting: define before use)

    function loadEquirect(url, cb) {
      if (!url) return cb && cb(null);
      var lower = String(url).toLowerCase();
      if (/\.hdr$/.test(lower) && THREE.RGBELoader) {
        new THREE.RGBELoader().load(url, function (t) { t.mapping = THREE.EquirectangularReflectionMapping; cb && cb(t); }, undefined, function () { cb && cb(null); });
      } else if (/\.(mp4|webm|mov)$/.test(lower)) {
        var v = document.createElement('video'); v.src = url; v.loop = true; v.muted = true; v.crossOrigin = 'anonymous'; v.playsInline = true; v.play().catch(function () {});
        var vt = new THREE.VideoTexture(v); vt.userData = { video: v }; cb && cb(vt);
      } else {
        new THREE.TextureLoader().load(url, function (t) { cb && cb(t); }, undefined, function () { cb && cb(null); });
      }
    }

    var topUrl = '';
    var self = {
      dome: dome,
      setBase: function (url) { loadEquirect(url, function (t) { if (t) uni.uBase.value = t; }); },
      setOverlay: function (url) { topUrl = url || ''; loadEquirect(url, function (t) { uni.uTop.value = t; uni.uHasTop.value = t ? 1 : 0; if (t && !uni.uTopOpacity.value) uni.uTopOpacity.value = 1; }); },
      setOpacity: function (v) { uni.uTopOpacity.value = clampMix(v); },
      setBlend: function (name) { uni.uTopBlend.value = blendId(name); },
      setRotation: function (layer, deg) { var r = ((+deg || 0) / 360); if (layer === 'top') uni.uTopRot.value = r; else uni.uBaseRot.value = r; },
      setFade: function (v) { uni.uFade.value = clampMix(v); },                 // fade-to-black master
      crossfadeOverlay: function (to, ms) { fade = { active: true, from: uni.uTopOpacity.value, to: clampMix(to), t: 0, dur: Math.max(1, ms || 1200) / 1000 }; },
      update: function (dt) {
        if (fade.active) { fade.t += dt; var k = Math.min(1, fade.t / fade.dur); uni.uTopOpacity.value = lerp(fade.from, fade.to, k); if (k >= 1) fade.active = false; }
        var vt = uni.uTop.value; if (vt && vt.userData && vt.userData.video) vt.needsUpdate = true;
      },
      serialize: function () { return { topUrl: topUrl, topOpacity: uni.uTopOpacity.value, topBlend: blendName(uni.uTopBlend.value), baseRot: uni.uBaseRot.value * 360, topRot: uni.uTopRot.value * 360, fade: uni.uFade.value }; },
      applyRemote: function (s) { if (!s) return; if (s.topUrl != null && s.topUrl !== topUrl) self.setOverlay(s.topUrl); if (s.topOpacity != null) uni.uTopOpacity.value = clampMix(s.topOpacity); if (s.topBlend) uni.uTopBlend.value = blendId(s.topBlend); if (s.baseRot != null) uni.uBaseRot.value = (+s.baseRot || 0) / 360; if (s.topRot != null) uni.uTopRot.value = (+s.topRot || 0) / 360; if (s.fade != null) uni.uFade.value = clampMix(s.fade); },
      setVisible: function (b) { dome.visible = !!b; },
      dispose: function () { try { scene.remove(dome); mat.dispose(); } catch (e) {} }
    };
    return self;
  }

  API.mount = mount;
  root.EnvLayers = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
