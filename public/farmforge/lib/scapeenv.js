/* scapeenv.js — zero-asset image-based lighting (IBL) for any scape. Builds a soft sky/horizon/ground
 * gradient equirect on a canvas, runs it through PMREMGenerator, and sets scene.environment so ALL
 * PBR materials get real ambient reflection (fixes the flat/dull-metal gap) — no HDRI download, pure
 * r128 globals. Optional: also set it as the background. Swap in a real HDRI later via applyEquirect().
 *
 *   ScapeEnv.apply(THREE, renderer, scene, { top, horizon, ground, background:false, intensity:1 })
 *
 * Pure helper lerpHex(a,b,t) is node-testable: `node scapeenv.js`.
 */
(function (root) {
  'use strict';

  function hex(n) { n = Math.max(0, Math.min(255, Math.round(n))); return n; }
  function lerpHex(a, b, t) {
    a = a & 0xffffff; b = b & 0xffffff; t = t < 0 ? 0 : t > 1 ? 1 : t;
    const ar = (a >> 16) & 255, ag = (a >> 8) & 255, ab = a & 255;
    const br = (b >> 16) & 255, bg = (b >> 8) & 255, bb = b & 255;
    return (hex(ar + (br - ar) * t) << 16) | (hex(ag + (bg - ag) * t) << 8) | hex(ab + (bb - ab) * t);
  }
  function toCss(n) { return '#' + ('000000' + (n & 0xffffff).toString(16)).slice(-6); }

  if (typeof document === 'undefined') {
    const API0 = { lerpHex: lerpHex, toCss: toCss };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      const assert = require('assert');
      assert.strictEqual(lerpHex(0x000000, 0xffffff, 0), 0x000000);
      assert.strictEqual(lerpHex(0x000000, 0xffffff, 1), 0xffffff);
      assert.strictEqual(lerpHex(0x000000, 0xffffff, 0.5), 0x808080); // round(127.5)=128
      assert.strictEqual(lerpHex(0xff0000, 0x00ff00, 0.5), 0x808000);
      assert.strictEqual(toCss(0x1a2b3c), '#1a2b3c');
      console.log('scapeenv self-test: 5/5 OK');
    }
    return;
  }

  // build a 2:1 equirect gradient (sky → horizon glow → ground) on a canvas
  function gradientTexture(THREE, opts) {
    const top = opts.top != null ? opts.top : 0x24405e;      // sky
    const horizon = opts.horizon != null ? opts.horizon : 0x9fb4c4; // bright horizon
    const ground = opts.ground != null ? opts.ground : 0x141519;    // floor
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
    const x = cv.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0.0, toCss(top));
    g.addColorStop(0.48, toCss(lerpHex(top, horizon, 0.7)));
    g.addColorStop(0.52, toCss(horizon));
    g.addColorStop(0.56, toCss(lerpHex(horizon, ground, 0.5)));
    g.addColorStop(1.0, toCss(ground));
    x.fillStyle = g; x.fillRect(0, 0, 512, 256);
    const tex = new THREE.CanvasTexture(cv);
    tex.mapping = THREE.EquirectangularReflectionMapping;
    if (THREE.sRGBEncoding) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function apply(THREE, renderer, scene, opts) {
    opts = opts || {};
    if (!THREE || !renderer || !scene) return null;
    try {
      const eq = gradientTexture(THREE, opts);
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envRT = pmrem.fromEquirectangular(eq);
      scene.environment = envRT.texture;
      if (opts.background) scene.background = envRT.texture;
      eq.dispose(); pmrem.dispose();
      return envRT.texture;
    } catch (e) { return null; }
  }

  // swap in a real HDRI later (needs RGBELoader present): ScapeEnv.applyEquirect(THREE, renderer, scene, hdrTex)
  function applyEquirect(THREE, renderer, scene, equirectTex, background) {
    if (!THREE || !renderer || !scene || !equirectTex) return null;
    try {
      const pmrem = new THREE.PMREMGenerator(renderer); pmrem.compileEquirectangularShader();
      const rt = pmrem.fromEquirectangular(equirectTex);
      scene.environment = rt.texture; if (background) scene.background = rt.texture;
      pmrem.dispose(); return rt.texture;
    } catch (e) { return null; }
  }

  root.ScapeEnv = { apply: apply, applyEquirect: applyEquirect, gradientTexture: gradientTexture, lerpHex: lerpHex, toCss: toCss };
})(typeof window !== 'undefined' ? window : globalThis);
