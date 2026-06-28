/* handinput.js — HW1 of the Living Hand (plan 25): the gesture brain that makes the blue spectral
 * hand the PRIMAL tool. Reads the 25-joint WebXR hand and classifies pinch / grab(fist) / point, with
 * hysteresis so a gesture doesn't flicker; fires pinchstart/pinchend/grabstart/grabend/point events and
 * a chime + haptic "beep" on commit. Flatscreen fallback: mouse = point, mousedown = pinch — so the
 * same event stream drives desktop. Adapts the Handy.js gesture vocabulary to our global-script stack
 * (no build, no clone). Consumed by HW2 (wrist-palette) + scapes that want hands-first interaction.
 *
 *   var hi = HandInput.mount(THREE, { renderer, domElement, chime, toast });
 *   hi.on('pinchstart', function(e){ ... e.hand (0|1 or 'mouse'), e.joints, e.setRay(raycaster) ... });
 *   hi.update();   // call each frame
 *
 * Pure core (dist / extended / classify / pinchHysteresis) is node-testable: `node handinput.js`.
 */
(function (root) {
  'use strict';

  // ── pure core (no THREE/DOM) ──
  function dist(a, b){ if (!a || !b) return Infinity; var dx=a.x-b.x, dy=a.y-b.y, dz=a.z-b.z; return Math.sqrt(dx*dx+dy*dy+dz*dz); }
  // a finger is "extended" when its tip is meaningfully farther from the wrist than its knuckle is
  function extended(tip, knuckle, wrist, margin){ return dist(tip, wrist) > dist(knuckle, wrist) * (margin || 1.15); }
  // pinch hysteresis: turn ON below `on`, stay until ABOVE `off` (on < off) so it doesn't chatter
  function pinchHysteresis(prev, pinchDist, on, off){ on = on||0.025; off = off||0.035; return prev ? (pinchDist <= off) : (pinchDist <= on); }
  // classify a normalized joint set into raw booleans (pinch here is the bare-threshold form)
  function classify(j, on){
    j = j || {};
    var pd = dist(j.thumbTip, j.indexTip);
    var iE = extended(j.indexTip, j.indexKnuckle, j.wrist);
    var mE = extended(j.middleTip, j.middleKnuckle, j.wrist);
    var rE = extended(j.ringTip, j.ringKnuckle, j.wrist);
    return { pinchDist: pd, pinch: pd <= (on||0.025), point: iE && !mE && !rE, grab: !iE && !mE && !rE, open: iE && mE && rE };
  }

  // ── browser mount ──
  // WebXR hand joint names (W3C Hand Input) we sample
  var NAME = { thumbTip:'thumb-tip', indexTip:'index-finger-tip', indexKnuckle:'index-finger-phalanx-proximal',
    middleTip:'middle-finger-tip', middleKnuckle:'middle-finger-phalanx-proximal',
    ringTip:'ring-finger-tip', ringKnuckle:'ring-finger-phalanx-proximal', wrist:'wrist' };

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var renderer = opts.renderer;
    var chime = opts.chime || root.Chime || null;
    var toast = opts.toast || function(){};
    if (typeof document === 'undefined' || !THREE) return null;

    var handlers = {};   // evt -> [fn]
    function on(evt, fn){ (handlers[evt] || (handlers[evt]=[])).push(fn); return api; }
    function off(evt, fn){ var a=handlers[evt]; if (a){ var i=a.indexOf(fn); if (i>=0) a.splice(i,1); } }
    function emit(evt, e){ var a=handlers[evt]; if (!a) return; for (var i=0;i<a.length;i++){ try { a[i](e); } catch(err){ try{console.error('[handinput]',err);}catch(_){} } } }

    // pull the joints we need out of a three.js hand (returns null if not populated / not hand-tracking)
    function jointsOf(hand){
      if (!hand || !hand.joints) return null;
      var out = {}, k;
      for (k in NAME){ var jt = hand.joints[NAME[k]]; if (!jt || !jt.position) return null; out[k] = jt.position; }
      // require non-degenerate data (joints all at origin = not tracking yet)
      if (dist(out.wrist, out.indexTip) < 1e-4) return null;
      return out;
    }
    // an index-finger ray (origin = index tip, direction = knuckle->tip), written into a raycaster
    function makeSetRay(jm){
      return function(raycaster){
        if (!raycaster || !jm) return false;
        var o = jm.indexTip, k = jm.indexKnuckle;
        raycaster.ray.origin.set(o.x, o.y, o.z);
        raycaster.ray.direction.set(o.x-k.x, o.y-k.y, o.z-k.z).normalize();
        return true;
      };
    }
    function pulse(handIndex){
      try { var s = renderer && renderer.xr && renderer.xr.getSession && renderer.xr.getSession();
        if (!s || !s.inputSources) return;
        for (var i=0;i<s.inputSources.length;i++){ var src=s.inputSources[i]; if (!src.hand) continue;
          var act = src.gamepad && src.gamepad.hapticActuators && src.gamepad.hapticActuators[0];
          if (act && act.pulse) { act.pulse(0.45, 40); break; }
        }
      } catch(e){}
    }
    function beep(handIndex){ if (chime && chime.ping) try { chime.ping(); } catch(e){} pulse(handIndex); }

    // per-hand gesture state (for transitions)
    var st = [ {pinch:false,grab:false}, {pinch:false,grab:false} ];
    function step(handIndex, jm){
      var c = classify(jm), s = st[handIndex];
      var pinched = pinchHysteresis(s.pinch, c.pinchDist);
      var setRay = makeSetRay(jm);
      var base = { hand: handIndex, joints: jm, setRay: setRay, pinchDist: c.pinchDist };
      if (pinched && !s.pinch){ s.pinch = true; beep(handIndex); emit('pinchstart', base); }
      else if (!pinched && s.pinch){ s.pinch = false; emit('pinchend', base); }
      if (c.grab && !s.grab){ s.grab = true; emit('grabstart', base); }
      else if (!c.grab && s.grab){ s.grab = false; emit('grabend', base); }
      if (c.point) emit('point', base);
    }

    function update(){
      if (!renderer || !renderer.xr || !renderer.xr.isPresenting) return;
      for (var i=0;i<2;i++){ var hand = renderer.xr.getHand && renderer.xr.getHand(i); var jm = jointsOf(hand); if (jm) step(i, jm); }
    }

    // ── flatscreen fallback: mouse = point, mousedown = pinch (same event stream) ──
    var dom = opts.domElement, mx = 0, my = 0;
    function flatBase(){ return { hand:'mouse', ndc:{x:mx,y:my}, setRay:function(raycaster){ var cam = opts.camera && opts.camera(); if (!raycaster || !cam) return false; raycaster.setFromCamera({x:mx,y:my}, cam); return true; } }; }
    if (dom){
      dom.addEventListener('pointermove', function(e){ var r = dom.getBoundingClientRect(); mx = ((e.clientX-r.left)/r.width)*2-1; my = -((e.clientY-r.top)/r.height)*2+1; emit('point', flatBase()); });
      dom.addEventListener('pointerdown', function(){ emit('pinchstart', flatBase()); });
      dom.addEventListener('pointerup',   function(){ emit('pinchend', flatBase()); });
    }

    var api = { on: on, off: off, update: update, classify: classify, beep: beep };
    return api;
  }

  var API = { mount: mount, dist: dist, extended: extended, classify: classify, pinchHysteresis: pinchHysteresis, NAME: NAME };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.HandInput = API;

  // ── self-test (node): `node handinput.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var W = {x:0,y:0,z:0};
    function P(d){ return {x:0,y:0,z:d}; }                       // a point d metres out along +z from wrist
    // knuckles ~7cm out; extended tips ~16cm; curled tips ~5cm (folded toward wrist)
    var open = { wrist:W, thumbTip:{x:.06,y:0,z:.10}, indexTip:P(.16), indexKnuckle:P(.07),
      middleTip:P(.17), middleKnuckle:P(.075), ringTip:P(.16), ringKnuckle:P(.07) };
    var c = classify(open);
    assert.strictEqual(c.pinch, false);  assert.strictEqual(c.point, false);  assert.strictEqual(c.grab, false);  assert.strictEqual(c.open, true);
    // pinch: thumb tip meets index tip
    var pinch = JSON.parse(JSON.stringify(open)); pinch.thumbTip = {x:0,y:0,z:.16};   // ~at indexTip
    assert.ok(classify(pinch).pinchDist < 0.025);  assert.strictEqual(classify(pinch).pinch, true);
    // point: index extended, middle+ring curled
    var point = { wrist:W, thumbTip:{x:.06,y:0,z:.05}, indexTip:P(.16), indexKnuckle:P(.07),
      middleTip:P(.05), middleKnuckle:P(.075), ringTip:P(.05), ringKnuckle:P(.07) };
    var pc = classify(point); assert.strictEqual(pc.point, true);  assert.strictEqual(pc.grab, false);
    // fist: index+middle+ring all curled
    var fist = { wrist:W, thumbTip:{x:.03,y:0,z:.03}, indexTip:P(.05), indexKnuckle:P(.07),
      middleTip:P(.05), middleKnuckle:P(.075), ringTip:P(.05), ringKnuckle:P(.07) };
    var fc = classify(fist); assert.strictEqual(fc.grab, true);  assert.strictEqual(fc.point, false);
    // hysteresis: starts below ON, stays through the gap, releases above OFF
    assert.strictEqual(pinchHysteresis(false, 0.030), false);   // not yet (between on/off, was open)
    assert.strictEqual(pinchHysteresis(false, 0.020), true);    // crosses ON
    assert.strictEqual(pinchHysteresis(true,  0.030), true);    // holds in the gap
    assert.strictEqual(pinchHysteresis(true,  0.040), false);   // releases past OFF
    assert.ok(extended(P(.16), P(.07), W) === true && extended(P(.05), P(.07), W) === false);
    assert.strictEqual(Math.round(dist({x:0,y:0,z:0},{x:0,y:0,z:.1})*1000), 100);
    console.log('handinput self-test: 14/14 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
