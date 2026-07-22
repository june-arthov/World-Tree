/* field-warp.js — the pulse-drive / jump feel (Tier-1 space-game upgrade, rnd/SPACE-GAME-UPGRADES.md).
 * The team's convergent #1-visible ask (Kimi/Hermes/Dr XR all cited a warp effect): when you fly fast
 * through the field, space should STREAK. A full-screen canvas overlay draws radial light-streaks from
 * the flight vector, length+count+opacity ramping with speed, with a subtle cyan/magenta chromatic
 * split at the edges and a speed vignette — plus a WebAudio whoosh that rises with velocity.
 *
 *   FieldWarp.mount(THREE, { getCamera, tier })  -> { dispose }
 *
 * Honest + safe: NO composer/shader coupling (works on both field pages regardless of their post
 * pipeline), no engine mutation — it only READS camera world-position each frame to derive speed.
 * Overlay is pointer-events:none + screen-blend so it never eats clicks or hides the scene. Streak
 * budget scales with window.__caps.tier. Audio context is created lazily on the first user gesture
 * (autoplay policy) and only hums while warping. node-safe stub + self-test.
 */
(function (root) {
  'use strict';
  // pure: speed → 0..1 warp intensity (linear ramp between a threshold and a ceiling, clamped)
  function ramp(speed, thresh, ceil) { if (speed <= thresh) return 0; if (speed >= ceil) return 1; return (speed - thresh) / (ceil - thresh); }

  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldWarp = { mount: function () { return { dispose: function () {} }; }, _ramp: ramp };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldWarp;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
      assert.ok(module.exports.mount(null, {}).dispose, 'headless stub');
      // pure ramp helper is exported for testing
      assert.strictEqual(module.exports._ramp(0, 5, 25), 0, 'below threshold → 0');
      assert.strictEqual(module.exports._ramp(25, 5, 25), 1, 'at ceiling → 1');
      assert.ok(Math.abs(module.exports._ramp(15, 5, 25) - 0.5) < 1e-9, 'midpoint → .5');
      console.log('field-warp self-test: 4/4 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    if (!THREE) return { dispose: function () {} };
    var getCam = opts.getCamera || function () { return opts.camera; };
    var tier = opts.tier || (root.__caps && root.__caps.tier) || 'mid';
    var STREAKS = tier === 'low' ? 60 : tier === 'high' ? 260 : 140;

    var cv = document.createElement('canvas');
    cv.id = 'field-warp'; cv.className = 'scape-ui';
    // width/height:100% is REQUIRED — inset:0 alone doesn't stretch a canvas past its intrinsic
    // buffer size (the 2026-07-22 UI audit found a hard 825×459 edge in the corner)
    cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:4;pointer-events:none;mix-blend-mode:screen;opacity:0;transition:opacity .25s';
    document.body.appendChild(cv);
    var ctx = cv.getContext('2d');
    function resize() { cv.width = Math.floor(innerWidth * 0.75); cv.height = Math.floor(innerHeight * 0.75); }
    resize(); window.addEventListener('resize', resize);

    // fixed radial star-streak field (angles/radii stable so streaks read as a coherent tunnel)
    var stars = [];
    for (var i = 0; i < STREAKS; i++) stars.push({ a: (i / STREAKS) * Math.PI * 2 + (i * 0.6180339 % 1), r0: 0.04 + (i * 0.6180339 % 1) * 0.9, hue: (i % 3) });

    // ── lazy WebAudio whoosh (autoplay policy: build on first gesture) ──
    var actx = null, hum = null, humGain = null, filt = null;
    function ensureAudio() {
      if (actx) return; try {
        var AC = root.AudioContext || root.webkitAudioContext; if (!AC) return;
        actx = new AC();
        var noise = actx.createBufferSource();
        var buf = actx.createBuffer(1, actx.sampleRate * 2, actx.sampleRate), ch = buf.getChannelData(0);
        for (var k = 0; k < ch.length; k++) ch[k] = (Math.random() * 2 - 1) * 0.5;   // white noise seed
        noise.buffer = buf; noise.loop = true;
        filt = actx.createBiquadFilter(); filt.type = 'bandpass'; filt.frequency.value = 220; filt.Q.value = 0.7;
        humGain = actx.createGain(); humGain.gain.value = 0;
        noise.connect(filt); filt.connect(humGain); humGain.connect(actx.destination); noise.start(); hum = noise;
      } catch (e) { actx = null; }
    }
    ['pointerdown', 'keydown', 'touchstart'].forEach(function (ev) { window.addEventListener(ev, ensureAudio, { once: true, passive: true }); });

    var _p = new THREE.Vector3(), _last = null, _lt = (root.performance && performance.now) ? performance.now() : 0, cur = 0, raf = 0;
    function tick() {
      raf = requestAnimationFrame(tick);
      var cam = getCam(); if (!cam) return;
      var now = (root.performance && performance.now) ? performance.now() : _lt + 16;
      var dt = Math.max(0.001, (now - _lt) / 1000); _lt = now;
      cam.getWorldPosition(_p);
      var speed = 0;
      if (_last) speed = _p.distanceTo(_last) / dt;   // scene units / second
      (_last || (_last = new THREE.Vector3())).copy(_p);

      // SCALE-ADAPTIVE thresholds (2026-07-22 audit): flight speeds scale with altitude (cap≈alt·1.1),
      // so absolute thresholds made every high-orbit chase/preset drift read as warp. Threshold rides
      // the same envelope: a brisk-cruise fraction of the local speed scale. WORLDSCALE: 1 u = 63.7 km.
      var alt = Math.max(1, _p.length() - (opts.earthR || 100));
      var thresh = Math.max(8, alt * 0.06);
      var target = ramp(speed, thresh, thresh * 10);
      cur += (target - cur) * Math.min(1, dt * 6);   // ease so it swells/settles, never flickers
      if (cur < 0.01) { if (cv.style.opacity !== '0') cv.style.opacity = '0'; if (humGain) humGain.gain.value = 0; return; }
      cv.style.opacity = String(Math.min(1, cur));

      // audio: hum louder + brighter with warp
      if (actx && humGain && filt) { try { humGain.gain.value = 0.06 * cur; filt.frequency.value = 180 + cur * 900; } catch (e) {} }

      // draw radial streaks
      var W = cv.width, H = cv.height, cx = W / 2, cy = H / 2, maxR = Math.hypot(cx, cy);
      ctx.clearRect(0, 0, W, H);
      ctx.lineCap = 'round';
      var len = (0.08 + cur * 0.5), split = cur * 6;   // streak length fraction + chromatic split px
      for (var s = 0; s < stars.length; s++) {
        var st = stars[s], rr = st.r0 * maxR, x = cx + Math.cos(st.a) * rr, y = cy + Math.sin(st.a) * rr;
        var x2 = cx + Math.cos(st.a) * rr * (1 + len), y2 = cy + Math.sin(st.a) * rr * (1 + len);
        var col = st.hue === 0 ? [120, 220, 255] : st.hue === 1 ? [180, 160, 255] : [255, 240, 200];
        ctx.globalAlpha = 0.5 * cur; ctx.lineWidth = 1 + cur * 1.5;
        // chromatic split — offset cyan/magenta copies along the streak axis
        ctx.strokeStyle = 'rgba(120,255,255,' + (0.4 * cur) + ')'; ctx.beginPath(); ctx.moveTo(x - split, y); ctx.lineTo(x2 - split, y2); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,140,220,' + (0.4 * cur) + ')'; ctx.beginPath(); ctx.moveTo(x + split, y); ctx.lineTo(x2 + split, y2); ctx.stroke();
        ctx.strokeStyle = 'rgba(' + col[0] + ',' + col[1] + ',' + col[2] + ',' + (0.7 * cur) + ')'; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      }
      // speed vignette — darken/energize the edges
      ctx.globalAlpha = 1;
      var g = ctx.createRadialGradient(cx, cy, maxR * 0.35, cx, cy, maxR);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(40,120,180,' + (0.28 * cur) + ')');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    }
    raf = requestAnimationFrame(tick);

    var api = { dispose: function () { try { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); cv.remove(); if (hum) hum.stop(); if (actx) actx.close(); } catch (e) {} } };
    root.__fieldWarp = api; return api;
  }

  root.FieldWarp = { mount: mount, _ramp: ramp };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldWarp;
})(typeof window !== 'undefined' ? window : this);
