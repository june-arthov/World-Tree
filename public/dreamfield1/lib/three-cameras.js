// three-cameras.js — the three ways to inhabit your own body, as one control.
//
//   camera 1  👁 eyes      — first person, VR-ready (the head-rig `first` mode)
//   camera 2  🛰 orbit     — the editor's eye: top-down exterior, with SCALE-RELATIVE framing —
//                            the default distance is a ratio of the object's scale and focus
//                            (frameDistance), so the camera knows how big the thing you hold is
//   camera 3  🧠 interior  — step inside your own head: `interior` mode + the SOVEREIGN CORE
//
// A small floating selector (bottom-right) that drives the head-rig's setMode, with camera 3
// opening the sovereign core (dreamfield1/lib/sovereign-core.js). Pure `frameDistance` is node-tested;
// the browser half mounts when the head-rig is ready.
(function (root) {
  'use strict';

  // pure — the orbit camera's default distance for an object of bounding RADIUS at a given focus.
  // distance = radius × (2.5 / focus): focus 1 = a natural 2.5× framing, higher focus = tighter.
  function frameDistance(radius, focus) {
    radius = Math.max(Number(radius) || 0, 0.001);
    focus = Math.max(Number(focus) || 1, 0.1);
    return radius * 2.5 / focus;
  }

  var CSS =
    '.cam3{position:fixed;right:12px;bottom:120px;z-index:2147483400;display:flex;flex-direction:column;gap:6px;}' +
    '.cam3 button{width:46px;height:46px;border-radius:50%;border:1px solid rgba(255,255,255,.14);background:rgba(8,10,16,.82);color:#c8ccd0;font-size:19px;cursor:pointer;display:flex;align-items:center;justify-content:center;transition:border-color .25s,box-shadow .25s,transform .15s;}' +
    '.cam3 button:active{transform:scale(.92);}' +
    '.cam3 button.on{border-color:#d4af37;box-shadow:0 0 14px rgba(212,175,55,.45);}' +
    '.cam3 .cam3-lbl{position:absolute;right:54px;white-space:nowrap;font-size:10px;color:#666;background:rgba(8,10,16,.82);border:1px solid rgba(255,255,255,.1);border-radius:6px;padding:3px 7px;opacity:0;pointer-events:none;transition:opacity .2s;}' +
    '.cam3 button:hover + .cam3-lbl{opacity:1;}';

  function ensureCss() {
    if (document.getElementById('cam3-style')) return;
    var s = document.createElement('style');
    s.id = 'cam3-style';
    s.textContent = CSS;
    document.head.appendChild(s);
  }

  function mount(opts) {
    opts = opts || {};
    ensureCss();
    if (document.getElementById('cam3')) return root.__cam3;
    var bar = document.createElement('div');
    bar.className = 'cam3';
    bar.id = 'cam3';
    var defs = [
      { m: 'first', g: '👁', l: 'eyes' },
      { m: 'orbit', g: '🛰', l: 'orbit' },
      { m: 'interior', g: '🧠', l: 'interior' }
    ];
    var buttons = {};
    defs.forEach(function (d) {
      var b = document.createElement('button');
      b.textContent = d.g;
      b.title = d.l;
      b.dataset.mode = d.m;
      b.addEventListener('click', function () { set(d.m); });
      bar.appendChild(b);
      buttons[d.m] = b;
    });
    document.body.appendChild(bar);

    function set(mode) {
      if (root.__headRig && root.__headRig.setMode) { try { root.__headRig.setMode(mode); } catch (e) {} }
      Object.keys(buttons).forEach(function (k) { buttons[k].classList.toggle('on', k === mode); });
      if (mode === 'interior' && root.__sovereignCore) {
        root.__sovereignCore.open(root.__me || null);
      } else if (mode !== 'interior' && root.__sovereignCore) {
        root.__sovereignCore.close();
      }
      return mode;
    }

    root.__cam3 = { set: set, frameDistance: frameDistance, bar: bar };
    return root.__cam3;
  }

  root.ThreeCameras = { mount: mount, frameDistance: frameDistance };

  // self-boot when the head-rig is ready (the field loads it late)
  var _tries = 0;
  (function boot() {
    if (root.__headRig) {
      if (!root.__cam3) mount({});
    } else if (++_tries < 300) setTimeout(boot, 500);
  })();

  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, frameDistance: frameDistance };

  // node self-test (pure math only)
  if (typeof require !== 'undefined' && require.main === module) {
    var a = frameDistance(10, 1);    // 10 × 2.5 = 25
    var b = frameDistance(10, 2);    // 10 × 1.25 = 12.5 (tighter)
    var c = frameDistance(0, 1);     // clamped to 0.001 × 2.5
    var d = frameDistance(100, 5);   // 100 × 0.5 = 50
    var ok = Math.abs(a - 25) < 1e-9 && Math.abs(b - 12.5) < 1e-9 && c > 0 && c < 0.01 && Math.abs(d - 50) < 1e-9;
    console.log(ok ? '🟢 three-cameras PASS — frameDistance ' + a + ' / ' + b + ' / ' + d : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
