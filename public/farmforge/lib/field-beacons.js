/* field-beacons.js — cosmic presence beacons (dev-layer bridge P2, rnd/DEV-LAYER-BRIDGE.md).
 * Space is vast: a crewmate 6,000 units away is one pixel, and half the time they're behind you.
 * This DOM overlay makes every voyager FINDABLE:
 *   • on-screen  → a labelled marker (name + distance), scaled/faded by range;
 *   • off-screen → an edge chevron pointing to them (handles behind-camera correctly);
 *   • click either → RALLY: the view swings to centre on that crewmate.
 * Reads the presence layer's peer positions (forge-presence rigs .tp) — no new network. THREE injected.
 *
 *   FieldBeacons.mount(THREE, { getCamera, getPeers:()=>[{id,name,x,y,z}], onRally:(peer)=>{}, unitsPerKm })
 *     -> { tick, dispose }   (tick() called each frame, or it self-drives via rAF if autostart)
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldBeacons = { mount: function () { return { tick: function () {}, dispose: function () {} }; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldBeacons;
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var getCam = opts.getCamera || function () { return opts.camera; };
    var getPeers = opts.getPeers || function () { return []; };
    var onRally = opts.onRally || function () {};
    var unitsPerKm = opts.unitsPerKm || (100 / 6371);   // dreamfield scale: 1 unit = 63.71 km
    if (!THREE) return { tick: function () {}, dispose: function () {} };

    var layer = document.createElement('div');
    layer.id = 'field-beacons'; layer.className = 'scape-ui';
    layer.style.cssText = 'position:fixed;inset:0;z-index:7;pointer-events:none;overflow:hidden';
    document.body.appendChild(layer);
    var els = {};   // id -> element
    var _inv = new THREE.Matrix4(), _cs = new THREE.Vector3(), _ndc = new THREE.Vector3();   // per-frame scratch (no rAF allocs)

    function fmtDist(u) { var km = u / unitsPerKm; return km >= 1e6 ? (km / 1e6).toFixed(2) + 'M km' : km >= 1000 ? (km / 1000).toFixed(0) + 'k km' : km.toFixed(0) + ' km'; }

    function elFor(peer) {
      var e = els[peer.id];
      if (!e) {
        e = document.createElement('div');
        e.style.cssText = 'position:absolute;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;font:11px system-ui;color:#bfe9f5;white-space:nowrap;text-shadow:0 1px 3px #000;user-select:none;transition:opacity .2s';
        e.addEventListener('click', function () { try { onRally(els[peer.id]._peer); } catch (x) {} });
        layer.appendChild(e); els[peer.id] = e;
      }
      e._peer = peer; e._seen = true;
      return e;
    }

    function tick() {
      var cam = getCam(); if (!cam) return;
      var W = innerWidth, H = innerHeight, cx = W / 2, cy = H / 2, margin = 34;
      cam.updateMatrixWorld();
      _inv.copy(cam.matrixWorld).invert();   // compute fresh — matrixWorldInverse is only refreshed by the renderer, not our rAF
      var inv = _inv;
      var peers = getPeers() || [];
      for (var k in els) els[k]._seen = false;
      for (var i = 0; i < peers.length; i++) {
        var pr = peers[i]; if (!pr || pr.x == null) continue;
        _cs.set(pr.x, pr.y, pr.z).applyMatrix4(inv);        // camera space (camera looks down -z) — scratch, no per-frame alloc
        var behind = _cs.z >= -0.001;
        var dist = _cs.length();
        _ndc.set(pr.x, pr.y, pr.z).project(cam);
        var ndc = _ndc;
        var e = elFor(pr);
        var onScreen = !behind && Math.abs(ndc.x) <= 1 && Math.abs(ndc.y) <= 1;
        if (onScreen) {
          var sx = (ndc.x * 0.5 + 0.5) * W, sy = (-ndc.y * 0.5 + 0.5) * H;
          var near = Math.max(0.35, Math.min(1, 2000 / (dist + 1)));
          e.style.left = sx + 'px'; e.style.top = sy + 'px';
          e.innerHTML = '<div style="width:9px;height:9px;border:2px solid #58e6ff;border-radius:50%;margin:0 auto 3px;box-shadow:0 0 8px #58e6ff"></div>'
            + '<div style="text-align:center;opacity:' + near.toFixed(2) + '"><b style="color:#8fd7e8">' + esc(pr.name) + '</b><br><span style="font-size:9px;color:#5a8a9a">' + fmtDist(dist) + '</span></div>';
          e.style.opacity = '1';
        } else {
          // off-screen (or behind) → edge chevron pointing toward them
          var dx = ndc.x, dy = ndc.y; if (behind) { dx = -dx; dy = -dy; }
          var ang = Math.atan2(-dy, dx);                    // screen space (y down)
          var rx = Math.cos(ang), ry = Math.sin(ang);
          var t = Math.min((cx - margin) / (Math.abs(rx) || 1e-4), (cy - margin) / (Math.abs(ry) || 1e-4));
          var ex = cx + rx * t, ey = cy + ry * t;
          e.style.left = ex + 'px'; e.style.top = ey + 'px';
          e.innerHTML = '<div style="transform:rotate(' + (ang * 180 / Math.PI + 90) + 'deg);color:#58e6ff;font-size:16px;text-shadow:0 0 6px #58e6ff">▲</div>'
            + '<div style="text-align:center;font-size:9px;color:#5a8a9a;margin-top:-2px">' + esc(pr.name) + '</div>';
          e.style.opacity = '0.85';
        }
      }
      for (var id in els) if (!els[id]._seen) { try { layer.removeChild(els[id]); } catch (x) {} delete els[id]; }
    }
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }

    var raf = 0;
    if (opts.autostart !== false) (function loop() { raf = requestAnimationFrame(loop); tick(); })();

    var api = { tick: tick, dispose: function () { try { cancelAnimationFrame(raf); layer.remove(); } catch (x) {} } };
    root.__fieldBeacons = api; return api;
  }

  root.FieldBeacons = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldBeacons;
})(typeof window !== 'undefined' ? window : this);

// self-test: node public/farmforge/lib/field-beacons.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && typeof module.exports.mount === 'function', 'exports.mount');
  var api = module.exports.mount(null, {});   // no THREE / headless → safe stub
  assert.ok(api && typeof api.tick === 'function', 'stub api');
  console.log('field-beacons self-test: 2/2 OK');
}
