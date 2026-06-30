/* hoverlift.js — MB2 of plan 27: "respond before selection." Interactive 3D objects brighten + lift
 * slightly when the pointer/hand-ray hovers them, before any click/pinch — the #1 modern spatial-UI
 * affordance (reduces hesitation, signals "this is alive"). Reusable: the scape feeds the current
 * pointer ray + the candidate objects; hoverlift eases the hovered one up and the rest back down.
 *
 *   var hl = HoverLift.mount(THREE, { targets:function(){ return [obj3d,...]; }, lift:0.08, toast });
 *   hl.update(raycaster, dt)   // raycaster = ray from the active pointer (controller in VR / mouse on
 *                              // flat), or null to clear; dt = frame delta seconds
 *
 * Pure helpers ease / liftScale are node-testable: `node hoverlift.js`.
 */
(function (root) {
  'use strict';

  // pure: critically-ish-damped ease toward target (frame-rate aware)
  function ease(cur, target, dt, rate){ rate = rate==null?12:rate; var k = 1 - Math.exp(-rate * (dt||0.016)); return cur + (target - cur) * k; }
  function liftScale(base, lift, hovered){ return base * (1 + (hovered ? (lift==null?0.08:lift) : 0)); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var targets = opts.targets || function(){ return []; };
    var lift = opts.lift==null ? 0.08 : opts.lift;
    if (!THREE) return null;

    var hoveredId = null;

    // remember an object's resting state once (base scale + emissive intensities)
    function rest(o){
      if (o.userData._hl) return o.userData._hl;
      var ems = [];
      o.traverse(function(c){ var m=c.material; if (m){ var arr=Array.isArray(m)?m:[m]; for (var i=0;i<arr.length;i++){ if (arr[i] && 'emissiveIntensity' in arr[i]) ems.push({ m:arr[i], e0:arr[i].emissiveIntensity }); } } });
      o.userData._hl = { sx:o.scale.x, sy:o.scale.y, sz:o.scale.z, ems:ems, cur:0 };   // cur = 0..1 hover amount
      return o.userData._hl;
    }
    function pick(raycaster, list){
      if (!raycaster) return null;
      // raycast a flat array of the targets' own meshes (recurse, but targets shouldn't carry sprites);
      // callers pass mesh-rooted objects. find the top hit's registered root.
      var hit = raycaster.intersectObjects(list, true);
      for (var i=0;i<hit.length;i++){ var o = hit[i].object; while (o){ if (o.userData && o.userData._hltarget) return o; o = o.parent; } }
      return null;
    }
    function apply(o, dt){
      var r = rest(o), want = (o === hoverObj) ? 1 : 0;
      r.cur = ease(r.cur, want, dt, 14);
      if (r.cur < 0.001 && want === 0){ r.cur = 0; }
      var s = 1 + lift * r.cur;
      o.scale.set(r.sx*s, r.sy*s, r.sz*s);
      for (var i=0;i<r.ems.length;i++){ r.ems[i].m.emissiveIntensity = r.ems[i].e0 + 0.9 * r.cur; }
    }

    var hoverObj = null, tracked = [];
    function update(raycaster, dt){
      var list = targets() || [];
      // tag roots so pick() can resolve a child hit back to the registered object
      for (var i=0;i<list.length;i++){ if (list[i] && !list[i].userData._hltarget){ list[i].userData._hltarget = true; } }
      hoverObj = pick(raycaster, list);
      hoveredId = hoverObj ? (hoverObj.id) : null;
      // ease all currently/previously hovered objects (union of list + last tracked, so leavers settle back)
      var union = list.slice(); for (var t=0;t<tracked.length;t++){ if (union.indexOf(tracked[t])<0) union.push(tracked[t]); }
      for (var j=0;j<union.length;j++){ if (union[j]) apply(union[j], dt||0.016); }
      tracked = list;
    }
    return { update: update, hovered: function(){ return hoverObj; } };
  }

  var API = { mount: mount, ease: ease, liftScale: liftScale };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HoverLift = API;

  // ── self-test (node): `node hoverlift.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    // ease moves toward target and converges
    var v = 0; for (var i=0;i<200;i++) v = ease(v, 1, 0.016, 12); assert.ok(Math.abs(v-1) < 0.01);
    assert.ok(ease(0,1,0.016,12) > 0 && ease(0,1,0.016,12) < 1);     // partial step
    assert.strictEqual(ease(5,5,0.016,12), 5);                        // at target stays
    assert.ok(Math.abs(liftScale(1, 0.08, true) - 1.08) < 1e-9);
    assert.strictEqual(liftScale(2, 0.08, false), 2);                 // not hovered = base
    assert.strictEqual(typeof mount({}), 'object');                   // headless still returns api (THREE provided as {})
    console.log('hoverlift self-test: 6/6 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
