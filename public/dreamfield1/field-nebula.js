/* field-nebula.js — a faint volumetric nebula veil for the Dreamfield sky, HIGH-TIER ONLY (the
 * capability reward, rnd/DEV-LAYER-BRIDGE.md P6 + rnd/VOLUMETRICS.md). The baked NASA/Gaia dome is an
 * 8-bit JPEG — it can't show the soft coloured interstellar gas the eye reads in a dark sky. This adds
 * it: an additive sky shell whose fragment shader evaluates fbm value-noise per view direction,
 * concentrated along the galactic plane (~60° tilt), tinted a teal→magenta→gold nebula palette, very
 * faint. It's a per-fragment field on the celestial sphere (not a volume march) — cheap enough for a
 * desktop GPU, and skipped entirely on mid/low (window.__caps.tier).
 *
 *   FieldNebula.mount(THREE, { scene, R, gmstRad })  -> { mesh, dispose }   (builds unconditionally)
 * Self-boots on /dreamfield1/ ONLY when the detected tier is 'high'.
 */
(function (root) {
  'use strict';

  function mount(THREE, opts) {
    opts = opts || {};
    var sc = opts.scene, RR = opts.R || 100;
    if (!THREE || !sc) return { dispose: function () {} };
    // galactic plane ≈ 60° from the celestial equator; the shell sits just inside the star dome.
    var mesh = new THREE.Mesh(new THREE.SphereGeometry(RR * 106, 48, 24), new THREE.ShaderMaterial({
      transparent: true, side: THREE.BackSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
      uniforms: { uTime: { value: 0 } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader:
        'varying vec3 vDir; uniform float uTime;\n'
        + 'float hash(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }\n'
        + 'float vnoise(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);\n'
        + '  return mix(mix(mix(hash(i+vec3(0,0,0)),hash(i+vec3(1,0,0)),f.x), mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),\n'
        + '             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x), mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y), f.z); }\n'
        + 'float fbm(vec3 p){ float a=0.5, s=0.0; for(int i=0;i<5;i++){ s+=a*vnoise(p); p*=2.03; a*=0.5; } return s; }\n'
        + 'void main(){ vec3 d=normalize(vDir);\n'
        + '  // galactic plane normal (~60deg tilt): dot→0 near the band\n'
        + '  vec3 gN = normalize(vec3(0.0, 0.87, 0.50));\n'
        + '  float band = exp(-pow(dot(d,gN),2.0)*7.0);\n'                       // brightest along the galactic band
        + '  float n = fbm(d*4.0 + vec3(0.0, uTime*0.006, 0.0));\n'             // slow drift
        + '  float clouds = smoothstep(0.45, 0.95, n) * band;\n'
        + '  vec3 col = mix(vec3(0.10,0.28,0.34), vec3(0.42,0.16,0.40), fbm(d*2.0+3.1));\n'   // teal → magenta
        + '  col += vec3(0.30,0.20,0.05) * smoothstep(0.6,1.0, fbm(d*3.0+7.7));\n'            // gold wisps
        + '  gl_FragColor = vec4(col, clouds * 0.16); }'                        // faint additive
    }));
    mesh.name = 'sky-nebula'; mesh.renderOrder = -9; mesh.frustumCulled = false;
    if (opts.gmstRad != null) mesh.rotation.y = opts.gmstRad;   // track the real sky like the dome
    sc.add(mesh);
    var clk = new THREE.Clock();
    (function loop() { var id = requestAnimationFrame(loop); mesh.material.uniforms.uTime.value = clk.getElapsedTime(); mesh._raf = id; return id; })();  // rAF stored on mesh._raf
    var api = { mesh: mesh, dispose: function () { try { cancelAnimationFrame(mesh._raf); sc.remove(mesh); } catch (e) {} } };
    root.__fieldNebula = api; return api;
  }

  root.FieldNebula = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) { module.exports = root.FieldNebula; return; }

  // self-boot on /dreamfield1/ — HIGH tier only, once the capability profile resolves
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    function boot(tries) {
      var T = window.THREE, sc, RR, gm = 0;
      try { sc = (window.__earthRoot || scene); RR = R; } catch (e) { return; }
      if (!T || !sc) return;
      var caps = window.__caps;
      if (!caps || !caps.gpu) { if (tries < 40) setTimeout(function () { boot(tries + 1); }, 400); return; }   // wait for GPUCheck.probe()
      if (caps.tier !== 'high') return;   // the reward is desktop-only
      try { var jd = Date.now() / 86400000 + 2440587.5; gm = -((((280.46061837 + 360.98564736629 * (jd - 2451545.0)) % 360) + 360) % 360) * Math.PI / 180; } catch (e) {}
      mount(T, { scene: sc, R: RR, gmstRad: gm });
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(function () { boot(0); }, 800); });
    else setTimeout(function () { boot(0); }, 800);
  }
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/dreamfield1/field-nebula.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
  console.log('field-nebula self-test: 2/2 OK');
}
