/* field-scale-card.js — the SCALE CARD (tool #4 of X10-FIELD-FORGE-TOOLS.md).
 *
 * Shows a selected asset's scale TRUTH: true size (sizeM → the lexicon's registers:
 * km / R⊕ / LD / AU / sacred cubits / light-time), the drawn size measured from its
 * actual bounding box, the clamp factor, and whether it is at true or scaled.
 * "↺ reset to true" rescales the object so its drawn size equals its honest sizeM.
 *
 * This is the honesty layer from WORLDSCALE.md made into a live control: the view may be
 * clamped (a 52 m ship drawn at 25 km apparent), but the truth is never hidden.
 *
 *   ScaleCard.show(obj, { sizeM, realm, family, name, onReset })
 *   ScaleCard.hide()
 *
 * Node self-test: `node public/dreamfield1/field-scale-card.js`
 */
(function (root) {
  'use strict';

  // ── pure (node-testable) ──────────────────────────────────────────────────
  // L = the lexicon (window.FieldLexicon in the browser; require('./field-lexicon.js') in node).
  // drawnU = the object's current drawn size in realm units (measured, not asserted). Omit → true.
  function scaleReport(L, sizeM, realm, family, drawnU) {
    var a = L.autoScale(sizeM, realm, { family: family });
    var d = drawnU != null ? drawnU : a.trueU;
    var clamp = a.trueU > 0 ? d / a.trueU : 1;
    return {
      trueM: sizeM,
      trueU: a.trueU,
      drawnU: d,
      clamp: clamp,
      mode: clamp > 1.001 ? 'scaled' : 'true',
      realm: realm,
      family: family,
      speak: L.speak(sizeM / 1000)
    };
  }

  // the factor to multiply the object's scale by, so drawnU becomes trueU
  function resetFactor(trueU, drawnU) {
    return drawnU > 1e-12 ? trueU / drawnU : 1;
  }

  var API = { scaleReport: scaleReport, resetFactor: resetFactor };

  // ── node self-test ─────────────────────────────────────────────────────────
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var L = require('./field-lexicon.js');

      // at true size, clamp 1, mode 'true'
      var r = scaleReport(L, 52, 'observer', 'ship');
      assert.ok(Math.abs(r.trueU - 52 / 63710) < 1e-12, 'trueU is sizeM / metersPerUnit');
      assert.strictEqual(r.clamp, 1, 'no override → clamp 1');
      assert.strictEqual(r.mode, 'true');
      assert.ok(r.speak.registers.map(function (x) { return x.unit; }).indexOf('cubit') >= 0,
        'a 52 m ship speaks sacred cubits (the innermost register)');

      // a drawn size of 0.4 u for a 52 m ship is a ~490× clamp
      var r2 = scaleReport(L, 52, 'observer', 'ship', 0.4);
      assert.ok(Math.abs(r2.clamp - 0.4 / (52 / 63710)) < 1e-6, 'drawn 0.4 u → the reported clamp');
      assert.strictEqual(r2.mode, 'scaled');
      assert.ok(Math.abs(resetFactor(r2.trueU, 0.4) * 0.4 - r2.trueU) < 1e-15,
        'resetFactor brings drawn back to true exactly');

      // an island at true size never reads as scaled
      var isl = scaleReport(L, 20000, 'observer', 'island');
      assert.strictEqual(isl.mode, 'true', 'a 20 km island is already true — nothing to clamp');

      console.log('field-scale-card self-test: PASS — scale truth, clamp reported, reset-to-true exact');
    }
    return;
  }

  // ── browser ────────────────────────────────────────────────────────────────
  var _card = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function show(obj, opts) {
    var L = root.FieldLexicon, T = root.THREE;
    opts = opts || {};
    if (!L || !T || !obj) return null;
    var sizeM = opts.sizeM != null ? opts.sizeM
      : (obj.userData && obj.userData.worldtree && obj.userData.worldtree.sizeM);
    if (sizeM == null || !isFinite(sizeM) || sizeM <= 0) return null;
    var realm = opts.realm || 'observer';
    var family = opts.family || 'ship';

    var a = L.autoScale(sizeM, realm, { family: family });
    // measure the drawn size from the object's own bounds (local — parents are identity here)
    var box = new T.Box3().setFromObject(obj);
    var sz = box.getSize(new T.Vector3());
    var drawnU = Math.max(sz.x, sz.y, sz.z);
    var rep = scaleReport(L, sizeM, realm, family, drawnU);

    hide();
    _card = document.createElement('div');
    _card.id = 'scale-card';
    _card.style.cssText = 'position:fixed;right:12px;top:12px;z-index:9400;min-width:220px;max-width:280px;'
      + 'background:rgba(8,14,26,.93);border:1px solid #58e6ff44;border-radius:12px;padding:11px 13px;'
      + 'color:#bfe9f5;font:11px ui-monospace,monospace;backdrop-filter:blur(10px);box-shadow:0 6px 24px rgba(0,0,0,.5)';

    var regs = (rep.speak.registers || []).map(function (r) { return r.text; }).join(' · ');
    var light = rep.speak.light && rep.speak.light.text;

    var html = ''
      + '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px">'
      + '<span style="letter-spacing:.14em;color:#66e0ff;font-size:10px">◈ SCALE</span>'
      + '<span style="flex:1"></span><span id="sc-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div>'
      + '<div style="font-size:9px;color:#5a8a9a">' + esc(opts.name || 'asset') + ' · ' + esc(family) + ' · ' + esc(realm) + '</div>'
      + '<div style="margin-top:6px;font-size:10px;line-height:1.5;color:#bfe9f5">' + esc(regs || '—') + '</div>'
      + (light ? '<div style="margin-top:2px;font-size:9px;color:#4a6a8a">' + esc(light) + '</div>' : '')
      + '<div style="margin-top:8px;display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:9px">'
      + '<div style="color:#5a8a9a">true</div><div style="text-align:right">' + rep.trueM + ' m</div>'
      + '<div style="color:#5a8a9a">drawn</div><div style="text-align:right">' + rep.drawnU.toFixed(4) + ' u</div>'
      + '<div style="color:#5a8a9a">clamp</div><div style="text-align:right;color:' + (rep.clamp > 1.001 ? '#ffd970' : '#7fffd4') + '">'
      + (rep.clamp >= 100 ? Math.round(rep.clamp) + '×' : rep.clamp.toFixed(1) + '×') + '</div>'
      + '<div style="color:#5a8a9a">mode</div><div style="text-align:right;color:' + (rep.mode === 'true' ? '#7fffd4' : '#ffd970') + '">' + rep.mode + '</div>'
      + '</div>'
      + '<button id="sc-reset" style="width:100%;margin-top:8px;padding:6px;border:1px solid #58e6ff33;border-radius:8px;'
      + 'background:rgba(88,230,255,.1);color:#7fffd4;font:600 10px ui-monospace,monospace;cursor:pointer">↺ reset to true</button>';
    _card.innerHTML = html;
    document.body.appendChild(_card);

    _card.querySelector('#sc-x').onclick = hide;
    _card.querySelector('#sc-reset').onclick = function () {
      var k = resetFactor(a.trueU, drawnU);
      if (obj.scale) obj.scale.multiplyScalar(k);
      hide();
      if (opts.onReset) opts.onReset();
    };
    return _card;
  }

  function hide() { if (_card) { _card.remove(); _card = null; } }

  API.show = show; API.hide = hide;
  root.ScaleCard = API;
})(typeof window !== 'undefined' ? window : globalThis);
