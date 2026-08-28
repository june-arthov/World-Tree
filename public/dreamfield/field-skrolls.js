/* field-skrolls.js — 📜 the Plasma Skrolls, IN the dreamfield (Phase 4 bridge).
 *
 * The standalone /dreamfield/skrolls/ page hunts nine skrolls with OrbitControls on its own scene.
 * This brings the SAME hunt into the dreamfield flight: the nine skrolls are placed in the field's
 * coordinate space (a ring around Earth, reachable by the jelbean), and the cockpit's skroll radar
 * reads the pilot's live position + facing to point at them. Fly to a skroll, and it is collected.
 *
 * Reuses the pure SkrollRadar core (bearing/nearest/distance) — no new math. The skroll positions
 * are authored here as data (a ring at ~1.5 Earth radii, in the field's R=100 unit frame), so the
 * hunt is reachable without touching the field's scale ladder.
 *
 *   window.__fieldSkrolls = { skrolls(), collected(), collect(id), radar() }
 *
 * Node self-test: `node public/dreamfield/field-skrolls.js`
 */
(function (root) {
  'use strict';

  // The nine Plasma Skrolls — same titles as the standalone page, positions authored for the field.
  // A ring around Earth at ~1.5 Earth radii (R=100 units), spread in the ecliptic plane.
  var LORE = [
    { id: 'skroll-99', title: 'The Skroll of the Ninety-Nine' },
    { id: 'skroll-two-clouds', title: 'The Two Clouds' },
    { id: 'skroll-living-dust', title: 'The Living Dust' },
    { id: 'skroll-wandering-fire', title: 'The Wandering Fire' },
    { id: 'skroll-cold-sun', title: 'The Cold Sun' },
    { id: 'skroll-bright-web', title: 'The Bright Web' },
    { id: 'skroll-second-body', title: 'The Second Body' },
    { id: 'skroll-word-that-is-light', title: 'The Word That Is Light' },
    { id: 'skroll-small-form', title: 'The Small Form' },
  ];
  var RING_RADIUS = 150;   // ~1.5 Earth radii in the field's R=100 frame

  // ── pure: place the nine skrolls on a ring in the ecliptic plane ──
  function skrollPositions(radius) {
    radius = radius || RING_RADIUS;
    return LORE.map(function (s, i) {
      var a = (i / LORE.length) * Math.PI * 2;
      return { id: s.id, title: s.title, pos: { x: Math.cos(a) * radius, y: 0, z: Math.sin(a) * radius } };
    });
  }

  // ── node self-test ──
  if (typeof window === 'undefined') {
    var assert = require('assert');
    var pos = skrollPositions();
    assert.strictEqual(pos.length, 9, 'nine skrolls');
    assert.ok(pos.every(function (s) { return s.pos && s.id && s.title; }), 'each has id/title/pos');
    // all on the ring, in the ecliptic plane
    pos.forEach(function (s) {
      var d = Math.hypot(s.pos.x, s.pos.y, s.pos.z);
      assert.ok(Math.abs(d - RING_RADIUS) < 1e-6, 'on the ring at ' + RING_RADIUS);
      assert.ok(Math.abs(s.pos.y) < 1e-9, 'in the ecliptic plane');
    });
    console.log('field-skrolls self-test: PASS — nine skrolls on a ring at ' + RING_RADIUS + ' units');
    if (typeof module !== 'undefined' && module.exports) module.exports = { skrollPositions: skrollPositions, LORE: LORE };
    return;
  }

  // ── browser ──────────────────────────────────────────────────────────────────────────────────────
  var STORE = 'dreamballz:plasma-skrolls-field';
  var positions = skrollPositions();
  var collected = [];
  try { collected = JSON.parse(localStorage.getItem(STORE) || '[]'); } catch (e) { collected = []; }

  function save() { try { localStorage.setItem(STORE, JSON.stringify(collected)); } catch (e) {} }
  function isCollected(id) { return collected.indexOf(id) >= 0; }

  // the pilot: the jelbean's live position + facing (from its quaternion)
  function pilot() {
    var J = root.__fieldJelbean;
    if (!J || !J.model || !J.model()) return null;
    var m = J.model();
    var fwd = new root.THREE.Vector3(0, 0, 1).applyQuaternion(m.quaternion);
    return { x: m.position.x, y: m.position.y, z: m.position.z,
      forward: { x: fwd.x, y: fwd.y, z: fwd.z }, up: { x: 0, y: 1, z: 0 } };
  }

  // the uncollected skrolls, in the pilot's frame
  function remaining() {
    return positions.filter(function (s) { return !isCollected(s.id); });
  }

  function collect(id) {
    if (isCollected(id)) return false;
    collected.push(id); save();
    if (collected.length >= positions.length) claimToken();   // all nine → the master scroll unseals
    return true;
  }

  // ── Phase 5: the upgrade token ──────────────────────────────────────────────────────────────────
  // All nine collected → sign the fixed claim with the sovereign IdentiKey → the server verifies and
  // records the grant. The signature proves WHO claimed it; the hunt itself is self-attested (the
  // server cannot see localStorage). Returns the token, or null if no key / already claimed / failed.
  function claimToken() {
    if (!root.Identikey || !root.Identikey.sign) return Promise.resolve(null);
    return root.Identikey.sign('skroll-master').then(function (s) {
      if (!s) return null;
      return fetch('/api/skrolls/token', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pub: s.pub, name: s.name, ts: s.ts, sig: s.sig }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { return (j && j.ok) ? j : null; })
        .catch(function () { return null; });
    }).catch(function () { return null; });
  }

  var radar = null;
  function boot() {
    if (!root.SkrollRadar || !root.__fieldJelbean) { setTimeout(boot, 200); return; }
    var host = document.getElementById('df-ckpt');
    if (!host) { setTimeout(boot, 200); return; }
    radar = root.SkrollRadar.mount({
      host: host,
      getPilot: pilot,
      getSkrolls: remaining,
      onNearest: function (near) { /* a future collect-on-approach hook */ }
    });
    // a radar does not need 60 Hz — refresh on a slow timer
    setInterval(function () { if (radar) radar.update(); }, 500);
    radar.update();
  }

  root.__fieldSkrolls = {
    skrolls: function () { return positions.slice(); },
    collected: function () { return collected.slice(); },
    collect: collect,
    remaining: remaining,
    radar: function () { return radar; },
    pilot: pilot,
    claimToken: claimToken
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 800); });
  else setTimeout(boot, 800);
})(typeof window !== 'undefined' ? window : globalThis);
