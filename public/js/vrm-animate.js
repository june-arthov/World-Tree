/* vrm-animate.js — activate the dormant VRM rig (bd led / qyz shortlist #1).
 *
 * The isVRM hook in app.js (loadAvatarModel) does VRM.from(gltf) and stashes the instance on
 * group.userData.vrm — but NOTHING calls vrm.update(delta), so springbones, lookAt, and the
 * blendShapeProxy never tick: VRM avatars stand frozen (hair/clothes don't sway, no blink).
 * This lib drives them from its OWN room-gated rAF loop — no app.js edit, no new engine.
 *
 * SAFE by the house rules:
 *   - Null-guards every engine global (window.builderScene / window.THREE) — never calls .traverse on null.
 *   - Gated on body.room-open — does nothing on landing/dashboard, doesn't spam the main loop elsewhere.
 *   - Does NOT full-traverse every frame: re-scans for VRM instances at most ~1×/sec and caches the list;
 *     per-frame work is just update() over the (usually 0-few) live VRMs.
 *   - Every VRM call is wrapped — an API/version mismatch degrades to "no animation", never a throw.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = { _headless: true };
    return;
  }

  var clock = null;
  var vrms = [];
  var lastScan = 0;
  var blinkT = 0;
  var SCAN_MS = 1000;      // re-discover VRM instances at most once a second
  var BLINK_EVERY = 4.2;   // seconds between blinks
  var BLINK_DUR = 0.13;    // blink close/open duration

  function scan(scene) {
    var out = [];
    try {
      scene.traverse(function (o) {
        if (o && o.userData && o.userData.vrm && typeof o.userData.vrm.update === 'function') out.push(o.userData.vrm);
      });
    } catch (e) { /* traverse on a torn-down scene — ignore this tick */ }
    return out;
  }

  // Auto-blink via the 0.6.x blendShapeProxy (best-effort — silently skipped if the API differs).
  function applyBlink(vrm) {
    try {
      var proxy = vrm.blendShapeProxy;
      if (!proxy || typeof proxy.setValue !== 'function') return;
      var name = (window.THREE_VRM && window.THREE_VRM.VRMSchema && window.THREE_VRM.VRMSchema.BlendShapePresetName && window.THREE_VRM.VRMSchema.BlendShapePresetName.Blink) || 'blink';
      var phase = blinkT % BLINK_EVERY;
      var v = 0;
      if (phase < BLINK_DUR) v = phase / BLINK_DUR;            // closing
      else if (phase < BLINK_DUR * 2) v = 2 - phase / BLINK_DUR; // opening
      proxy.setValue(name, v);
    } catch (e) { /* no blendshapes on this model */ }
  }

  function frame() {
    window.requestAnimationFrame(frame);
    if (!document.body.classList.contains('room-open')) return;   // room/builder only
    var scene = window.builderScene;
    if (!scene || !window.THREE) return;                          // engine not up yet — the #1 bug guard
    if (!clock) { try { clock = new window.THREE.Clock(); } catch (e) { return; } }
    var dt = clock.getDelta();
    if (dt > 0.25) dt = 0.25;                                     // clamp after a tab-away so springbones don't explode
    var now = (window.performance && performance.now) ? performance.now() : 0;
    if (now - lastScan > SCAN_MS) { vrms = scan(scene); lastScan = now; }
    blinkT += dt;   // advance the shared blink clock ONCE per frame (was per-vrm ÷count → cadence slowed with more avatars)
    for (var i = 0; i < vrms.length; i++) {
      var v = vrms[i];
      if (!v) continue;
      applyBlink(v);
      try { v.update(dt); } catch (e) { /* drop this VRM for the frame */ }
    }
  }

  function start() { try { window.requestAnimationFrame(frame); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  window.__vrmAnimate = { rescan: function () { lastScan = 0; }, count: function () { return vrms.length; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = window.__vrmAnimate;
})();

// self-test: node public/js/vrm-animate.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && module.exports._headless === true, 'headless load → no window work, no throw');
  console.log('vrm-animate self-test: 1/1 OK');
}
