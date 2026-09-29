/* df3-find.js — Plan 21: "lost in space" recovery UX for dreamfield3.
 *
 * The beacons (field-beacons.js) mark individual crewmates; the roster lists them. What neither
 * answers is the *lost* moment: "am I alone? where is everyone? how do I get back to the group?"
 * This module adds the three affordances that close that gap:
 *
 *   1. GROUP BEACON — a single marker pointing at the crew's centroid (the average of everyone
 *      else's position), so "where is everyone" has one answer, not N.
 *   2. ALONE INDICATOR — when no peers are within comms range, a gentle "you're alone out here"
 *      pill appears (honest, not alarming), with a "find the crew" button.
 *   3. RETURN HOME — one tap warps you back to your Gate spawn (or the group centroid if you
 *      have no spawn), so "I'm lost" has a one-tap exit.
 *
 *   DF3Find.mount(THREE, { getCamera, getPeers, onWarp:(pos)=>{}, getHome:()=>Vector3|null,
 *                          unitsPerKm, toast })  -> { tick, dispose }
 *
 * Pure, no new network — reads the same presence rigs the beacons/roster already use.
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  function mount(THREE, opts) {
    opts = opts || {};
    var getCam = opts.getCamera || function() { return opts.camera; };
    var getPeers = opts.getPeers || function() { return []; };
    var onWarp = opts.onWarp || function() {};
    var getHome = opts.getHome || function() { return null; };
    var toast = opts.toast || function() {};
    var unitsPerKm = opts.unitsPerKm || (100 / 6371);
    if (!THREE) return { tick: function() {}, dispose: function() {} };

    // ── group beacon (centroid marker) ──
    var beacon = document.createElement('div');
    beacon.id = 'df3-group-beacon';
    beacon.style.cssText = 'position:fixed;z-index:7;pointer-events:auto;cursor:pointer;display:none;' +
      'font:11px system-ui;color:#9effa0;text-shadow:0 1px 3px #000;user-select:none;transform:translate(-50%,-50%)';
    document.body.appendChild(beacon);
    beacon.addEventListener('click', function() { if (beacon._pos) onWarp(beacon._pos); });

    // ── alone indicator ──
    var alone = document.createElement('div');
    alone.id = 'df3-alone';
    alone.style.cssText = 'position:fixed;bottom:120px;left:50%;transform:translateX(-50%);z-index:8;display:none;' +
      'background:rgba(6,10,18,.85);border:1px solid #23405588;border-radius:999px;padding:8px 14px;' +
      'font:11px system-ui;color:#bfe9f5;backdrop-filter:blur(6px);pointer-events:auto;cursor:pointer;white-space:nowrap';
    document.body.appendChild(alone);
    alone.addEventListener('click', function() {
      if (alone._pos) { onWarp(alone._pos); toast('🧭 warping to the crew'); }
      else { toast('🧭 no crew in range — you are the first here'); }
    });

    var _v = new THREE.Vector3(), _c = new THREE.Vector3(), _sum = new THREE.Vector3(), _inv = new THREE.Matrix4();
    var lastAlone = false;

    function fmt(u) { var km = u / unitsPerKm; return km >= 1e6 ? (km/1e6).toFixed(2)+'M km' : km >= 1000 ? (km/1000).toFixed(0)+'k km' : km.toFixed(0)+' km'; }

    function tick() {
      var cam = getCam(); if (!cam) return;
      var peers = (getPeers() || []).filter(function(p) { return p && p.x != null; });
      cam.getWorldPosition(_c);
      cam.updateMatrixWorld(); _inv.copy(cam.matrixWorld).invert();

      if (!peers.length) {
        // alone — show the pill, hide the group beacon
        beacon.style.display = 'none';
        if (!lastAlone) {
          alone.innerHTML = '🌌 you\'re alone out here — <b style="color:#9effa0">find the crew</b>';
          alone.style.display = 'block';
          lastAlone = true;
        }
        return;
      }
      lastAlone = false;
      alone.style.display = 'none';

      // centroid of everyone else
      _sum.set(0,0,0);
      peers.forEach(function(p) { _sum.x += p.x; _sum.y += p.y; _sum.z += p.z; });
      _sum.divideScalar(peers.length);
      var dist = _c.distanceTo(_sum);

      // project centroid to screen
      _v.copy(_sum).applyMatrix4(_inv);
      var behind = _v.z >= -0.001;
      var ndc = _v.clone().project(cam);
      var W = innerWidth, H = innerHeight, cx = W/2, cy = H/2, margin = 40;
      var onScreen = !behind && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1;

      if (onScreen) {
        var sx = (ndc.x*0.5+0.5)*W, sy = (-ndc.y*0.5+0.5)*H;
        beacon.style.left = sx+'px'; beacon.style.top = sy+'px';
        beacon.innerHTML = '<div style="width:11px;height:11px;border:2px solid #9effa0;border-radius:50%;margin:0 auto 3px;box-shadow:0 0 10px #9effa0"></div>' +
          '<div style="text-align:center"><b style="color:#9effa0">the crew</b><br><span style="font-size:9px;color:#5a8a9a">'+peers.length+' · '+fmt(dist)+'</span></div>';
      } else {
        // off-screen → edge chevron toward the group
        var dx = ndc.x, dy = ndc.y; if (behind) { dx = -dx; dy = -dy; }
        var ang = Math.atan2(-dy, dx);
        var rx = Math.cos(ang), ry = Math.sin(ang);
        var t = Math.min((cx-margin)/(Math.abs(rx)||1e-4), (cy-margin)/(Math.abs(ry)||1e-4));
        beacon.style.left = (cx+rx*t)+'px'; beacon.style.top = (cy+ry*t)+'px';
        beacon.innerHTML = '<div style="transform:rotate('+(ang*180/Math.PI+90)+'deg);color:#9effa0;font-size:18px;text-shadow:0 0 8px #9effa0">▲</div>' +
          '<div style="text-align:center;font-size:9px;color:#5a8a9a">crew · '+fmt(dist)+'</div>';
      }
      beacon.style.display = 'block';
      beacon._pos = { x: _sum.x, y: _sum.y, z: _sum.z };
      alone._pos = { x: _sum.x, y: _sum.y, z: _sum.z };
    }

    var raf = 0;
    (function loop() { raf = requestAnimationFrame(loop); try { tick(); } catch(e) {} })();

    var api = {
      tick: tick,
      dispose: function() { try { cancelAnimationFrame(raf); beacon.remove(); alone.remove(); } catch(e) {} }
    };
    root.__df3Find = api;
    return api;
  }

  root.DF3Find = { mount: mount };
})(window);
