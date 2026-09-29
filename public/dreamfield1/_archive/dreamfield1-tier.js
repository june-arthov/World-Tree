/* dreamfield1-tier.js — Plan 18 Phase 8: lightweight device performance tier probe.
 * Detects GPU class, memory pressure, cores, and mobile/VR signals. Returns 'low', 'mid', or 'high'.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined') {
    root.Dreamfield1Tier = { detect: function () { return 'mid'; } };
    return;
  }

  function getGPU() {
    try {
      var c = document.createElement('canvas');
      var gl = c.getContext('webgl') || c.getContext('experimental-webgl');
      if (!gl) return { tier: 'low' };
      var dbg = gl.getExtension('WEBGL_debug_renderer_info');
      var vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : 'unknown';
      var renderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : 'unknown';
      var low = /swiftshader|llvmpipe|software|microsoft basic render/i.test(renderer);
      var mobile = /mali|adreno|powervr|apple gpu/i.test(renderer);
      return { vendor: vendor, renderer: renderer, low: low, mobile: mobile };
    } catch (e) { return { tier: 'low' }; }
  }

  function detect() {
    var gpu = getGPU();
    if (gpu.tier) return gpu.tier;

    var mem = navigator.deviceMemory || 4;
    var cores = navigator.hardwareConcurrency || 2;
    var ua = navigator.userAgent || '';
    var vr = /Quest|Oculus/i.test(ua);
    var mobileUA = /Mobi|Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(ua);
    var touch = 'ontouchstart' in window || navigator.maxTouchPoints > 1;
    var mobile = mobileUA && touch;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (gpu.low || mem <= 2 || cores <= 2 || (mobile && mem <= 3)) return 'low';
    if (gpu.mobile || mobile || mem <= 4 || dpr < 2) return 'mid';
    return 'high';
  }

  root.Dreamfield1Tier = {
    detect: detect,
    label: function () { return detect(); }
  };
})(typeof window !== 'undefined' ? window : globalThis);
