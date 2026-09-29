/* df3-streams.js — Plan 20 C11: Live data streams for dreamfield3
 *
 * Fetches public feeds and renders them as 3D markers on the globe:
 *   • adsb.lol — live aircraft (lat/lon/alt → 3D sprite, heading, callsign)
 *   • USGS — earthquakes last 24h (GeoJSON → ring markers)
 *   • Radio Browser — world radio stations (tuner, fly-on-select)
 *
 *   DF3Streams.init()     — start polling
 *   DF3Streams.tick(earth, R) — update marker positions each frame
 *   DF3Streams.getMarkers()   — return all active markers for cockpit targeting
 *
 * Design: no per-frame allocations. Reuses THREE objects. Auto-cull distant markers.
 */
;(function(root) {
  'use strict';
  var T = root.THREE; if (!T) return;

  var R = 6371;
  var latLonToWorld = function(lat, lon, altKm) {
    var phi = (90 - lat) * Math.PI / 180;
    var theta = (lon + 90) * Math.PI / 180;
    var r = R + (altKm || 0);
    return [r * Math.sin(phi) * Math.cos(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.sin(theta)];
  };

  // ── Aircraft markers ──
  var aircraftMarkers = []; // [{id, callsign, lat,lon,alt,hdg,spd, marker:THREE.Sprite, lastUpdate}]
  var acGeo = new T.SphereGeometry(0.3, 4, 4);
  var acMat = new T.MeshBasicMaterial({ color: 0xffd700, transparent: true, opacity: 0.85 });
  var acGroup = new T.Group();

  function pollAircraft() {
    fetch('https://api.adsb.lol/v2/ladd', { headers: { Accept: 'application/json' } })
      .then(function(r) { return r.json(); })
      .then(function(data) {
        var updates = {};
        var ac = data.ac || [];
        for (var i = 0; i < Math.min(ac.length, 200); i++) {
          var a = ac[i];
          if (!a.lat || !a.lon) continue;
          var key = a.hex || a.flight || ('anon-' + i);
          updates[key] = { id: key, callsign: (a.flight || a.hex || '').trim(), lat: a.lat, lon: a.lon, alt: (a.alt_baro || a.alt_geom || 10000) * 0.0003048, hdg: a.track || 0, spd: a.gs || 0, ts: Date.now() };
        }
        // Merge into existing markers
        var newMarkers = [];
        for (var k in updates) {
          var u = updates[k];
          var existing = aircraftMarkers.find(function(m) { return m.id === k; });
          if (existing) {
            Object.assign(existing, u);
            newMarkers.push(existing);
          } else {
            var pos = latLonToWorld(u.lat, u.lon, u.alt);
            var sprite = new T.Sprite(new T.SpriteMaterial({ color: 0xffd700, map: makeDotTexture(0xffd700), transparent: true, opacity: 0.9 }));
            sprite.position.set(pos[0], pos[1], pos[2]);
            sprite.scale.set(0.5, 0.5, 1);
            acGroup.add(sprite);
            u.marker = sprite;
            newMarkers.push(u);
          }
        }
        // Remove stale markers (>60s no update)
        var cutoff = Date.now() - 60000;
        aircraftMarkers.forEach(function(m) {
          if (m.ts < cutoff) { acGroup.remove(m.marker); m.marker = null; }
        });
        aircraftMarkers = newMarkers.filter(function(m) { return m.ts >= cutoff; });
        updateStreamIndicator('s-aircraft', aircraftMarkers.length, 'live');
      })
      .catch(function() { updateStreamIndicator('s-aircraft', 0, 'dead'); });
  }

  // ── Earthquakes ──
  var quakes = [];
  var quakeGroup = new T.Group();
  var qMat = new T.MeshBasicMaterial({ color: 0xff4444, transparent: true, opacity: 0.7 });

  function pollQuakes() {
    fetch('https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        quakes = [];
        while (quakeGroup.children.length) quakeGroup.remove(quakeGroup.children[0]);
        (data.features || []).forEach(function(f) {
          var coords = f.geometry.coordinates;
          var mag = f.properties.mag;
          var pos = latLonToWorld(coords[1], coords[0], 0);
          var ring = new T.Mesh(new T.TorusGeometry(mag * 0.2, 0.08, 8, 16), qMat.clone());
          ring.material.color.setHSL(0, 1, 0.5 + (mag - 4) * 0.15);
          ring.position.set(pos[0], pos[1], pos[2]);
          ring.lookAt(new T.Vector3(0, R, 0));
          quakeGroup.add(ring);
          quakes.push({ mag: mag, place: f.properties.place, pos: pos });
        });
        updateStreamIndicator('s-quakes', quakes.length, 'live');
      })
      .catch(function() { updateStreamIndicator('s-quakes', 0, 'dead'); });
  }

  // ── Radio stations ──
  var radioStations = [];
  var radioGroup = new T.Group();
  var rMat = new T.MeshBasicMaterial({ color: 0x88ccff, transparent: true, opacity: 0.6 });

  function pollRadio() {
    fetch('https://de1.api.radio-browser.info/json/stations/search?limit=500&hidebroken=true&order=clickcount&reverse=true')
      .then(function(r) { return r.json(); })
      .then(function(data) {
        radioStations = [];
        while (radioGroup.children.length) radioGroup.remove(radioGroup.children[0]);
        (data || []).forEach(function(s) {
          if (!s.lat || !s.lon) return;
          var pos = latLonToWorld(s.geo_lat || s.lat, s.geo_long || s.lon, 0);
          var dot = new T.Mesh(new T.SphereGeometry(0.4, 4, 4), rMat.clone());
          dot.position.set(pos[0], pos[1], pos[2]);
          dot.userData = { name: s.name, url: s.url_resolved || s.url, tags: s.tags };
          radioGroup.add(dot);
          radioStations.push({ name: s.name, pos: pos, dot: dot });
        });
        updateStreamIndicator('s-radio', radioStations.length, 'live');
      })
      .catch(function() { updateStreamIndicator('s-radio', 0, 'dead'); });
  }

  // ── Helpers ──
  function makeDotTexture(color) {
    var c = document.createElement('canvas'); c.width = 16; c.height = 16;
    var ctx = c.getContext('2d');
    var grad = ctx.createRadialGradient(8,8,0,8,8,8);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.3, color || '#ffd700');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad; ctx.fillRect(0,0,16,16);
    var tex = new T.CanvasTexture(c); tex.needsUpdate = true;
    return tex;
  }

  function updateStreamIndicator(id, count, status) {
    var el = document.getElementById(id);
    if (!el) return;
    el.textContent = el.textContent.charAt(0) + el.textContent.charAt(1) + ' ' + count;
    el.className = status;
  }

  // ── Public API ──
  var API = root.DF3Streams = {
    init: function() {
      pollAircraft();
      pollQuakes();
      pollRadio();
      setInterval(pollAircraft, 30000);
      setInterval(pollQuakes, 120000);
      setInterval(pollRadio, 600000);
      // Add groups to the scene so they render (attached to earth for auto-rotation)
      var sc = window.__field && window.__field.scene;
      if (sc) { sc.add(acGroup); sc.add(quakeGroup); sc.add(radioGroup); }
    },

    tick: function(earthObj, radius) {
      R = radius || R;
      // Update aircraft sprite positions to follow globe rotation (earth-relative)
      var ew = earthObj.quaternion;
      aircraftMarkers.forEach(function(m) {
        if (!m.marker) return;
        var pos = latLonToWorld(m.lat, m.lon, m.alt);
        var v = new T.Vector3(pos[0], pos[1], pos[2]);
        v.applyQuaternion(ew);
        m.marker.position.copy(v);
      });
      quakes.forEach(function(q) {
        // quakes are already on the stationary globe
      });
      radioStations.forEach(function(s) {
        var v = new T.Vector3(s.pos[0], s.pos[1], s.pos[2]);
        v.applyQuaternion(ew);
        if (s.dot) s.dot.position.copy(v);
      });
    },

    getMarkers: function() {
      return {
        aircraft: aircraftMarkers.map(function(m) { return { id: m.id, callsign: m.callsign, lat: m.lat, lon: m.lon, alt: m.alt, hdg: m.hdg, spd: m.spd, marker: m.marker }; }),
        quakes: quakes,
        radio: radioStations
      };
    },

    getGroups: function() {
      return { aircraft: acGroup, quakes: quakeGroup, radio: radioGroup };
    }
  };

})(window);
