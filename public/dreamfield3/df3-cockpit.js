/* df3-cockpit.js — Plan 20 C13: Cockpit follow-cam for dreamfield3
 *
 * Click any aircraft marker → camera locks to it, rides the terrain,
 * shows a HUD strip (altitude, speed, heading, callsign).
 * Click the target again → unfollow.
 *
 *   DF3Cockpit.init(scene, camera, controls)
 *   DF3Cockpit.tick(cam, ctl)           — called every frame
 *   DF3Cockpit.setTarget(aircraft)      — lock onto a specific aircraft
 *   DF3Cockpit.clearTarget()            — return to free orbit
 *
 * Design: lerps camera to behind-and-above position, smoothing between
 * sporadic ADS-B updates. Dead reckoning fills the gaps.
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var cam, ctl;
  var target = null;         // { id, callsign, lat, lon, alt, hdg, spd, marker }
  var lastTargetPos = null;  // T.Vector3
  var lastTargetVel = null;  // T.Vector3
  var lastUpdate = 0;
  var R = 6371;

  var _tmp = new T.Vector3();
  var _tmp2 = new T.Vector3();
  var _offset = new T.Vector3(0, 0.8, 2.5); // behind + above target

  function latLonToWorld(lat, lon, altKm) {
    var phi = (90 - lat) * Math.PI / 180;
    var theta = (lon + 90) * Math.PI / 180;
    var r = R + (altKm || 0);
    return [r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)];
  }

  function updateHUD(ac) {
    var elAlt = document.getElementById('cp-alt');
    var elSpd = document.getElementById('cp-spd');
    var elHdg = document.getElementById('cp-hdg');
    var elCall = document.getElementById('cp-call');
    var strip = document.getElementById('cockpit-strip');
    if (strip) strip.style.display = 'flex';
    if (elAlt) elAlt.textContent = ac.alt ? Math.round(ac.alt * 3280.84) : '---';
    if (elSpd) elSpd.textContent = ac.spd ? Math.round(ac.spd * 1.944) : '---';
    if (elHdg) elHdg.textContent = ac.hdg ? Math.round(ac.hdg) : '---';
    if (elCall) elCall.textContent = (ac.callsign || ac.id || '---').slice(0, 8);
  }

  function clearHUD() {
    var strip = document.getElementById('cockpit-strip');
    if (strip) strip.style.display = 'none';
  }

  // ── Public API ──
  var API = root.DF3Cockpit = {
    init: function(scene, camera, controls) {
      cam = camera; ctl = controls;
      // Click-to-track: raycast against aircraft markers
      var raycaster = new T.Raycaster();
      var mouse = new T.Vector2();
      root.addEventListener('click', function(e) {
        if (!window.DF3Streams) return;
        mouse.x = (e.clientX / innerWidth) * 2 - 1;
        mouse.y = -(e.clientY / innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, cam);
        var markers = window.DF3Streams.getMarkers();
        var hits = markers.aircraft.filter(function(a) { return a.marker; }).map(function(a) {
          var box = new T.Box3().setFromObject(a.marker);
          var pt = new T.Vector3();
          return { ac: a, hit: raycaster.ray.intersectBox(box, pt) };
        }).filter(function(h) { return h.hit; });
        if (hits.length) {
          var h = hits[0];
          if (target && target.id === h.ac.id) {
            API.clearTarget();
            document.getElementById('stats').innerHTML = '<b>🛩️ cockpit off</b>';
          } else {
            API.setTarget(h.ac);
            document.getElementById('stats').innerHTML = '<b>🛩️ tracking ' + (h.ac.callsign || h.ac.id) + ' — click again to stop</b>';
          }
        }
      });
    },

    setTarget: function(ac) {
      target = ac;
      lastUpdate = Date.now();
      if (ac.lat != null && ac.lon != null) {
        var p = latLonToWorld(ac.lat, ac.lon, ac.alt || 10);
        lastTargetPos = new T.Vector3(p[0], p[1], p[2]);
      }
      lastTargetVel = new T.Vector3();
      updateHUD(ac);
      if (ctl) ctl.enabled = false;
    },

    clearTarget: function() {
      target = null;
      lastTargetPos = null;
      lastTargetVel = null;
      clearHUD();
      if (ctl) ctl.enabled = true;
    },

    tick: function(camera, controls) {
      if (!target || !cam) return;
      // Update target position from latest data
      if (target.lat != null && target.lon != null) {
        var p = latLonToWorld(target.lat, target.lon, target.alt || 10);
        var newPos = new T.Vector3(p[0], p[1], p[2]);
        var now = Date.now();
        if (lastTargetPos) {
          var dt = Math.max(0.016, (now - lastUpdate) / 1000);
          lastTargetVel = newPos.clone().sub(lastTargetPos).divideScalar(dt);
        }
        lastTargetPos = newPos;
        lastUpdate = now;
      }
      // Dead-reckon forward
      if (lastTargetPos && lastTargetVel) {
        var dt = Math.min(1, (Date.now() - lastUpdate) / 1000);
        var current = lastTargetPos.clone().add(lastTargetVel.clone().multiplyScalar(dt));
        // Compute behind-and-above offset in local up/north frame
        var up = current.clone().normalize();
        var hdg = target.hdg || 0;
        var north = new T.Vector3(0, 1, 0).sub(up.clone().multiplyScalar(up.dot(new T.Vector3(0, 1, 0)))).normalize();
        // behind = opposite of heading direction
        var behind = new T.Vector3(Math.sin(hdg * Math.PI / 180), 0, -Math.cos(hdg * Math.PI / 180));
        // Lerp camera position
        var targetPos = current.clone()
          .add(up.clone().multiplyScalar(_offset.y * R * 0.0003))
          .add(behind.clone().normalize().multiplyScalar(_offset.z * R * 0.0003));
        cam.position.lerp(targetPos, 0.05);
        cam.lookAt(current);
        updateHUD(target);
      }
    },

    isTracking: function() { return !!target; },
    getTarget: function() { return target; }
  };

})(window);
