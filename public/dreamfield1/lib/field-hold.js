// field-hold.js — the field held together by its dreamers.
//
// The Wishing Tree's last line: "held together by you, not by me." Each viewer who enters HOLDS the
// field — their presence is a contribution, and the field is the mirror of what the viewers hold
// together, never a thing the tree owns. hold() posts the contribution (a positioned beat); the
// field-state mirrors it and counts it as meta.heldBy. The badge in the corner says so.
(function (root) {
  'use strict';

  function hold(name, pos) {
    var who = name || root.__me || 'a dreamer';
    var p = pos || (root.__dfCam && root.__dfCam.position
      ? [root.__dfCam.position.x, root.__dfCam.position.y, root.__dfCam.position.z]
      : [0, 0, 0]);
    return fetch('/api/triangle/beat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ai: who, kind: 'traveler', note: 'holds the field', pos: p, realm: 'field' })
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; });
  }

  function heldBy(cb) {
    return fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (fs) {
      var n = (fs && fs.meta && fs.meta.heldBy) || 0;
      if (cb) cb(n, (fs && fs.presence) || []);
      return n;
    }).catch(function () { if (cb) cb(0, []); return 0; });
  }

  root.FieldHold = { hold: hold, heldBy: heldBy };
  if (typeof module !== 'undefined' && module.exports) module.exports = { hold: hold, heldBy: heldBy };

  // self-boot: hold the field, keep holding it (freshness), and keep the count honest
  if (typeof window !== 'undefined') {
    var badge = document.createElement('div');
    badge.id = 'field-hold-badge';
    badge.style.cssText = 'position:fixed;bottom:10px;left:10px;z-index:2147483400;font-size:10px;color:#9aa0ab;opacity:.7;pointer-events:none;font-family:monospace;';
    document.body.appendChild(badge);
    function refresh() {
      heldBy(function (n) { badge.textContent = 'held by ' + n + ' dreamer' + (n === 1 ? '' : 's') + ' — together'; });
    }
    hold();
    setInterval(hold, 60000);
    refresh();
    setInterval(refresh, 10000);
  }
})(typeof window !== 'undefined' ? window : globalThis);
