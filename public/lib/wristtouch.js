/* wristtouch.js — the LEFT-WRIST touch sub-palette (plan 50 V2). Touch your left wrist with the other
 * hand's fingertips (like tapping a watch) and a small radial of DEV options blooms — a second layer
 * under the main wrist palette, for tools still being developed (👁 Post-FX · 🎛 Settings · 🩺 Diag · 🔧).
 * Hand-tracking (the blue spectral hands): reads both WebXR hands each frame and fires when one hand's
 * index tip comes within a few cm of the OTHER hand's wrist joint. The menu is a DOM radial (shows in VR
 * via dom-overlay AND on flatscreen). Distinct from the controller-ray `wristmenu.js`. Null-guards all.
 *
 *   var wt = WristTouch.mount(THREE, { renderer, items, onSelect, chime, toast, cm });
 *   wt.update()   // call each frame  · wt.open()/close()/toggle() · wt.el · wt.isOpen()
 *
 * Pure helpers dist3 / nearWrist are node-testable: `node wristtouch.js`.
 */
(function (root) {
  'use strict';

  function dist3(a, b) { if (!a || !b) return Infinity; var dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; return Math.sqrt(dx * dx + dy * dy + dz * dz); }
  // true if the fingertip is within `cm` centimetres of the wrist (positions in metres)
  function nearWrist(tip, wrist, cm) { return dist3(tip, wrist) <= (cm || 7) / 100; }

  if (typeof document === 'undefined') {
    var API0 = { dist3: dist3, nearWrist: nearWrist };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(dist3({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.05 }).toFixed(2), '0.05');
      assert.strictEqual(nearWrist({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.05 }, 7), true);   // 5cm < 7cm
      assert.strictEqual(nearWrist({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0.20 }, 7), false);  // 20cm > 7cm
      assert.strictEqual(nearWrist(null, { x: 0, y: 0, z: 0 }, 7), false);
      console.log('wristtouch self-test: 4/4 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {}; THREE = THREE || root.THREE;
    if (typeof document === 'undefined' || !THREE) return null;
    var renderer = opts.renderer || null;
    var items = opts.items || [];
    var onSelect = opts.onSelect || function () {};
    var chime = opts.chime || root.Chime || null;
    var cm = opts.cm || 7;

    var css = document.createElement('style');
    css.textContent = [
      '#wt-wt{position:fixed;left:50%;top:52%;transform:translate(-50%,-50%);z-index:48;display:none;',
      '  background:rgba(10,14,26,.96);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);border:1px solid rgba(159,224,122,.5);',
      '  border-radius:14px;padding:12px;font-family:system-ui,sans-serif;color:#eaf7ff;box-shadow:0 16px 46px rgba(0,0,0,.65);}',
      '#wt-wt.show{display:block;}',
      '#wt-wt h4{margin:0 0 9px;font-size:12px;letter-spacing:1px;color:#9effa0;display:flex;justify-content:space-between;}',
      '#wt-wt .grid{display:flex;gap:8px;flex-wrap:wrap;max-width:280px;}',
      '#wt-wt .it{cursor:pointer;flex:1 0 78px;text-align:center;border:1px solid rgba(159,224,122,.35);border-radius:11px;padding:11px 6px;background:rgba(159,224,122,.08);}',
      '#wt-wt .it .e{font-size:22px;display:block;} #wt-wt .it .l{font-size:11px;color:#bfe0d0;margin-top:3px;}',
      '#wt-wt .it:hover{background:rgba(159,224,122,.2);} #wt-wt .x{cursor:pointer;color:#8fa4c4;}'
    ].join('');
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id = 'wt-wt'; el.className = 'scape-ui';
    el.innerHTML = '<h4>⌚ WRIST · dev options <span class="x">✕</span></h4><div class="grid">' +
      items.map(function (it) { return '<div class="it" data-id="' + it.id + '"><span class="e">' + (it.e || '•') + '</span><span class="l">' + (it.label || it.id) + '</span></div>'; }).join('') + '</div>';
    document.body.appendChild(el);
    var open = false;
    function openM() { open = true; el.classList.add('show'); if (chime && chime.ping) try { chime.ping(); } catch (e) {} }
    function closeM() { open = false; el.classList.remove('show'); }
    function toggle() { open ? closeM() : openM(); }
    el.querySelector('.x').addEventListener('click', closeM);
    Array.prototype.forEach.call(el.querySelectorAll('.it'), function (b) { b.addEventListener('click', function () { closeM(); try { onSelect(b.getAttribute('data-id')); } catch (e) {} }); });

    // ── the gesture: one hand's index tip touches the OTHER hand's wrist ──
    var _armed = true, _wp = new THREE.Vector3(), _tp = new THREE.Vector3();
    function jointPos(hand, name, out) { try { var j = hand && hand.joints && hand.joints[name]; if (!j || !j.getWorldPosition) return null; j.getWorldPosition(out); return out; } catch (e) { return null; } }
    function update() {
      if (!renderer || !renderer.xr || !renderer.xr.isPresenting || !renderer.xr.getHand) return;
      var near = false;
      for (var i = 0; i < 2; i++) {
        var self = renderer.xr.getHand(i), other = renderer.xr.getHand(i ^ 1);
        var tip = jointPos(self, 'index-finger-tip', _tp), wr = jointPos(other, 'wrist', _wp);
        if (tip && wr && nearWrist({ x: tip.x, y: tip.y, z: tip.z }, { x: wr.x, y: wr.y, z: wr.z }, cm)) { near = true; break; }
      }
      if (near && _armed) { _armed = false; openM(); }        // edge-trigger open when fingers meet the wrist
      else if (!near) _armed = true;                          // re-arm once they leave
    }

    return { update: update, open: openM, close: closeM, toggle: toggle, el: el, isOpen: function () { return open; } };
  }

  var API = { mount: mount, dist3: dist3, nearWrist: nearWrist };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WristTouch = API;
})(typeof window !== 'undefined' ? window : globalThis);
