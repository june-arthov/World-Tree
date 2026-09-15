/* xrmode.js — MR1 of plan 31: one entry point for BOTH immersive-vr and immersive-ar (passthrough).
 * Bridge-UI (plan 27): every scape gets VR + Passthrough from one include instead of a bespoke
 * enterVR(). Passthrough = an `immersive-ar` session on the Quest — the real room shows wherever we
 * render transparent, so on MR entry we drop fog + scene.background and clear at alpha 0 (and let the
 * scape hide its skydome/floor via onEnterMR), restoring everything on exit/error.
 *
 *   var xr = XRMode.mount({ renderer, scene, toast, camera(), onEnterMR, onExit });
 *   xr.buttons(hostEl)        // renders 🥽 Enter VR / 🫧 Enter Passthrough per device support
 *   xr.enter('vr'|'ar')       // request the session, apply/restore the transparent blend for 'ar'
 *   xr.isMR()                 // true while in a passthrough session
 *
 * Blend mode is fixed at session start, so passthrough is an ENTRY choice (can't toggle mid-session).
 * Pure helpers supportSet / sessionOpts / modeLabel are node-testable: `node xrmode.js`.
 */
(function (root) {
  'use strict';

  // which mode buttons to show given device support (VR first as primary)
  function supportSet(vrOk, arOk) { var m = []; if (vrOk) m.push('vr'); if (arOk) m.push('ar'); return m; }
  // requestSession options per mode (features identical; the MODE is what enables passthrough)
  function sessionOpts(mode) {
    var o = { optionalFeatures: ['local-floor', 'hand-tracking', 'dom-overlay'] };
    if (typeof document !== 'undefined') o.domOverlay = { root: document.body };
    return o;   // mode 'ar' vs 'vr' is passed as requestSession's first arg, not here
  }
  function xrMode(mode) { return mode === 'ar' ? 'immersive-ar' : 'immersive-vr'; }
  function modeLabel(mode) { return mode === 'ar' ? '🫧 Enter Passthrough' : '🥽 Enter VR'; }

  function mount(opts) {
    opts = opts || {};
    var renderer = opts.renderer, scene = opts.scene;
    var toast = opts.toast || function (m) { try { console.log('[xrmode]', m); } catch (e) {} };
    var onEnterMR = opts.onEnterMR || function () {};
    var onExit = opts.onExit || function () {};
    if (typeof navigator === 'undefined') return null;

    var support = { vr: false, ar: false }, mr = false, saved = null;

    function detect() {
      if (!navigator.xr || !navigator.xr.isSessionSupported) return Promise.resolve(support);
      return Promise.all([
        navigator.xr.isSessionSupported('immersive-vr').then(function (v) { support.vr = !!v; }).catch(function () {}),
        navigator.xr.isSessionSupported('immersive-ar').then(function (v) { support.ar = !!v; }).catch(function () {})
      ]).then(function () { return support; });
    }

    // make the world transparent so passthrough shows; remember what we changed
    function applyMR() {
      if (!renderer || !scene) return;
      saved = { fog: scene.fog, bg: scene.background, alpha: (renderer.getClearAlpha ? renderer.getClearAlpha() : 1) };
      scene.fog = null; scene.background = null;
      try { renderer.setClearAlpha(0); } catch (e) {}
      mr = true; try { onEnterMR(); } catch (e) {}
    }
    function restore() {
      if (saved && renderer && scene) {
        scene.fog = saved.fog; scene.background = saved.bg;
        try { renderer.setClearAlpha(saved.alpha == null ? 1 : saved.alpha); } catch (e) {}
      }
      saved = null; if (mr) { mr = false; try { onExit(); } catch (e) {} }
    }

    function enter(mode) {
      if (!navigator.xr) { toast('no WebXR here'); return; }
      if (mode === 'ar' && renderer) { applyMR(); }
      navigator.xr.requestSession(xrMode(mode), sessionOpts(mode)).then(function (s) {
        try { renderer.xr.setSession(s); } catch (e) {}
        window.__XR_PRESENTING = true;   // net.js versionGuard defers the upgrade-reload while presenting
        s.addEventListener('end', function () { window.__XR_PRESENTING = false; });
        s.addEventListener('end', restore);
        toast(mode === 'ar' ? '🫧 passthrough on — your room is the stage' : '🥽 VR');
      }).catch(function () { restore(); toast((mode === 'ar' ? 'passthrough' : 'VR') + ' failed'); });
    }

    function buttons(host) {
      if (typeof document === 'undefined' || !host) return;
      detect().then(function (sup) {
        var modes = supportSet(sup.vr, sup.ar);
        host.innerHTML = '';
        if (!modes.length) { host.style.display = 'none'; return; }
        host.style.display = '';
        modes.forEach(function (m) {
          var b = document.createElement('button'); b.className = 'wt-xr-btn'; b.dataset.mode = m; b.textContent = modeLabel(m);
          b.addEventListener('click', function () { enter(m); });
          host.appendChild(b);
        });
      });
    }

    return { detect: detect, buttons: buttons, enter: enter, isMR: function () { return mr; }, support: function () { return support; } };
  }

  var API = { mount: mount, supportSet: supportSet, sessionOpts: sessionOpts, modeLabel: modeLabel, xrMode: xrMode };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.XRMode = API;

  // ── self-test (node): `node xrmode.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    assert.deepStrictEqual(supportSet(true, true), ['vr', 'ar']);   // VR first, then passthrough
    assert.deepStrictEqual(supportSet(true, false), ['vr']);
    assert.deepStrictEqual(supportSet(false, true), ['ar']);
    assert.deepStrictEqual(supportSet(false, false), []);
    assert.strictEqual(xrMode('ar'), 'immersive-ar');
    assert.strictEqual(xrMode('vr'), 'immersive-vr');
    assert.ok(sessionOpts('ar').optionalFeatures.indexOf('local-floor') >= 0);
    assert.match(modeLabel('ar'), /Passthrough/);
    assert.match(modeLabel('vr'), /VR/);
    assert.strictEqual(typeof mount({}), 'object');   // no navigator in node -> null (typeof null==='object')
    console.log('xrmode self-test: 10/10 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
