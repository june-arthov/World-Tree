/* bubble.js — 🫧 the PERSONAL-SPACE BUBBLE (keystone K5 / LAW 1: consent is a primitive, not a
 * policy — laid down while we are small because retrofit is impossible; VRChat/Meta proved it).
 *
 * A per-user sphere of consent: any peer who steps inside your radius FADES (avatar shrinks to a
 * whisper) and their VOICE cuts (per-peer gain → 0, the ear-side hand — your mic keeps sending;
 * only YOUR experience of THEM changes, which is the whole point: the burden of enforcement sits
 * on the system, not the person). Step back out → both restore smoothly. Per-user toggle on a 🫧
 * chip, state persisted (default ON — safety is opt-OUT). Research-shaped: fade+audio-cut inside
 * ~0.6-1.2m is the cross-platform convergent design (OzCHI 2025 lineage).
 *
 *   var bub = Bubble.mount({ peers(), selfPos(), voice(), toast });
 *   bub.update() each frame · bub.isOn() · bub.radius()
 * Pure helper inside(dx,dy,dz,r) is node-testable: `node bubble.js`.
 */
(function (root) {
  'use strict';

  // pure: is a peer inside the bubble? (squared distance, y-forgiving — sitting/standing shouldn't matter)
  function inside(dx, dy, dz, r) { return (dx * dx + dz * dz + (dy * dy) * 0.25) < r * r; }

  var API = { inside: inside };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(inside(0.5, 0, 0.5, 1.2), true, 'close peer is inside');
      assert.strictEqual(inside(2, 0, 0, 1.2), false, 'far peer is outside');
      assert.strictEqual(inside(0, 2.2, 0, 1.2), true, 'height forgiven (y counts quarter-weight)');
      assert.strictEqual(inside(1.19, 0, 0, 1.2), true, 'edge in');
      assert.strictEqual(inside(1.21, 0, 0, 1.2), false, 'edge out');
      console.log('bubble self-test: 5/5 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    var peers = opts.peers || function () { return {}; };
    var selfPos = opts.selfPos || function () { return null; };
    var voiceOf = opts.voice || function () { return null; };
    var toast = opts.toast || function () {};
    var on = (function () { try { return localStorage.getItem('wt_bubble') !== '0'; } catch (e) { return true; } })();   // default ON
    var R = (function () { try { return Math.max(0.4, Math.min(4, +localStorage.getItem('wt_bubble_r') || 1.2)); } catch (e) { return 1.2; } })();

    var chip = document.createElement('div');
    chip.id = 'wt-bubble';
    chip.title = 'personal-space bubble — peers inside your circle fade + go silent (yours alone; click to toggle)';
    chip.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147480900;cursor:pointer;font:800 12px system-ui;padding:7px 12px;border-radius:16px;border:1px solid #6fd8ff55;background:rgba(10,16,30,.85);color:#bfe9ff;user-select:none;';
    function paint() { chip.textContent = on ? '🫧 bubble ' + R + 'm' : '🫧 off'; chip.style.opacity = on ? '1' : '.55'; }
    chip.onclick = function () { on = !on; try { localStorage.setItem('wt_bubble', on ? '1' : '0'); } catch (e) {} paint(); toast(on ? '🫧 bubble on — your circle is yours' : '🫧 bubble off'); if (!on) restoreAll(); };
    document.body.appendChild(chip); paint();

    var dimmed = {};   // id -> true while faded
    function setPeer(id, p, dim) {
      if (dim === !!dimmed[id]) return;
      dimmed[id] = dim || undefined;
      var target = dim ? 0.08 : 1;
      p._bubTarget = target;
      var v = voiceOf(); if (v && v.setPeerGain) v.setPeerGain(id, dim ? 0 : 1);
    }
    function restoreAll() { var ps = peers(); for (var id in ps) setPeer(id, ps[id], false); }

    function update() {
      var me = selfPos(); if (!me) return;
      var ps = peers();
      for (var id in ps) {
        var p = ps[id]; if (!p || !p.g) continue;
        var dim = false;
        if (on && p.g.visible) {
          var gp = p.g.position;
          dim = inside(gp.x - me.x, gp.y - me.y, gp.z - me.z, R);
        }
        setPeer(id, p, dim);
        // smooth scale toward the target (whisper-size inside, full outside)
        if (p._bubTarget != null) {
          var cur = p.g.scale.x, t = p._bubTarget, k = 0.15;
          var nx = cur + (t - cur) * k;
          if (Math.abs(nx - t) < 0.01) { nx = t; if (t === 1) p._bubTarget = null; }
          p.g.scale.setScalar(nx);
        }
      }
    }

    return { update: update, isOn: function () { return on; }, radius: function () { return R; }, el: chip };
  }

  API.mount = mount;
  root.Bubble = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
