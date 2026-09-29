/* avoid.js — the danger loop: `trap` places in the field. Approach within a trap's radius and it
   trips — a red flash + a coherence hit (via DreamfieldScore.trip()). Steer away to avoid it.
   Polls the camera's subsatellite point every 2s against the trap places; each trap trips once
   per cool-down (so a single loiter doesn't farm the score).
*/
(function () {
  'use strict';
  var traps = [];
  var tripped = {};   // trapId → last trip ms
  var COOL = 9000;    // 9s cool-down per trap
  var flashEl = null;

  function viewLL() {
    var t = window.__dfTarget;
    if (!t || !t.pos) return null;
    var p = t.pos;
    var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1;
    return { lat: Math.asin(Math.max(-1, Math.min(1, p.y / r))) * 180 / Math.PI, lon: Math.atan2(p.z, p.x) * 180 / Math.PI };
  }
  function gcMeters(a, b) {
    var R = 6371000, dLat = (b.lat - a.lat) * Math.PI / 180, dLon = (b.lon - a.lon) * Math.PI / 180;
    var la1 = a.lat * Math.PI / 180, la2 = b.lat * Math.PI / 180;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }
  function flash() {
    if (!flashEl) {
      flashEl = document.createElement('div');
      flashEl.style.cssText = 'position:fixed;inset:0;z-index:2147483600;pointer-events:none;background:radial-gradient(ellipse at center, rgba(220,40,40,0) 40%, rgba(220,40,40,.55) 100%);transition:opacity .6s;';
      document.body.appendChild(flashEl);
    }
    flashEl.style.opacity = '1';
    setTimeout(function () { if (flashEl) flashEl.style.opacity = '0'; }, 180);
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:56px;transform:translateX(-50%);z-index:2147483601;background:rgba(30,8,8,.95);border:1px solid #804040;border-radius:8px;padding:7px 13px;color:#e8c8c8;font:11px ui-monospace,monospace;pointer-events:none;';
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2400);
  }

  function loadTraps() {
    fetch('/api/dreamfield/at?anchor=earth').then(function (r) { return r.json(); }).then(function (j) {
      traps = (j.places || []).filter(function (p) { return p.what && p.what.kind === 'trap'; }).map(function (p) {
        var pos = p.address && p.address.pose && p.address.pose.position;
        return { id: p.id, lat: pos ? pos.lat : null, lon: pos ? pos.lon : null, radius: (p._drop && p._drop.radius) || 150 };
      }).filter(function (t) { return t.lat != null; });
    }).catch(function () {});
  }

  function tick() {
    var ll = viewLL();
    if (ll) {
      var now = Date.now();
      traps.forEach(function (t) {
        var d = gcMeters(ll, { lat: t.lat, lon: t.lon });
        if (d <= t.radius) {
          if (!tripped[t.id] || now - tripped[t.id] > COOL) {
            tripped[t.id] = now;
            flash();
            toast('⚠ trap tripped · steer away');
            if (window.DreamfieldScore) window.DreamfieldScore.trip();
          }
        }
      });
    }
  }

  loadTraps();
  setInterval(tick, 2000);
  setInterval(loadTraps, 10000);   // re-sync traps as Percy/others plant
})();
