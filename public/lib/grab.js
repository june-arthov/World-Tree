/* grab.js — HW3 of plan 25: grab & place, in BOTH input modes. Point a controller/hand at a grabbable
 * object and hold: CONTROLLERS use grip/SQUEEZE (trigger stays free for tap); HAND-TRACKING uses a
 * PINCH (which fires 'select', since a hand has no grip button). The object attaches to your hand,
 * follows you, and drops where you let go; the move broadcasts so peers see it (room-object-sync
 * 'update'). The pinch path only grabs when actually over a grabbable — otherwise the pinch stays a
 * normal tap — and release is guarded per grab-mode so a pinch never drops a squeeze-held object.
 *
 *   var grab = Grab.mount(THREE, { renderer, scene, grabbables:fn->[root3d], idOf:fn(root)->id|null,
 *                                  onMove:fn(id,[x,y,z]), toast });
 *   grab.update(dt)   // live-syncs held objects (throttled) so peers see the drag, not just the drop
 *
 * Pure helper withinReach(a,b,r) is node-testable: `node grab.js`.
 */
(function (root) {
  'use strict';

  function withinReach(a, b, r){ if (!a || !b) return false; var dx=a.x-b.x, dy=a.y-b.y, dz=a.z-b.z; return (dx*dx+dy*dy+dz*dz) <= (r||0.25)*(r||0.25); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var renderer = opts.renderer, scene = opts.scene;
    var grabbables = opts.grabbables || function(){ return []; };
    var idOf = opts.idOf || function(){ return null; };
    var onMove = opts.onMove || function(){};
    var onRelease = opts.onRelease || function(){};   // HND3: (root,[vx,vy,vz],id) on a fast release = a throw
    var toast = opts.toast || function(){};
    if (!THREE || !renderer || !renderer.xr || !scene) return null;

    var held = [null, null], orig = [null, null], mode = [null, null];   // per hand: grabbed root, its original parent, how it was grabbed ('squeeze'|'pinch')
    var _tm = new THREE.Matrix4(), _ray = new THREE.Raycaster(), _v = new THREE.Vector3();
    var _prev = [null, null], _vel = [new THREE.Vector3(), new THREE.Vector3()];   // hand velocity for throws

    // raycast ONLY mesh descendants of grabbables (never Sprites — Sprite.raycast needs a camera the
    // manual controller ray lacks) and resolve a hit back to its registered grabbable root.
    function pickRoot(ctrl){
      var roots = grabbables() || []; if (!roots.length) return null;
      for (var i=0;i<roots.length;i++){ if (roots[i] && !roots[i].userData._grab) roots[i].userData._grab = true; }
      var meshes = []; for (var r=0;r<roots.length;r++){ if (roots[r]) roots[r].traverse(function(c){ if (c.isMesh) meshes.push(c); }); }
      _tm.identity().extractRotation(ctrl.matrixWorld);
      _ray.ray.origin.setFromMatrixPosition(ctrl.matrixWorld);
      _ray.ray.direction.set(0,0,-1).applyMatrix4(_tm);
      var hit = _ray.intersectObjects(meshes, false);
      for (var h=0;h<hit.length;h++){ var o = hit[h].object; while (o){ if (o.userData && o.userData._grab) return o; o = o.parent; } }
      return null;
    }
    function grab(i, ctrl, how){
      if (held[i]) return;
      var rt = pickRoot(ctrl); if (!rt) return;
      if (!idOf(rt)) return;                 // only grab things we can identify + sync
      orig[i] = rt.parent || scene;
      ctrl.attach(rt);                        // reparent preserving world transform -> follows the hand
      held[i] = rt; mode[i] = how;
      if (root.Chime) root.Chime.ping();
      if (root.Haptics) root.Haptics.buzz(renderer, { hand: i, strength: 0.7, ms: 55 });   // felt grab
      toast('✊ grabbed — ' + (how === 'pinch' ? 'open your hand to place' : 'release to place'));
    }
    function release(i){
      var rt = held[i]; if (!rt) return;
      (orig[i] || scene).attach(rt);          // back to its world, where you dropped it
      rt.getWorldPosition(_v);
      var v = _vel[i], sp = Math.sqrt(v.x*v.x + v.y*v.y + v.z*v.z);
      held[i] = null; orig[i] = null; mode[i] = null; _prev[i] = null;
      if (root.Haptics) root.Haptics.buzz(renderer, { hand: i, strength: 0.35, ms: 30 });   // felt release
      try { onMove(idOf(rt), [+_v.x.toFixed(3), +_v.y.toFixed(3), +_v.z.toFixed(3)]); } catch(e){}
      if (sp > 0.8) { try { onRelease(rt, [v.x, v.y, v.z], idOf(rt)); } catch(e){} }   // flung -> physics takes over
      _vel[i].set(0,0,0);
    }

    for (var i=0;i<2;i++){ (function(i){
      var c = renderer.xr.getController(i);
      // CONTROLLERS: grip/squeeze grabs (trigger stays free for tap/select).
      c.addEventListener('squeezestart', function(){ grab(i, c, 'squeeze'); });
      c.addEventListener('squeezeend',   function(){ if (mode[i] === 'squeeze') release(i); });
      // HAND-TRACKING: a pinch fires 'select' (there's no grip). Treat it as a grab ONLY when this input
      // is a HAND and it's actually over a grabbable (pickRoot succeeds) — otherwise grab() no-ops and the
      // pinch propagates as a normal tap. Guard release to the pinch so it never drops a squeeze-held object.
      c.addEventListener('selectstart', function(e){ if (e && e.data && e.data.hand) grab(i, c, 'pinch'); });
      c.addEventListener('selectend',   function(){ if (mode[i] === 'pinch') release(i); });
    })(i); }

    // live drag sync (throttled) so peers see the object move while held, not only on drop
    var acc = 0;
    function update(dt){
      dt = dt || 0.016;
      // track hand velocity every frame (for throws) — unthrottled
      for (var v0=0; v0<2; v0++){ var h = held[v0]; if (!h) { _prev[v0] = null; continue; } h.getWorldPosition(_v);
        if (_prev[v0]) _vel[v0].set((_v.x-_prev[v0].x)/dt, (_v.y-_prev[v0].y)/dt, (_v.z-_prev[v0].z)/dt);
        (_prev[v0] || (_prev[v0] = new THREE.Vector3())).copy(_v); }
      acc += dt; if (acc < 0.12) return; acc = 0;   // throttle the peer sync only
      for (var i=0;i<2;i++){ var rt = held[i]; if (!rt) continue; rt.getWorldPosition(_v);
        try { onMove(idOf(rt), [+_v.x.toFixed(3), +_v.y.toFixed(3), +_v.z.toFixed(3)]); } catch(e){} }
    }
    return { update: update, held: function(){ return held[0] || held[1]; } };
  }

  var API = { mount: mount, withinReach: withinReach };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Grab = API;

  // ── self-test (node): `node grab.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(withinReach({x:0,y:0,z:0},{x:0,y:0,z:0.2}, 0.25), true);
    assert.strictEqual(withinReach({x:0,y:0,z:0},{x:0,y:0,z:0.5}, 0.25), false);
    assert.strictEqual(withinReach(null,{x:0,y:0,z:0}), false);
    assert.strictEqual(withinReach({x:1,y:1,z:1},{x:1,y:1,z:1}, 0.25), true);   // same point
    assert.strictEqual(mount({}), null);   // headless (no renderer.xr) -> null
    console.log('grab self-test: 5/5 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
