/* dreamfield1-skrolls.js — 📜 the Plasma Skrolls, IN dreamfield1 (V01, the canonical field).
 *
 * Ports the miniship hunt (Phase 4+5) onto the canonical field. Reuses the PURE SkrollRadar core
 * (bearing/nearest/distance) — no new math — but reads dreamfield1's own globals: the pilot is the
 * camera (__dfCam, parented to __dfDolly), and the radar mounts into the #cockpit panel (the V01
 * cockpit, not the old line's #df-ckpt). The nine skrolls sit on a ring at ~1.5 Earth radii in the
 * field's R=100 frame, reachable by the miniship.
 *
 * Collecting all nine auto-claims the upgrade token (Phase 5) via Identikey.sign("skroll-master").
 *
 *   window.__fieldSkrolls = { skrolls(), collected(), collect(id), remaining(), radar(), claimToken() }
 *
 * Node self-test: `node public/dreamfield1/dreamfield1-skrolls.js`
 */
(function (root) {
  'use strict';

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
    pos.forEach(function (s) {
      assert.ok(Math.abs(Math.hypot(s.pos.x, s.pos.y, s.pos.z) - RING_RADIUS) < 1e-6, 'on the ring');
      assert.ok(Math.abs(s.pos.y) < 1e-9, 'in the ecliptic plane');
    });
    console.log('dreamfield1-skrolls self-test: PASS — nine skrolls on a ring at ' + RING_RADIUS + ' units');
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

  // the pilot: the camera's world position + facing (dreamfield1 parents the cam to __dfDolly)
  function pilot() {
    var cam = root.__dfCam;
    if (!cam || !root.THREE) return null;
    var p = new root.THREE.Vector3(); cam.getWorldPosition(p);
    var d = new root.THREE.Vector3(); cam.getWorldDirection(d);
    return { x: p.x, y: p.y, z: p.z, forward: { x: d.x, y: d.y, z: d.z }, up: { x: 0, y: 1, z: 0 } };
  }

  function remaining() { return positions.filter(function (s) { return !isCollected(s.id); }); }

  function collect(id) {
    if (isCollected(id)) return false;
    collected.push(id); save();
    if (collected.length >= positions.length) claimToken();
    return true;
  }

  // ── Phase 5: the upgrade token ──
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
    if (!root.SkrollRadar || !root.__dfCam) { setTimeout(boot, 200); return; }
    var host = document.getElementById('cockpit');
    if (!host) { setTimeout(boot, 200); return; }
    radar = root.SkrollRadar.mount({
      host: host,
      getPilot: pilot,
      getSkrolls: remaining,
      onNearest: function () {}
    });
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

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(boot, 1000); });
  else setTimeout(boot, 1000);
})(typeof window !== 'undefined' ? window : globalThis);
