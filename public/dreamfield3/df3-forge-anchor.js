/* df3-forge-anchor.js — Plan 22 P1: THE DREAMFORGE IN SPACE — the anchor + the ray.
 *
 * Places a localized forge anchor at the radius of halfway-to-the-Moon, along the Bali
 * direction, and draws a RAY OF LIGHT from the Earth's surface through Bali out to that
 * anchor — a visible, findable "the forge lives here" beam any traveler can see from anywhere.
 *
 *   DF3ForgeAnchor.init(scene, R)   -> { anchor, ray, group, getAnchor() }
 *
 * GEOMETRY (all real, no invented numbers):
 *   Bali = { lat: -8.525464, lon: 115.256483 }
 *   halfway-to-Moon = 192,200 km from Earth's centre (Moon is 384,400 km)
 *   anchor = normalize(baliPos) * (R + 192200)   // R = 6371 scene units = km
 *
 * The ray is the axis: Earth centre → Bali surface → anchor. It reuses the same tether
 * convention dreamfield1 already draws (baliPos → halfwayPos → moonPos), extended to the
 * forge's radius. The anchor is a glowing pin; the ray is an additive beam.
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var BALI = { lat: -8.525464, lon: 115.256483 };
  var HALFWAY_KM = 192200;   // half of 384,400 km (Earth→Moon mean distance)

  function ll(lat, lon, r) {
    var la = lat * Math.PI / 180, lo = -lon * Math.PI / 180;
    return new T.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), r * Math.cos(la) * Math.sin(lo));
  }

  function init(scene, R) {
    R = R || 6371;
    var group = new T.Group(); group.name = 'dreamforge-anchor';
    scene.add(group);

    var baliPos = ll(BALI.lat, BALI.lon, R);
    var dir = baliPos.clone().normalize();
    var anchor = dir.clone().multiplyScalar(R + HALFWAY_KM);

    // ── the ray of light: Earth surface → anchor (additive beam, camera-visible from anywhere) ──
    var surface = dir.clone().multiplyScalar(R * 1.001);
    var rayGeo = new T.BufferGeometry().setFromPoints([surface, anchor]);
    var ray = new T.Line(rayGeo, new T.LineBasicMaterial({
      color: 0xff8fb0, transparent: true, opacity: 0.55, blending: T.AdditiveBlending, depthWrite: false
    }));
    ray.renderOrder = -1;
    group.add(ray);

    // a soft additive glow along the beam (a second, thicker line for the halo)
    var haloGeo = new T.BufferGeometry().setFromPoints([surface, anchor]);
    var halo = new T.Line(haloGeo, new T.LineBasicMaterial({
      color: 0xff8fb0, transparent: true, opacity: 0.18, blending: T.AdditiveBlending, depthWrite: false
    }));
    halo.renderOrder = -1;
    group.add(halo);

    // ── the anchor pin: a glowing pink marker at the forge's radius ──
    var pin = new T.Mesh(new T.IcosahedronGeometry(R * 0.6, 1), new T.MeshBasicMaterial({
      color: 0xff8fb0, transparent: true, opacity: 0.9, blending: T.AdditiveBlending
    }));
    pin.position.copy(anchor);
    group.add(pin);

    // a halo sphere around the pin
    var pinHalo = new T.Mesh(new T.SphereGeometry(R * 1.6, 24, 16), new T.MeshBasicMaterial({
      color: 0xff8fb0, transparent: true, opacity: 0.14, blending: T.AdditiveBlending, depthWrite: false
    }));
    pinHalo.position.copy(anchor);
    group.add(pinHalo);

    // a label sprite: "⚒️ the forge"
    var cv = document.createElement('canvas'); cv.width = 256; cv.height = 64;
    var x = cv.getContext('2d');
    x.fillStyle = 'rgba(8,12,20,.6)'; x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#ffb3c8'; x.font = 'bold 22px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText('⚒️ the forge', 128, 32);
    var label = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(cv), transparent: true, depthTest: false }));
    label.scale.set(R * 4, R * 1, 1);
    label.position.copy(anchor).add(dir.clone().multiplyScalar(R * 2.5));
    group.add(label);

    // ── animate: the pin pulses, the ray breathes ──
    var t = 0;
    function tick(dt) {
      t += dt || 0.016;
      var pulse = 1 + 0.15 * Math.sin(t * 2);
      pin.scale.setScalar(pulse);
      pinHalo.scale.setScalar(1 + 0.1 * Math.sin(t * 1.3));
      ray.material.opacity = 0.45 + 0.15 * Math.sin(t * 1.1);
    }

    var api = {
      group: group, anchor: anchor, ray: ray, pin: pin,
      getAnchor: function() { return anchor; },
      getBali: function() { return baliPos; },
      tick: tick
    };
    root.__df3ForgeAnchor = api;
    return api;
  }

  root.DF3ForgeAnchor = { init: init, BALI: BALI, HALFWAY_KM: HALFWAY_KM };
})(window);
