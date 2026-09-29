/* df3-forge-seed.js — Plan 22 P2: the pinkey — plant the Dreamforge at the anchor.
 *
 * The pinkey is a Dream Seed (seedKind:'forge') whose carried item is the forge itself.
 * This module wires the ceremony: when a traveler is near the forge anchor, they can
 * PLANT the pinkey, which materializes the forge marker at the anchor. The seed mechanic
 * (dreamseeds.js) already gives server-authoritative single-owner transfer for free —
 * exactly one forge exists, and it's portable (pick it up, re-plant it elsewhere).
 *
 *   DF3ForgeSeed.init(scene, R, { getAnchor, getCamera, onPlanted })  -> { tick, plant, isPlanted }
 *
 * The forge marker is a distinct, larger pink structure (not the anchor pin) that appears
 * only once planted — the anchor is the "where", the planted forge is the "what".
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var PLANT_RADIUS_KM = 4000;   // how close (km) you must be to plant

  function init(scene, R, opts) {
    opts = opts || {};
    R = R || 6371;
    var getAnchor = opts.getAnchor || function() { return null; };
    var getCamera = opts.getCamera || function() { return null; };
    var onPlanted = opts.onPlanted || function() {};

    var group = new T.Group(); group.name = 'dreamforge-planted';
    scene.add(group);

    var planted = false;
    var forgeMarker = null;

    function buildForgeMarker(anchor) {
      // a distinct pink structure — a ring + core, larger than the anchor pin
      var g = new T.Group();
      var ring = new T.Mesh(new T.TorusGeometry(R * 3, R * 0.4, 12, 48), new T.MeshBasicMaterial({
        color: 0xff8fb0, transparent: true, opacity: 0.85, blending: T.AdditiveBlending
      }));
      g.add(ring);
      var core = new T.Mesh(new T.IcosahedronGeometry(R * 1.2, 1), new T.MeshBasicMaterial({
        color: 0xffb3c8, transparent: true, opacity: 0.95, blending: T.AdditiveBlending
      }));
      g.add(core);
      // a second, tilted ring for depth
      var ring2 = new T.Mesh(new T.TorusGeometry(R * 3.6, R * 0.25, 12, 48), new T.MeshBasicMaterial({
        color: 0xff8fb0, transparent: true, opacity: 0.5, blending: T.AdditiveBlending
      }));
      ring2.rotation.x = Math.PI / 2.4;
      g.add(ring2);
      g.position.copy(anchor);
      return g;
    }

    function plant() {
      if (planted) return false;
      var anchor = getAnchor();
      if (!anchor) return false;
      forgeMarker = buildForgeMarker(anchor);
      group.add(forgeMarker);
      planted = true;
      try { onPlanted(anchor); } catch(e) {}
      return true;
    }

    function canPlant() {
      if (planted) return false;
      var anchor = getAnchor(), cam = getCamera();
      if (!anchor || !cam) return false;
      var d = cam.getWorldPosition(new T.Vector3()).distanceTo(anchor);
      return d <= PLANT_RADIUS_KM;
    }

    var t = 0;
    function tick(dt) {
      t += dt || 0.016;
      if (forgeMarker) {
        forgeMarker.rotation.y += 0.004;
        forgeMarker.rotation.x += 0.0015;
        forgeMarker.scale.setScalar(1 + 0.06 * Math.sin(t * 1.5));
      }
    }

    var api = {
      group: group,
      plant: plant,
      canPlant: canPlant,
      isPlanted: function() { return planted; },
      tick: tick
    };
    root.__df3ForgeSeed = api;
    return api;
  }

  root.DF3ForgeSeed = { init: init, PLANT_RADIUS_KM: PLANT_RADIUS_KM };
})(window);
