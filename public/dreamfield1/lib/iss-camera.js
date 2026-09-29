/* iss-camera.js — the LIVE CAMERA FEED: the ISS's Earth-view camera as a field layer.
   The ISS's HD Earth-viewing payload films the ground directly below it. This hangs a live
   "camera" marker on the ISS (from field-orbits.js's live TLE propagation) and draws the
   camera's view line straight down to the nadir — the patch of Earth it is filming right now.

   Reads window.__fieldOrbits.find('ISS') → ECI km, then applies the exact page conversion
   (worldY = ECI.z, worldZ = −ECI.y, ×R/6371). A single 1.5 s poll re-checks every ref, so the
   marker + line appear the moment the ISS TLE lands and stay glued to it.
*/
(function () {
  'use strict';
  var K = 100 / 6371;   // km → field units (R=100, PLANET_R_KM=6371)
  var line = null;
  var done = { dyn: false, nadir: false };

  function toField(eci) {
    return { x: eci.x * K, y: eci.z * K, z: -eci.y * K };   // page Y-up: ECI z (spin axis) → world Y
  }
  function nadirOf(f) {
    var l = Math.sqrt(f.x * f.x + f.y * f.y + f.z * f.z) || 1;
    return { x: f.x / l * 100, y: f.y / l * 100, z: f.z / l * 100 };
  }
  function livePos() {
    var fo = window.__fieldOrbits;
    if (!fo || !fo.find) return null;
    var iss = fo.find('ISS');
    return (iss && iss.eciKm) ? toField(iss.eciKm) : null;
  }

  function updateLine(f, n) {
    var T = window.THREE, root = window.__earthRoot;
    if (!T || !root) return;
    if (!line) {
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(new Float32Array([f.x, f.y, f.z, n.x, n.y, n.z]), 3));
      line = new T.Line(g, new T.LineBasicMaterial({ color: 0xffdd55, transparent: true, opacity: 0.55 }));
      line.name = 'iss-camera-view';
      root.add(line);
    } else {
      var pos = line.geometry.attributes.position;
      pos.setXYZ(0, f.x, f.y, f.z);
      pos.setXYZ(1, n.x, n.y, n.z);
      pos.needsUpdate = true;
    }
  }

  function poll() {
    if (!window.__spatialMarkers) return;
    var f = livePos();
    if (f) {
      if (!done.dyn) {
        window.__spatialMarkers.registerDynamic('iss:camera', livePos, '#ffdd55', 'ISS 📷 live Earth-view camera', 'camera');
        done.dyn = true;
      }
      if (!done.nadir) {
        window.__spatialMarkers.register('iss:nadir', nadirOf(f), '#e0a040', 'ISS camera filming here', 1, 'camera');
        done.nadir = true;
      }
      updateLine(f, nadirOf(f));
    }
  }

  setInterval(poll, 1500);
})();
