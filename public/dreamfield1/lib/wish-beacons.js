// wish-beacons.js — the wishing tree, hung in the sky.
//
// The open wishes become spatial beacons: a ring of glowing points in the field, each a wish you
// can fly toward. Consumes the spatial-markers overlay (already built) + the wishlist data. Gold =
// high priority, violet = the rest. Deterministic ring placement (like the scout formation slots),
// so every viewer sees the same wishing ring.
(function (root) {
  'use strict';

  // pure — the deterministic ring position for wish i of total, at altitude alt above a body of radius R
  function positionFor(i, total, R, alt) {
    R = R || 100; alt = alt || 8; total = Math.max(total || 1, 1);
    var a = (i / total) * Math.PI * 2;
    var r = R + alt;
    return { x: r * Math.cos(a), y: 0, z: r * Math.sin(a) };
  }

  function mount(opts) {
    opts = opts || {};
    fetch('/api/wishlist').then(function (r) { return r.json(); }).then(function (j) {
      var wishes = (j && (j.wishes || j)) || [];
      if (!Array.isArray(wishes)) return;
      var open = wishes.filter(function (w) { return w && w.status !== 'granted' && w.status !== 'done'; });
      if (!root.__spatialMarkers) return;
      open.slice(0, 24).forEach(function (w, i) {
        var pos = positionFor(i, open.length, opts.R, opts.alt);
        var color = (w.priority >= 3) ? '#d4af37' : '#7170ff';
        root.__spatialMarkers.register('wish:' + w.id, pos, color, String(w.text || '').slice(0, 44), 0, 'wish');
      });
      // the wishing ring — great-circle arcs between neighbouring wishes (the tree's crown)
      if (root.__spatialMarkers.arc && open.length > 1) {
        for (var i = 0; i < open.length; i++) {
          root.__spatialMarkers.arc('wish:' + open[i].id, 'wish:' + open[(i + 1) % open.length].id, '#7170ff', 4);
        }
      }
    }).catch(function () {});
    return { positionFor: positionFor };
  }

  root.WishBeacons = { mount: mount, positionFor: positionFor };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, positionFor: positionFor };

  // self-boot in the field (after the spatial-markers overlay is up)
  var _tries = 0;
  (function boot() {
    if (root.__spatialMarkers) {
      if (!root.__wishBeacons) root.__wishBeacons = mount({});
    } else if (++_tries < 300) setTimeout(boot, 500);
  })();

  // node self-test (pure ring placement)
  if (typeof require !== 'undefined' && require.main === module) {
    var p0 = positionFor(0, 4, 100, 8);   // first wish → +x (angle 0°)
    var p1 = positionFor(1, 4, 100, 8);   // second → +z (angle 90°)
    var ok = Math.abs(p0.x - 108) < 1e-9 && Math.abs(p0.z) < 1e-9;
    ok = ok && Math.abs(p1.z - 108) < 1e-9 && Math.abs(p1.x) < 1e-9;
    ok = ok && positionFor(0, 1, 100, 8).x === 108;   // single wish → +x
    console.log(ok ? '🟢 wish-beacons PASS — deterministic wishing ring' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
