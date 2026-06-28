/* env.js — the HDRI environment / sky (RT1 of the Round Table, plan 24). Gives a scene an
 * image-based sky + soft IBL lighting, two ways:
 *   1. if an .hdr URL is given AND THREE.RGBELoader is present -> load it, PMREM it, use as
 *      scene.environment + scene.background (true HDRI).
 *   2. otherwise (the default, zero-asset, never-CORS) -> paint a procedural equirect GRADIENT
 *      sky on a canvas, PMREM it for IBL, and use it as the background. So a scene ALWAYS gets a
 *      field/sky + ambient bounce with no remote dependency; an .hdr can be dropped in later.
 * Reusable across scapes (a camera-system upgrade, like lens.js). Mount once after renderer+scene.
 *
 *   Env.mount(THREE, { renderer, scene, theme:'field'|'dusk'|'void', hdrUrl?, toast })
 *     -> { setTheme(name), texture, dispose() }
 *
 * Pure helper skyStops(name) is node-testable: `node env.js`.
 */
(function (root) {
  'use strict';

  // ── pure helper: the three colour stops (top / horizon / bottom) per theme ──
  var THEMES = {
    field: { top: '#2a6cd0', horizon: '#bfe3ff', bottom: '#3f6b3a' },   // blue sky over a green field
    dusk:  { top: '#241046', horizon: '#ff8f6a', bottom: '#1a0e22' },   // violet dusk, amber horizon
    void:  { top: '#05060e', horizon: '#1b2740', bottom: '#05060e' }    // deep space, faint band
  };
  function skyStops(name){ return THEMES[name] || THEMES.field; }

  // ── browser mount ──
  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var renderer = opts.renderer, scene = opts.scene;
    var toast = opts.toast || function(m){ try { console.log('[env]', m); } catch(e){} };
    if (typeof document === 'undefined' || !THREE || !renderer || !scene) return null;

    var pmrem = null, current = null;
    function getPmrem(){ if (!pmrem){ pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader(); } return pmrem; }

    // paint an equirectangular gradient (top->horizon->bottom) onto a 1024x512 canvas
    function gradientTexture(name){
      var s = skyStops(name);
      var c = document.createElement('canvas'); c.width = 1024; c.height = 512;
      var g = c.getContext('2d');
      var grd = g.createLinearGradient(0, 0, 0, 512);
      grd.addColorStop(0.0, s.top);
      grd.addColorStop(0.5, s.horizon);
      grd.addColorStop(0.52, s.horizon);
      grd.addColorStop(1.0, s.bottom);
      g.fillStyle = grd; g.fillRect(0, 0, 1024, 512);
      // a soft sun glow near the horizon so the IBL has a key light
      var sun = g.createRadialGradient(512, 250, 4, 512, 250, 150);
      sun.addColorStop(0, 'rgba(255,250,235,0.9)'); sun.addColorStop(1, 'rgba(255,250,235,0)');
      g.fillStyle = sun; g.fillRect(362, 120, 300, 240);
      var t = new THREE.CanvasTexture(c);
      t.mapping = THREE.EquirectangularReflectionMapping;
      return t;
    }

    function applyEquirect(tex){
      // a cosmetic sky must NEVER abort the scape's init(); a PMREM/GL hiccup degrades to
      // "background only" (or nothing) + a toast, it does not throw out of mount().
      try {
        var env = getPmrem().fromEquirectangular(tex).texture;
        scene.environment = env;
        scene.background = tex;
        if (current && current.tex && current.tex !== tex && current.tex.dispose) current.tex.dispose();
        if (current && current.env && current.env !== env && current.env.dispose) current.env.dispose();
        current = { tex: tex, env: env };
      } catch (e){
        try { scene.background = tex; } catch(_){}   // at least show the sky if IBL failed
        toast('sky IBL unavailable — flat background');
      }
    }

    function setTheme(name){ applyEquirect(gradientTexture(name)); }

    // 1) real HDRI if available; 2) else the procedural gradient
    if (opts.hdrUrl && THREE.RGBELoader){
      try {
        new THREE.RGBELoader().load(opts.hdrUrl, function(tex){
          tex.mapping = THREE.EquirectangularReflectionMapping; applyEquirect(tex);
        }, undefined, function(){ toast('HDR load failed — gradient sky'); setTheme(opts.theme || 'field'); });
      } catch(e){ setTheme(opts.theme || 'field'); }
    } else {
      setTheme(opts.theme || 'field');
    }

    return {
      setTheme: setTheme,
      get texture(){ return current && current.tex; },
      dispose: function(){ try { if (pmrem) pmrem.dispose(); if (current){ current.tex && current.tex.dispose && current.tex.dispose(); current.env && current.env.dispose && current.env.dispose(); } } catch(e){} }
    };
  }

  var API = { mount: mount, skyStops: skyStops, THEMES: THEMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Env = API;

  // ── self-test (node): `node env.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var f = skyStops('field'); assert.ok(f.top && f.horizon && f.bottom);
    assert.match(f.top, /^#[0-9a-f]{6}$/i); assert.match(f.bottom, /^#[0-9a-f]{6}$/i);
    assert.strictEqual(skyStops('dusk').horizon, '#ff8f6a');
    assert.strictEqual(skyStops('nope'), skyStops('field'));   // unknown -> field default
    assert.ok(Object.keys(THEMES).length >= 3);
    console.log('env self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
