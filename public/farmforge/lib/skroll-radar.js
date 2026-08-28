/* skroll-radar.js — 📜 the skroll radar (Phase 3: exploration UI/UX for the miniship).
 *
 * The cockpit HUD's exploration instrument: given the pilot's position + facing and a list of
 * skrolls (the Plasma Skrolls, or any hunt), it computes bearing / distance / nearest, and renders
 * a compact radar readout. This is the "find the scrolls while flying" surface — the same data the
 * standalone /dreamfield/skrolls/ page hunts, but read from the cockpit instead of OrbitControls.
 *
 * The pure core (radar / nearest / bearingDeg) operates on plain {x,y,z} vectors — no THREE — so it
 * is node-testable. The browser mount() renders a readout into a host element and refreshes on a
 * slow timer (a radar does not need 60 Hz).
 *
 *   var radar = SkrollRadar.mount({ host, getPilot, getSkrolls, onNearest });
 *   radar.update();   // re-read pilot + skrolls, re-render
 *
 * Node self-test: `node public/farmforge/lib/skroll-radar.js`
 */
(function (root) {
  'use strict';

  // ── pure: bearing (degrees, 0..360) from a pilot to a target, in the pilot's horizontal plane ──
  // forward is the pilot's facing (normalized); up is the local vertical. Returns null when the
  // target is directly above/below (no bearing) or any input is missing — an absence is not a zero.
  function bearingDeg(pilot, target, forward, up) {
    if (!pilot || !target || !forward || !up) return null;
    var d = sub(target, pilot);
    var dl = len(d);
    if (dl < 1e-9) return null;                       // on top of it: no bearing
    var u = norm(up), f = norm(forward);
    // project the direction onto the horizontal plane (perpendicular to up)
    var dh = sub(d, scale(u, dot(d, u)));
    var dhl = len(dh);
    if (dhl < 1e-9) return null;                      // straight up/down: no bearing
    dh = norm(dh);
    // forward projected onto the horizontal plane
    var fh = sub(f, scale(u, dot(f, u)));
    var fhl = len(fh);
    if (fhl < 1e-9) return null;                      // facing straight up/down: no reference
    fh = norm(fh);
    // right = up × forward (the pilot's right hand)
    var right = cross(u, fh);
    var deg = Math.atan2(dot(dh, right), dot(dh, fh)) * 180 / Math.PI;
    return +((deg + 360) % 360).toFixed(1);
  }

  // ── pure: distance between two points ──
  function dist(a, b) { return len(sub(a, b)); }

  // ── pure: the nearest skroll to the pilot (or null) ──
  function nearest(pilot, skrolls) {
    if (!pilot || !skrolls || !skrolls.length) return null;
    var best = null, bd = Infinity;
    skrolls.forEach(function (s) {
      var d = dist(pilot, s.pos || s);
      if (d < bd) { bd = d; best = s; }
    });
    return best;
  }

  // ── pure: a full radar readout for one skroll ──
  function radar(pilot, skroll, forward, up) {
    if (!pilot || !skroll) return null;
    var p = skroll.pos || skroll;
    return {
      id: skroll.id || null,
      title: skroll.title || null,
      bearing: bearingDeg(pilot, p, forward, up),
      distance: +dist(pilot, p).toFixed(2),
    };
  }

  // tiny vector helpers (no THREE in node)
  function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
  function len(a) { return Math.sqrt(dot(a, a)); }
  function norm(a) { var l = len(a); return l > 0 ? { x: a.x / l, y: a.y / l, z: a.z / l } : { x: 0, y: 0, z: 0 }; }
  function sub(a, b) { return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }; }
  function scale(a, k) { return { x: a.x * k, y: a.y * k, z: a.z * k }; }
  function cross(a, b) { return { x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x }; }

  // ── browser mount ──────────────────────────────────────────────────────────────────────────────
  function mount(opts) {
    opts = opts || {};
    var host = opts.host;
    var getPilot = opts.getPilot || function () { return null; };
    var getSkrolls = opts.getSkrolls || function () { return []; };
    var onNearest = opts.onNearest || function () {};
    if (typeof document === 'undefined' || !host) return null;

    var el = document.createElement('div');
    el.className = 'skroll-radar';
    host.appendChild(el);

    // self-contained CSS (injected once) — the radar is a compact readout, not a full panel
    if (!document.getElementById('skroll-radar-css')) {
      var st = document.createElement('style'); st.id = 'skroll-radar-css';
      st.textContent = '.skroll-radar{margin-top:10px;padding-top:10px;border-top:1px solid var(--hair,#1d3a3e);font-size:9px;color:var(--dim,#62b3bb)}'
        + '.skroll-radar .sr-head{font-size:8px;letter-spacing:.2em;color:var(--dim,#62b3bb);margin-bottom:6px}'
        + '.skroll-radar .sr-row{display:flex;gap:8px;align-items:baseline;padding:2px 0}'
        + '.skroll-radar .sr-b{flex:0 0 34px;color:var(--warm,#9ef7ec);font-family:ui-monospace,monospace}'
        + '.skroll-radar .sr-t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'
        + '.skroll-radar .sr-d{flex:0 0 auto;color:var(--dim,#62b3bb);font-family:ui-monospace,monospace}'
        + '.skroll-radar .sr-near{margin-top:6px;color:var(--warm,#9ef7ec)}'
        + '.skroll-radar .sr-empty{color:var(--dim,#62b3bb);font-style:italic}';
      document.head.appendChild(st);
    }

    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }

    function update() {
      var pilot = getPilot();
      var skrolls = getSkrolls();
      if (!pilot || !skrolls || !skrolls.length) {
        el.innerHTML = '<div class="sr-empty">no skrolls in range</div>';
        return;
      }
      var fwd = pilot.forward || { x: 0, y: 0, z: 1 };
      var up = pilot.up || { x: 0, y: 1, z: 0 };
      var rows = skrolls.map(function (s) {
        var r = radar(pilot, s, fwd, up);
        if (!r) return null;
        var b = r.bearing == null ? '—' : (('00' + Math.round(r.bearing)).slice(-3) + '°');
        return '<div class="sr-row"><span class="sr-b">' + b + '</span>'
          + '<span class="sr-t">' + esc(r.title || r.id || 'skroll') + '</span>'
          + '<span class="sr-d">' + r.distance + '</span></div>';
      }).filter(Boolean).join('');
      var near = nearest(pilot, skrolls);
      el.innerHTML = '<div class="sr-head">📜 SKROLL RADAR</div>'
        + (rows || '<div class="sr-empty">no skrolls in range</div>')
        + (near ? '<div class="sr-near">nearest: ' + esc(near.title || near.id || '?') + '</div>' : '');
      if (near) onNearest(near);
    }

    return { update: update, el: el };
  }

  var API = { mount: mount, radar: radar, nearest: nearest, bearingDeg: bearingDeg, dist: dist };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.SkrollRadar = API;

  // ── self-test (node): `node public/farmforge/lib/skroll-radar.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var up = { x: 0, y: 1, z: 0 };

    // bearing: target dead ahead reads 000
    var ahead = bearingDeg({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 10 }, { x: 0, y: 0, z: 1 }, up);
    assert.ok(Math.abs(ahead) < 1e-6, 'dead ahead is 000, got ' + ahead);
    // target to the right reads ~090
    var right = bearingDeg({ x: 0, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }, up);
    assert.ok(right > 80 && right < 100, 'to the right is ~090, got ' + right);
    // target behind reads ~180
    var behind = bearingDeg({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: -10 }, { x: 0, y: 0, z: 1 }, up);
    assert.ok(behind > 170 && behind < 190, 'behind is ~180, got ' + behind);
    // straight up has no bearing
    assert.strictEqual(bearingDeg({ x: 0, y: 0, z: 0 }, { x: 0, y: 10, z: 0 }, { x: 0, y: 0, z: 1 }, up), null,
      'straight up has no bearing, not 000');
    // missing input is null, not a guess
    assert.strictEqual(bearingDeg(null, { x: 0, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }, up), null, 'no pilot -> null');

    // nearest
    var skrolls = [{ id: 'a', title: 'A', pos: { x: 0, y: 0, z: 5 } }, { id: 'b', title: 'B', pos: { x: 0, y: 0, z: 20 } }];
    assert.strictEqual(nearest({ x: 0, y: 0, z: 0 }, skrolls).id, 'a', 'nearest is the closest');
    assert.strictEqual(nearest({ x: 0, y: 0, z: 0 }, []), null, 'no skrolls -> null');

    // radar readout
    var r = radar({ x: 0, y: 0, z: 0 }, { id: 'a', title: 'A', pos: { x: 0, y: 0, z: 5 } }, { x: 0, y: 0, z: 1 }, up);
    assert.strictEqual(r.id, 'a');
    assert.ok(Math.abs(r.distance - 5) < 1e-9, 'distance is 5');
    assert.ok(Math.abs(r.bearing) < 1e-6, 'bearing is 000');

    console.log('skroll-radar self-test: PASS — bearing (ahead/right/behind/up), nearest, distance, null-not-zero');
  }
})(typeof window !== 'undefined' ? window : globalThis);
