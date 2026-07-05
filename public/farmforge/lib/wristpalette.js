/* wristpalette.js — HW2 of the Living Hand (plan 25): the wrist-palette carousel.
 * A small billboard button rides your (left) wrist/controller; point the other hand at it and pinch
 * — it BEEPS and blooms into a carousel of doors you choose from: 🧠 Mind-node · 🌐 Environment ·
 * 🖥 Terminal · 💬 Chat · 🖥️ Screen-share · 🖼 Media. Choosing fires onSelect(id); the scape maps that
 * to the real action. The carousel is a DOM panel (so it shows in VR via dom-overlay AND on flatscreen);
 * the wrist button is a billboarded Mesh (Mesh.raycast — works with the manual VR controller/hand ray,
 * no raycaster.camera needed). Reuses chime for the beep.
 *
 *   var wp = WristPalette.mount(THREE, { host, items, onSelect, chime, toast, camera });
 *     host   = Object3D the 3D wrist button rides (e.g. the left controller) — optional (flatscreen-only if absent)
 *     items  = [{ id, e, label }]
 *   wp.toggle()/open()/close()   · wp.hitButton(raycaster) -> bool (call from the scape's select ray)
 *   wp.update()                  · wp.el (the DOM carousel)
 *
 * Pure helper stepIdx(i,dir,n) is node-testable: `node wristpalette.js`.
 */
(function (root) {
  'use strict';

  // pure: wrap a carousel index by dir (+1/-1) over n items
  function stepIdx(i, dir, n){ if (!n) return 0; return ((i + dir) % n + n) % n; }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var items = opts.items || [];
    var onSelect = opts.onSelect || function(){};
    var chime = opts.chime || root.Chime || null;
    var toast = opts.toast || function(){};
    var renderer = opts.renderer || null;   // for the haptic buzz on open/choose (optional)
    function buzz(strength, ms){ if (renderer && root.Haptics) root.Haptics.buzz(renderer, { strength: strength, ms: ms }); }
    if (typeof document === 'undefined' || !THREE) return null;

    var idx = 0;

    // ── DOM carousel (dom-overlay in VR, normal on flatscreen) ──
    var css = document.createElement('style');
    css.textContent = [
      '#wt-wp{position:fixed;left:50%;bottom:84px;transform:translateX(-50%);z-index:47;display:none;',
        'background:rgba(10,18,26,.97);border:1px solid rgba(111,216,255,.5);border-radius:16px;padding:12px 14px;',
        'font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 18px 50px rgba(0,0,0,.65);}',
      '#wt-wp.show{display:flex;align-items:center;gap:10px;}',
      '#wt-wp .arrow{cursor:pointer;border:1px solid #2f3a4a;background:#16202c;color:#9fe6ff;border-radius:10px;font-size:18px;padding:8px 12px;}',
      '#wt-wp .stage{display:flex;gap:8px;align-items:center;}',
      '#wt-wp .it{cursor:pointer;border:1px solid #2f3a4a;background:#101a26;border-radius:13px;padding:10px 10px;width:70px;text-align:center;opacity:.55;transition:.12s;}',
      '#wt-wp .it.on{opacity:1;border-color:#bfefff;background:linear-gradient(#163243,#0e2230);box-shadow:0 0 14px rgba(111,216,255,.4);transform:translateY(-3px);}',
      '#wt-wp .it .e{font-size:26px;line-height:1;}',
      '#wt-wp .it .l{font-size:10px;color:#bcd6ee;margin-top:4px;}'
    ].join('');
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id = 'wt-wp';
    document.body.appendChild(el);
    function render(){
      var h = '<div class="arrow" data-d="-1">◀</div><div class="stage">';
      items.forEach(function(it, i){ h += '<div class="it'+(i===idx?' on':'')+'" data-i="'+i+'"><div class="e">'+it.e+'</div><div class="l">'+it.label+'</div></div>'; });
      h += '</div><div class="arrow" data-d="1">▶</div>';
      el.innerHTML = h;
      Array.prototype.forEach.call(el.querySelectorAll('.arrow'), function(a){ a.addEventListener('click', function(){ idx = stepIdx(idx, +a.dataset.d, items.length); render(); }); });
      Array.prototype.forEach.call(el.querySelectorAll('.it'), function(d){ d.addEventListener('click', function(){ var i=+d.dataset.i; if (i===idx){ choose(); } else { idx=i; render(); } }); });
    }
    function choose(){ var it = items[idx]; if (!it) return; close(); if (chime && chime.ping) try { chime.ping(); } catch(e){} buzz(0.6, 45); onSelect(it.id); }
    function open(){ render(); el.classList.add('show'); if (chime && chime.ping) try { chime.ping(); } catch(e){} buzz(0.4, 30); }
    function close(){ el.classList.remove('show'); }
    function toggle(){ if (el.classList.contains('show')) close(); else open(); }

    // ── 3D wrist button (rides host; pointable by the other hand's ray) ──
    var button = null;
    if (opts.host){
      var cv = document.createElement('canvas'); cv.width = cv.height = 128; var x = cv.getContext('2d');
      x.fillStyle = 'rgba(8,20,30,.9)'; x.beginPath(); x.arc(64,64,58,0,Math.PI*2); x.fill();
      x.strokeStyle = '#6fd8ff'; x.lineWidth = 5; x.stroke();
      x.font = '60px serif'; x.textAlign='center'; x.textBaseline='middle'; x.fillText('✋', 64, 66);
      button = new THREE.Mesh(new THREE.CircleGeometry(.053, 24), new THREE.MeshBasicMaterial({ map:new THREE.CanvasTexture(cv), transparent:true, opacity:0.92, depthTest:false, side:THREE.DoubleSide }));
      button.position.set(0, 0.04, 0.06);   // on the back of the wrist
      button.userData = { wristpalette:true }; button.renderOrder = 6;
      opts.host.add(button);
    }
    // pure hit test (no side effect) — used for both hover-indicate and select
    function hitTest(raycaster){ if (!button || !raycaster) return false; var h = raycaster.intersectObject(button, false); return !!(h && h.length); }
    function hitButton(raycaster){ if (hitTest(raycaster)){ open(); return true; } return false; }
    var _hov = false;
    function setHover(on){ if (!button || on === _hov) return; _hov = on; button.scale.setScalar(on ? 1.35 : 1); if (button.material) button.material.opacity = on ? 1 : 0.92; if (on) buzz(0.2, 15); }
    function update(){ if (button && opts.camera){ var c = opts.camera(); if (c) button.lookAt(c.getWorldPosition(new THREE.Vector3())); } }

    return { toggle: toggle, open: open, close: close, hitButton: hitButton, hitTest: hitTest, setHover: setHover, update: update, el: el, button: button };
  }

  var API = { mount: mount, stepIdx: stepIdx };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.WristPalette = API;

  // ── self-test (node): `node wristpalette.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(stepIdx(0, 1, 5), 1);
    assert.strictEqual(stepIdx(4, 1, 5), 0);     // wrap forward
    assert.strictEqual(stepIdx(0, -1, 5), 4);    // wrap backward
    assert.strictEqual(stepIdx(2, -1, 5), 1);
    assert.strictEqual(stepIdx(3, 0, 5), 3);     // no move
    assert.strictEqual(stepIdx(0, 1, 0), 0);     // empty -> 0 (no divide-by-zero)
    console.log('wristpalette self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
