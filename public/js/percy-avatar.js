/* percy-avatar.js — 🛸 PERCY'S HEAD-SHIP, a registered DreamfieldSplats object (Phase 4).
   Percy is the first citizen of the splat-objects registry: his real gaussian head-ship loads
   via DreamfieldSplats.add(), then this module adds Percy's specific behaviour — the perception
   halo, the dive-to-plant, and (CONVERGED) the follow-the-server-roam glide. His position now
   comes from GET /api/percy/npc (one source of truth), plus a live beacon HUD so a finder can
   track him (heading + last gift) instead of only stumbling on his drops.
*/
(function () {
  'use strict';
  var T = null, ring = null;
  var ORBIT_R = 118;
  var plantTarget = null, plantT = 0, planting = false, lastBallId = null;

  // converged roam state — Percy's position follows the server's roam, smoothed client-side
  var roamTarget = null, roamPos = null, heading = 'the field', lastGift = null;

  // ── the beacon HUD (x10 UX): a live read of Percy's state, so the finder can track him ──
  var statusEl = null;
  function ensureStatus() {
    if (statusEl) return;
    statusEl = document.createElement('div');
    statusEl.id = 'percy-beacon';
    statusEl.style.cssText = 'position:fixed;left:14px;bottom:14px;z-index:2147483500;pointer-events:none;'
      + 'background:rgba(8,12,16,0.82);border:1px solid rgba(0,212,255,0.35);border-radius:14px;'
      + 'padding:9px 13px;color:#bfe9f5;font:11px/1.5 system-ui;backdrop-filter:blur(6px);';
    document.body.appendChild(statusEl);
  }
  function updateStatus() {
    ensureStatus();
    var line = planting ? '🛸 planting…' : (heading ? 'heading to <b style="color:#7fffd4">' + heading + '</b>' : 'roaming the field');
    var gift = lastGift ? ' · carrying <b style="color:#ffd98a">' + lastGift + '</b>' : '';
    statusEl.innerHTML = '🐝 <b>Percy</b> — ' + line + gift;
  }

  function ready() { return !!(window.THREE && window.DreamfieldSplats && window.DreamfieldSplats.ready()); }
  function geoToField(lat, lon, R) {
    R = R || 100;
    var la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    return { x: R * Math.cos(la) * Math.cos(lo), y: R * Math.sin(la), z: R * Math.cos(la) * Math.sin(lo) };
  }

  function loadPercy() {
    if (window.DreamfieldSplats.get('percy')) return;
    T = window.THREE;
    window.DreamfieldSplats.add('percy', '/splat/percy-headship.splat', {
      scale: 8,
      onLoad: function (r) {
        var g = r.group;
        ring = new T.Mesh(
          new T.TorusGeometry(3.4, 0.1, 16, 64),
          new T.MeshBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0.55, depthWrite: false })
        );
        ring.rotation.x = Math.PI / 2;
        g.add(ring);
        g.position.set(ORBIT_R, 0, 0);
        updateStatus();
      }
    });
  }

  function tick() {
    var r = window.DreamfieldSplats && window.DreamfieldSplats.get('percy');
    if (r) {
      var g = r.group;
      window.DreamfieldSplats.tick(0.016);   // the shared orbit (baseline)
      if (planting && plantTarget) {
        plantT += 0.025;
        var k = Math.min(1, plantT);
        var ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        g.position.set(
          g.position.x + (plantTarget.x - g.position.x) * ease,
          g.position.y + (plantTarget.y - g.position.y) * ease,
          g.position.z + (plantTarget.z - g.position.z) * ease
        );
        if (ring) ring.scale.setScalar(1 + Math.sin(plantT * 30) * 0.5);
        if (k >= 1) { planting = false; plantTarget = null; plantT = 0; updateStatus(); }
      } else if (roamTarget) {
        // converge: glide toward the server's roam position (one source of truth)
        if (!roamPos) roamPos = { x: g.position.x, y: g.position.y, z: g.position.z };
        var s = 0.03;
        roamPos.x += (roamTarget.x - roamPos.x) * s;
        roamPos.y += (roamTarget.y - roamPos.y) * s;
        roamPos.z += (roamTarget.z - roamPos.z) * s;
        g.position.set(roamPos.x, roamPos.y, roamPos.z);
      }
      if (ring && !planting) ring.scale.setScalar(1 + Math.sin(performance.now() * 0.0012) * 0.15);
    }
    requestAnimationFrame(tick);
  }

  // the server's live position — Percy roams landmark-to-landmark; we follow
  function pollRoam() {
    fetch('/api/percy/npc').then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.current && j.current.lat != null) {
        roamTarget = geoToField(j.current.lat, j.current.lon, ORBIT_R - 6);
        if (!roamPos) roamPos = { x: roamTarget.x, y: roamTarget.y, z: roamTarget.z };
        heading = j.heading || 'the field';
        if (j.last && j.last.ball) lastGift = j.last.ball.name;
        updateStatus();
        // x10 UX: Percy is NAVIGABLE — register him in the field's compass/edge-indicator
        // system (same one the scouts/wishes use), so a finder can point toward him.
        if (window.__spatialMarkers && window.__spatialMarkers.register) {
          window.__spatialMarkers.register('percy', roamTarget, '#ffc83d',
            '🐝 Percy' + (heading ? ' · ' + heading : ''), 4.5, 'percy', { heading: heading, gift: lastGift });
        }
      }
    }).catch(function () {});
  }

  function checkForPlant() {
    fetch('/api/dreamfield/at?anchor=earth').then(function (r) { return r.json(); }).then(function (j) {
      var balls = (j.places || []).filter(function (p) { return p.who === 'percy' && p.what && p.what.kind === 'dreamball'; });
      var latest = balls[balls.length - 1];
      if (latest && latest.id !== lastBallId) {
        lastBallId = latest.id;
        var pos = latest.address && latest.address.pose && latest.address.pose.position;
        var r = window.DreamfieldSplats.get('percy');
        if (pos && pos.lat != null && r) {
          plantTarget = geoToField(pos.lat, pos.lon, 104);
          planting = true; plantT = 0; updateStatus();
          if (window.__spatialMarkers && window.__spatialMarkers.pulse) window.__spatialMarkers.pulse('placed:' + latest.id);
        }
      }
    }).catch(function () {});
  }

  function poll() {
    if (!ready()) { setTimeout(poll, 800); return; }
    loadPercy();
    tick();
    checkForPlant();
    pollRoam();
    setInterval(checkForPlant, 15000);
    setInterval(pollRoam, 8000);
  }
  poll();
})();
