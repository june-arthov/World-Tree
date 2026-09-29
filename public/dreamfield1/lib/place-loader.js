/* place-loader.js — re-place the PERSISTED objects on load.
   Reads the field's own store (/api/dreamfield/at?anchor=earth) and re-registers every
   earth-anchored pin + dreamball as a spatial marker, so what a user places survives a reload.
   The gift inside a dreamball is held server-side (revealed near, via /api/dreamfield/reveal),
   so we only hint "has a gift" — never leak it.
*/
(function () {
  'use strict';

  function geoToField(lat, lon, R) {
    R = R || 100;
    var la = lat * Math.PI / 180, lo = lon * Math.PI / 180;
    return { x: R * Math.cos(la) * Math.cos(lo), y: R * Math.sin(la), z: R * Math.cos(la) * Math.sin(lo) };
  }

  function load() {
    if (!window.__spatialMarkers) return;
    Promise.all([
      fetch('/api/dreamfield/at?anchor=earth').then(function (r) { return r.json(); }),
      fetch('/api/dreamfield/places').then(function (r) { return r.json(); })
    ]).then(function (res) {
      var j = res[0], scapes = res[1];
      // scape map: id → what.ref (the room's URL) for portal traversal
      var scapeUrl = {};
      Object.keys((scapes && scapes.places) || {}).forEach(function (k) {
        var s = scapes.places[k];
        if (s && s.what && s.what.kind === 'scape' && s.what.ref) scapeUrl[s.id] = s.what.ref;
      });
      (j.places || []).forEach(function (pl) {
        var kind = pl.what && pl.what.kind;
        if (kind !== 'pin' && kind !== 'dreamball' && kind !== 'media' && kind !== 'portal' && kind !== 'trap') return;
        var pos = pl.address && pl.address.pose && pl.address.pose.position;
        if (!pos || pos.lat == null) return;
        var p = geoToField(pos.lat, pos.lon);
        var color = kind === 'pin' ? '#7fd7c0' : (kind === 'media' ? '#58e6ff' : (kind === 'portal' ? '#e0a040' : (kind === 'trap' ? '#e05050' : '#b48cff')));
        var hasGift = !!(pl._drop && pl._drop.gift);
        var detail = {
          name: pl.note || kind,
          kind: kind,
          location: pos.lat.toFixed(2) + '°, ' + pos.lon.toFixed(2) + '°',
          by: pl.who || 'someone',
          gift: hasGift ? 'approach to reveal' : null
        };
        if (kind === 'portal' && pl.what && pl.what.ref) {
          var scapeId = String(pl.what.ref).replace('scape:', '');
          detail.travel = scapeUrl[scapeId] || scapeUrl[pl.what.ref] || ('/scape/' + encodeURIComponent(scapeId));
        }
        window.__spatialMarkers.register('placed:' + pl.id, p, color,
          (pl.note || kind) + (hasGift ? ' · has a gift' : ''), kind === 'pin' ? 2.5 : 3.5, 'places', detail);
      });
      // clue-chain — a gold great-circle trail between chained drops (the "road continues")
      if (window.__spatialMarkers && window.__spatialMarkers.arc) {
        (j.places || []).forEach(function (pl) {
          if (pl._drop && pl._drop.next) {
            window.__spatialMarkers.arc('placed:' + pl.id, 'placed:' + pl._drop.next, '#d4af37', 6);
          }
        });
      }
    }).catch(function () {});
  }

  var booted = false;
  function poll() {
    if (booted) return;
    if (window.__spatialMarkers) { booted = true; load(); }
  }
  setInterval(poll, 2000);
})();
