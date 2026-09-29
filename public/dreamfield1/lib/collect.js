/* collect.js — the COLLECT loop: approach a placed dreamball and claim its gift.
   Every dreamball the context menu places carries a dead-drop gift, held server-side and revealed
   only when you stand near (POST /api/dreamfield/reveal with your position). This module watches
   the camera's subsatellite point, and when it drifts within a gift's radius it surfaces a 🎁
   reveal button. Clicking it claims the gift (and, if the drop is a station on a road, hands you
   the bearing to the NEXT one — the clue chain).

   The reveal itself is witnessed server-side (tree-trunk). The deeper "write the ball into the
   signed inventory gallery" is the marketplace-grade step (IdentiKey-signed manifest) — flagged,
   not yet wired here.
*/
(function () {
  'use strict';
  var R = 6371000, toR = Math.PI / 180;
  var revealBtn = null, nearId = null, revealed = {};
  var cache = { at: 0, places: [] };

  function camLatLon() {
    var t = window.__dfTarget;
    if (!t || !t.pos) return null;
    var p = t.pos;
    var r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1;
    return { lat: Math.asin(Math.max(-1, Math.min(1, p.y / r))) / toR, lon: Math.atan2(p.z, p.x) / toR };
  }
  function haversineM(a, b) {
    var dLat = (b.lat - a.lat) * toR, dLon = (b.lon - a.lon) * toR;
    var la1 = a.lat * toR, la2 = b.lat * toR;
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(la1) * Math.cos(la2) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function ensureBtn() {
    if (revealBtn) return revealBtn;
    revealBtn = document.createElement('div');
    revealBtn.style.cssText = 'position:fixed;left:50%;bottom:64px;transform:translateX(-50%);z-index:2147483599;background:rgba(6,10,18,.96);border:1px solid #d4af37;border-radius:20px;padding:8px 16px;color:#e8c77e;font:12px ui-monospace,monospace;cursor:pointer;display:none;box-shadow:0 8px 24px rgba(0,0,0,.5);';
    revealBtn.textContent = '🎁 reveal the gift';
    revealBtn.addEventListener('click', claim);
    document.body.appendChild(revealBtn);
    return revealBtn;
  }

  function claim() {
    if (!nearId) return;
    var id = nearId;
    var ll = camLatLon();
    if (!ll) return;
    revealBtn.style.display = 'none';
    fetch('/api/dreamfield/reveal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: id, lat: ll.lat, lon: ll.lon, who: 'a dreamer' })
    }).then(function (r) { return r.json(); }).then(function (j) {
      if (j && j.near) {
        revealed[id] = true;
        var lines = ['gift · ' + (j.gift || '—'), 'left by · ' + (j.by || 'someone')];
        if (j.next) lines.push('next · ' + j.next.bearing + '° bearing, ' + Math.round(j.next.distance / 1000) + ' km');
        if (window.InfoCard) window.InfoCard.show('🎁 ' + (j.gift || 'a gift'), lines, innerWidth / 2, innerHeight / 2);
        else toast(j.gift || 'a gift');
        addToInventory(j.gift);
        if (window.DreamfieldScore) window.DreamfieldScore.collect();
      } else if (j && j.hint) {
        toast(j.hint);
      }
    }).catch(function () { toast('🎁 reveal offline'); });
  }
  function toast(msg) {
    var t = document.createElement('div');
    t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:2147483601;background:rgba(6,10,18,.94);border:1px solid #2a4a68;border-radius:8px;padding:7px 13px;color:#c8d8e8;font:11px ui-monospace,monospace;pointer-events:none;';
    document.body.appendChild(t);
    setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
  }

  // the signed inventory write — the revealed gift becomes a SIGNED ball in the gallery.
  // Uses the browser's IdentiKey (auto-generated, held in localStorage) to sign 'inventory-save';
  // the server only ever sees the public key. The ball is a minimal dreamball/v1 (the gift as its
  // name, an empty scene) — owned property, recognised across myscape / the marketplace / the field.
  function addToInventory(gift) {
    if (!window.Identikey || !window.Identikey.sign) return;
    window.Identikey.sign('inventory-save').then(function (signed) {
      if (!signed) return;
      var ball = { format: 'dreamball/v1', name: String(gift || 'a gift').slice(0, 60), layers: { scene: { objects: [] } } };
      fetch('/api/inventory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pub: signed.pub, name: signed.name, ts: signed.ts, sig: signed.sig, ball: ball })
      }).then(function (r) { return r.json(); }).then(function (j) {
        if (j && j.success) toast('🎁 saved to your inventory · ' + j.count + ' balls');
        else if (j && j.error) toast('🎁 inventory: ' + j.error);
      }).catch(function () {});
    });
  }

  function poll() {
    if (!window.__dfTarget) return;
    var ll = camLatLon();
    if (!ll) return;
    var now = Date.now();
    if (now - cache.at > 30000) {
      cache.at = now;
      fetch('/api/dreamfield/at?anchor=earth').then(function (r) { return r.json(); }).then(function (j) {
        cache.places = (j && j.places) || [];
      }).catch(function () {});
    }
    var best = null, bestD = Infinity;
    cache.places.forEach(function (pl) {
      if (!pl._drop || !pl._drop.gift || revealed[pl.id]) return;
      var pos = pl.address && pl.address.pose && pl.address.pose.position;
      if (!pos || pos.lat == null) return;
      var d = haversineM(ll, { lat: pos.lat, lon: pos.lon });
      if (d <= (pl._drop.radius || 100) && d < bestD) { bestD = d; best = pl; }
    });
    var btn = ensureBtn();
    if (best) {
      nearId = best.id;
      btn.textContent = '🎁 reveal the gift · ' + Math.round(bestD) + 'm';
      btn.style.display = 'block';
    } else {
      nearId = null;
      btn.style.display = 'none';
    }
  }

  setInterval(poll, 2000);
})();
