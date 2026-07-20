/* vr-fx.js — VR post-FX PARITY POLICY (rnd/VR-FX-PARITY.md, bd f6c, Layer 1).
 *
 * Goal (master): the VR cameras should mirror the flat editor camera's post-FX (bloom / SSAO /
 * CameraFX grade / tone+exposure), CONSISTENT across all hardware. The hard render path (running
 * the composer through the WebXR framebuffer) is Layer 2 — needs the desktop render lane (Fable)
 * + real-headset eyes, and no WebXR device exists in headless, so it ships OFF until verified.
 *
 * THIS lib is the buildable, node-verifiable Layer 1: ONE place that decides, per GPU tier, WHICH
 * effects VR should attempt — so identical hardware gets the identical look (consistency) and cost
 * scales down for standalone. Layer 2's render() will consult policyFor() to pick its passes.
 *
 *   VrFx.mount()                      -> the singleton (idempotent; self-mounts)
 *   window.__vrfx.policyFor(tier)     -> { bloom, bloomScale, ssao, camfx, exposure, label }
 *   window.__vrfx.tier()              -> current hardware tier (reuses perfscope's detection)
 *   window.__vrfx.plan()             -> policy for the current tier (what VR would run right now)
 *   window.__vrfx.enabled            -> false until the XR render path is hardware-verified
 *   window.__vrfx.setRender(fn)       -> Layer 2 plugs its XR-safe render here; :6271 calls render()
 *   window.__vrfx.render()            -> Layer 2 path if enabled+wired, else false (caller falls back)
 *
 * Tone+exposure already carry into VR (renderer-level, applies to renderer.render) — policy only
 * governs the composer-only passes (bloom/ssao/camfx) that the bare VR path currently loses.
 */
(function (root) {
  'use strict';
  if (root.VrFx) return;

  // per-tier FX plan. tier1 = PCVR / desktop GPU (full parity); tier2 = Quest3 / mid (drop the
  // priciest pass, AO; cheaper bloom); tier3 = standalone / mobile (keep only the cheap fullscreen
  // grade — no glow/AO). exposure is renderer-level so it always carries; listed for completeness.
  var POLICY = {
    1: { bloom: true,  bloomScale: 1.0, ssao: true,  camfx: true, exposure: true, label: 'PCVR — full parity' },
    2: { bloom: true,  bloomScale: 0.6, ssao: false, camfx: true, exposure: true, label: 'mid/Quest3 — bloom+grade, no AO' },
    3: { bloom: false, bloomScale: 0.0, ssao: false, camfx: true, exposure: true, label: 'standalone — grade only' }
  };

  function detectTierFallback() {
    var mem = (root.navigator && navigator.deviceMemory) || 0, gl = '';
    try {
      var c = document.createElement('canvas'), g = c.getContext('webgl') || c.getContext('experimental-webgl');
      var e = g && g.getExtension('WEBGL_debug_renderer_info');
      if (e) gl = String(g.getParameter(e.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    } catch (x) {}
    var mobile = /adreno|mali|apple gpu|powervr/.test(gl) || (root.navigator && /Mobi|Android|OculusBrowser|Quest/i.test(navigator.userAgent || ''));
    return mobile ? (mem && mem >= 6 ? 2 : 3) : (mem && mem <= 4 ? 2 : 1);
  }

  function mount() {
    if (root.__vrfx) return root.__vrfx;
    var _render = null;   // Layer 2 plugs the XR-safe render here
    var api = {
      enabled: false,     // flips true only when the XR render path is verified on a real headset
      POLICY: POLICY,
      policyFor: function (tier) { return POLICY[tier] || POLICY[2]; },
      // reuse perfscope's tier detection when present (single source of truth), else fall back
      tier: function () {
        try { if (root.__perfscope && root.__perfscope.tier && root.__perfscope.tier.tier) return root.__perfscope.tier.tier; } catch (e) {}
        return detectTierFallback();
      },
      plan: function () { return api.policyFor(api.tier()); },
      describe: function () { var p = api.plan(); return 'VR-FX tier ' + api.tier() + ' — ' + p.label + ' (' + (api.enabled ? 'ON' : 'OFF until hardware-verified') + ')'; },
      setRender: function (fn) { _render = (typeof fn === 'function') ? fn : null; return !!_render; },
      // the :6271 hook calls this; returns true if Layer 2 handled the frame, false → caller does bare render
      render: function () { if (!api.enabled || !_render) return false; try { _render(api.plan()); return true; } catch (e) { return false; } }
    };
    root.__vrfx = api;
    return api;
  }

  root.VrFx = { mount: mount, POLICY: POLICY };
  if (typeof module !== 'undefined' && module.exports) root.VrFx.detectTierFallback = detectTierFallback, module.exports = root.VrFx;
  if (typeof document !== 'undefined') { try { mount(); } catch (e) {} }
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/vr-fx.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  var VrFx = module.exports;
  assert.ok(VrFx && typeof VrFx.mount === 'function', 'exports.mount');
  // policy shape + tier consistency: higher tier = more FX; standalone drops bloom+ssao, keeps grade
  var t1 = VrFx.POLICY[1], t2 = VrFx.POLICY[2], t3 = VrFx.POLICY[3];
  assert.ok(t1.bloom && t1.ssao && t1.camfx, 'tier1 full parity');
  assert.ok(t2.bloom && !t2.ssao && t2.camfx, 'tier2 drops AO, keeps bloom+grade');
  assert.ok(!t3.bloom && !t3.ssao && t3.camfx, 'tier3 grade-only');
  assert.ok(t1.bloomScale >= t2.bloomScale && t2.bloomScale >= t3.bloomScale, 'bloom cost scales down by tier');
  // headless mount (no document) → mount() still returns an api object with a safe render()
  var api = VrFx.mount();
  assert.strictEqual(api.enabled, false, 'ships OFF until hardware-verified');
  assert.strictEqual(api.render(), false, 'render() no-ops (false) when disabled → caller falls back to bare render');
  assert.ok(api.policyFor(1).camfx === true && api.policyFor(999).label, 'policyFor valid + defaults');
  api.enabled = true; api.setRender(function (plan) { return plan.bloom; });
  assert.strictEqual(api.render(), true, 'render() delegates to the wired fn when enabled');
  console.log('vr-fx self-test: 6/6 OK');
}
