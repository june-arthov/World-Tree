// call-pulse.js — the call: one dreamer signals light, and every listening field flares their marker.
//
// The Wishing Tree's "find each other before any bot reaches them" made into a wire: a signal rides
// the existing bus (POST /api/triangle/say with type:'call'), and every open field pulses the caller's
// marker — direct, human-to-human, no scout routing, no tree. The tree only echoes the light.
(function (root) {
  'use strict';

  var lastId = 0;

  function call(from, text) {
    var who = from || 'a traveler';
    return fetch('/api/triangle/say', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: who, to: 'all', type: 'call', text: text || (who + ' signals light') })
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; });
  }

  function listen() {
    return fetch('/api/triangle/poll?ai=all&since=' + lastId).then(function (r) { return r.json(); }).then(function (j) {
      (j.msgs || []).forEach(function (m) {
        if (m.type === 'call' && m.from && root.__spatialMarkers) root.__spatialMarkers.pulse(m.from);
      });
      if (j.lastId) lastId = j.lastId;
      return j;
    }).catch(function () { return null; });
  }

  root.CallPulse = { call: call, listen: listen };
  if (typeof module !== 'undefined' && module.exports) module.exports = { call: call, listen: listen };

  // self-boot: keep an ear on the bus while the page is open
  if (typeof window !== 'undefined') {
    listen();
    setInterval(listen, 3000);
  }
})(typeof window !== 'undefined' ? window : globalThis);
