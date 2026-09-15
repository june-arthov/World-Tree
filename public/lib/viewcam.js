/* viewcam.js — device-adaptive camera + a viewer indicator/properties HUD (iPhone · desktop · VR).
 * The hyepersigil-render `camera/` module (mono/stereo/XR + device-adaptive) realized on the WebGL
 * runtime today. Ingest: rnd/HYPERSIGIL-RENDER-INGEST.md. Owner-agent: Dr XR 🩺.
 *
 * WHAT IT DOES
 *  - classifies the viewer's device (iPhone / iPad / mobile / desktop) + probes VR support + GL tier.
 *  - adapts the camera + controls + renderer to the hardware: FOV, control sensitivity/damping,
 *    pixel-ratio cap, near plane — so the same scape feels right on a phone, a desktop, and in VR.
 *  - shows a small, viewer-facing INDICATOR (device · tier · 🥽-ready) that opens a PROPERTIES
 *    popover: FOV, look-sensitivity, and quality (pixel-ratio) — live, per that user's device.
 *
 * Composes with PerfScope P1: viewcam sets the device BASELINE pixel-ratio; PerfScope adapts DOWN
 * from it under load. Pure classify/profile helpers are node-testable: `node viewcam.js`.
 *
 *   ViewCam.mount(THREE, { renderer, camera, controls, label });
 */
(function (root) {
  'use strict';

  // ── pure: classify a device from UA + touch (testable, no DOM) ──
  function classifyDevice(ua, touch) {
    ua = String(ua || '');
    if (/iPhone|iPod/.test(ua)) return 'iphone';
    if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touch)) return 'ipad';   // iPadOS 13+ masquerades as Mac + touch
    if (/Android.*Mobile|Mobi|Windows Phone/.test(ua)) return 'mobile';
    if (/Android/.test(ua)) return 'tablet';
    return 'desktop';
  }
  // ── pure: the per-device camera/control/render profile ──
  // fovMul = per-device MULTIPLIER on the scape's AUTHORED fov (so forge@55 & dreamball@70 each keep
  // their feel on desktop, both widen on a phone). foveation (0..1) = fixed foveated rendering in XR
  // (periphery at lower res) — small mobile-VR GPUs win most; desktop rigs need little. (P3 lever.)
  var PROFILES = {
    iphone:  { fovMul: 1.18, rotate: 0.55, damping: 0.12, prCap: 2, near: 0.04, foveation: 0.7,  glyph: '📱', label: 'iPhone' },
    ipad:    { fovMul: 1.08, rotate: 0.70, damping: 0.10, prCap: 2, near: 0.05, foveation: 0.5,  glyph: '📱', label: 'iPad' },
    mobile:  { fovMul: 1.18, rotate: 0.60, damping: 0.12, prCap: 2, near: 0.05, foveation: 0.7,  glyph: '📱', label: 'mobile' },
    tablet:  { fovMul: 1.08, rotate: 0.70, damping: 0.10, prCap: 2, near: 0.05, foveation: 0.5,  glyph: '📱', label: 'tablet' },
    desktop: { fovMul: 1.00, rotate: 1.00, damping: 0.06, prCap: 2, near: 0.05, foveation: 0.25, glyph: '🖥', label: 'desktop' }
  };
  function profileFor(device, opts) {
    opts = opts || {};
    var p = Object.assign({}, PROFILES[device] || PROFILES.desktop);
    // software / low GL tier → cap the pixel ratio harder (the tier lever from GPUCheck)
    if (opts.software) p.prCap = Math.min(p.prCap, 1.25);
    else if (opts.tier === 'low') p.prCap = Math.min(p.prCap, 1.5);
    p.device = device;
    return p;
  }

  if (typeof document === 'undefined') {
    var API0 = { classifyDevice: classifyDevice, profileFor: profileFor, PROFILES: PROFILES };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var a = require('assert');
      a.strictEqual(classifyDevice('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)'), 'iphone');
      a.strictEqual(classifyDevice('... (iPad; CPU OS 16_0)'), 'ipad');
      a.strictEqual(classifyDevice('... (Macintosh; Intel Mac OS X)', true), 'ipad');   // iPadOS-as-Mac + touch
      a.strictEqual(classifyDevice('... (Macintosh; Intel Mac OS X)', false), 'desktop');
      a.strictEqual(classifyDevice('... Linux; Android 13; Pixel) Mobile'), 'mobile');
      a.strictEqual(classifyDevice('... Android 13; Tablet)'), 'tablet');
      a.strictEqual(classifyDevice('... Windows NT 10.0 ... Chrome'), 'desktop');
      a.strictEqual(profileFor('iphone').fovMul, 1.18);   // phone widens the authored fov
      a.strictEqual(profileFor('desktop').fovMul, 1.00);   // desktop keeps it
      a.strictEqual(profileFor('iphone', { software: true }).prCap, 1.25);   // software tier caps res
      a.strictEqual(profileFor('desktop').prCap, 2);
      a.strictEqual(profileFor('nonsense').label, 'desktop');                 // unknown → desktop
      a.strictEqual(profileFor('iphone').foveation, 0.7);                      // mobile VR → aggressive foveation
      a.strictEqual(profileFor('desktop').foveation, 0.25);                    // desktop → light foveation
      console.log('viewcam self-test: OK');
    }
    return;
  }

  var THREE, renderer, camera, controls, label, prof, vrOK = false, tierStr = 'WebGL', baseFov = 0;

  function detectAndApply(cb) {
    var device = classifyDevice(navigator.userAgent, ('ontouchstart' in window) || navigator.maxTouchPoints > 0);
    var probe = (root.GPUCheck && GPUCheck.probe) ? GPUCheck.probe() : Promise.resolve(null);
    Promise.resolve(probe).then(function (info) {
      var software = !!(info && info.webgl && info.webgl.software);
      tierStr = info ? GPUCheck.badge(info) : (software ? 'software' : 'WebGL');
      prof = profileFor(device, { software: software, tier: software ? 'low' : 'high' });
      apply();
      // VR support probe (async) — updates the badge when known
      if (navigator.xr && navigator.xr.isSessionSupported) {
        navigator.xr.isSessionSupported('immersive-vr').then(function (ok) { vrOK = !!ok; renderBadge(); }).catch(function () {});
      }
      renderBadge(); if (cb) cb(prof);
    });
  }
  function apply() {
    if (!prof) return;
    if (camera && camera.isPerspectiveCamera) {
      if (!baseFov) baseFov = camera.fov || 55;   // the scape's AUTHORED fov — adapt relative to it
      camera.fov = Math.round(baseFov * prof.fovMul); camera.near = prof.near;
      try { camera.updateProjectionMatrix(); } catch (e) {}
    }
    if (controls) {
      if ('rotateSpeed' in controls) controls.rotateSpeed = prof.rotate;
      if ('enableDamping' in controls) { controls.enableDamping = true; controls.dampingFactor = prof.damping; }
    }
    // device baseline pixel-ratio (PerfScope P1 adapts DOWN from here under load)
    if (renderer && renderer.setPixelRatio) { try { renderer.setPixelRatio(Math.min(root.devicePixelRatio || 1, prof.prCap)); } catch (e) {} }
    // VR: fixed foveated rendering — periphery at lower res, tuned to the device's GPU (P3 lever).
    // Harmless when flat; takes effect once an XR session presents.
    if (renderer && renderer.xr && typeof renderer.xr.setFoveation === 'function') { try { renderer.xr.setFoveation(prof.foveation); } catch (e) {} }
  }

  // ── the viewer indicator + properties popover ──
  var el, pop;
  function mountUI() {
    if (el || typeof document === 'undefined') return;
    el = document.createElement('button');
    el.id = 'viewcam-badge'; el.className = 'scape-ui viewcam-ui hudl-panel'; el.dataset.hudlTech = '1';
    el.style.cssText = 'position:fixed;left:66px;bottom:14px;z-index:9150;border:1px solid #2f8f57;'
      + 'background:#0b160fdd;color:#b9ffd6;border-radius:8px;padding:5px 9px;font:600 11px ui-monospace,monospace;'
      + 'cursor:pointer;backdrop-filter:blur(4px);display:flex;gap:6px;align-items:center;';
    pop = document.createElement('div');
    pop.id = 'viewcam-pop'; pop.className = 'scape-ui viewcam-ui hudl-panel'; pop.dataset.hudlTech = '1';
    pop.style.cssText = 'position:fixed;left:66px;bottom:88px;z-index:9151;width:210px;display:none;'
      + 'background:#0b160fee;border:1px solid #2f8f57;border-radius:10px;padding:10px 12px;'
      + 'font:11px ui-monospace,monospace;color:#b9ffd6;backdrop-filter:blur(6px);box-shadow:0 6px 22px #000a;';
    document.body.appendChild(el); document.body.appendChild(pop);
    el.onclick = function () { var on = pop.style.display === 'none'; pop.style.display = on ? 'block' : 'none'; if (on) renderPop(); };
  }
  function renderBadge() {
    mountUI(); if (!el || !prof) return;
    el.innerHTML = '<span style="font-size:13px">' + prof.glyph + '</span>' + prof.label
      + ' <span style="color:#6fd8ff">· ' + tierStr + '</span>' + (vrOK ? ' <span title="VR ready">· 🥽</span>' : '');
  }
  function slider(id, label, min, max, val, unit) {
    return '<div style="display:flex;justify-content:space-between;margin-top:6px"><span style="color:#8fdcb0">' + label
      + '</span><span class="' + id + '-v">' + val + unit + '</span></div>'
      + '<input type="range" class="' + id + '" min="' + min + '" max="' + max + '" value="' + val + '" style="width:100%;accent-color:#39ff88">';
  }
  function renderPop() {
    if (!pop || !prof) return;
    var pr = renderer && renderer.getPixelRatio ? renderer.getPixelRatio() : 1;
    pop.innerHTML = '<b style="color:#39ff88">🩺 view · ' + prof.glyph + ' ' + prof.label + '</b>'
      + '<div style="color:#6e9e80;margin:2px 0 4px">' + tierStr + (vrOK ? ' · 🥽 VR ready' : ' · flat only') + '</div>'
      + slider('vc-fov', 'field of view', 40, 110, Math.round((camera && camera.fov) || baseFov || 55), '°')
      + slider('vc-sens', 'look sensitivity', 20, 200, Math.round(((controls && controls.rotateSpeed) || prof.rotate) * 100), '%')
      + slider('vc-q', 'quality (pixel-ratio)', 50, 200, Math.round(pr * 100), '%')
      + '<div style="color:#6e9e80;margin-top:7px;font-size:10px">adapted for your device — Dr XR</div>';
    var q = function (c) { return pop.querySelector(c); };
    q('.vc-fov').oninput = function () { pop.querySelector('.vc-fov-v').textContent = this.value + '°'; if (camera) { camera.fov = +this.value; camera.updateProjectionMatrix(); } };
    q('.vc-sens').oninput = function () { pop.querySelector('.vc-sens-v').textContent = this.value + '%'; if (controls && 'rotateSpeed' in controls) controls.rotateSpeed = this.value / 100; };
    q('.vc-q').oninput = function () { pop.querySelector('.vc-q-v').textContent = this.value + '%'; if (renderer && renderer.setPixelRatio) renderer.setPixelRatio(this.value / 100); };
  }

  var API = {
    mount: function (T, opts) {
      opts = opts || {}; THREE = T || root.THREE; renderer = opts.renderer; camera = opts.camera; controls = opts.controls; label = opts.label || 'scape';
      detectAndApply(opts.onReady);
      root.__viewcam = API; return API;
    },
    profile: function () { return prof; },
    reapply: apply, classifyDevice: classifyDevice, profileFor: profileFor
  };
  root.ViewCam = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
