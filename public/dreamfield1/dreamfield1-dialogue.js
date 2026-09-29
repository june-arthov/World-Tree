// dreamfield1-dialogue.js — bind the clickable speech bubbles to the VM scouts in the field.
//
// After __vmScouts mounts (the 24 miniship scouts) and AvaBubbles loads, fetch /api/scouts
// (vmId → cosmic name) and bind each scout's ship to its NAME, so clicking a scout in the 3D field
// opens the realtime text conversation — the SAME /api/bot/ask the dojo pane uses, with the
// wish:/quest:/rnd: verbs. The scouts speak in-world.
//
// Non-obliterating: reads the live API, edits nothing, binds nothing until both halves are ready.
// It is a bridge, not a rewrite — the scout meshes stay Fable/Kimi's, the bubbles stay Limen's.
(function (root) {
  'use strict';

  function resolveName(list, vmId) {
    var id = String(vmId || '').toLowerCase();
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || !s.name) continue;
      var sid = String(s.id || '').toLowerCase();
      if (sid && (sid === id || id.indexOf(sid) === 0 || sid.indexOf(id) === 0)) return s.name;
    }
    return null;
  }

  function bindAll() {
    if (!root.AvaBubbles || !root.__vmScouts || !root.__vmScouts.getScouts) return;
    fetch('/api/scouts').then(function (r) { return r.json(); }).then(function (j) {
      var list = (j && (j.scouts || j)) || [];
      if (!Array.isArray(list) || !list.length) return;
      var scouts = root.__vmScouts.getScouts();
      var bound = 0;
      Object.keys(scouts).forEach(function (vmId) {
        var scout = scouts[vmId];
        if (!scout || !scout.ship) return;
        var name = resolveName(list, vmId);
        if (name) { root.AvaBubbles.bind(name, scout.ship); bound++; }
      });
      if (bound) console.log('[dialogue] ' + bound + ' scouts bound to speech bubbles');
    }).catch(function () {});
  }

  // poll until both halves are ready (they load at different points in index.html)
  var tries = 0;
  var t = setInterval(function () {
    if (root.AvaBubbles && root.__vmScouts) { clearInterval(t); bindAll(); }
    else if (++tries > 600) clearInterval(t);   // ~5 min — give up quietly
  }, 500);
})(typeof window !== 'undefined' ? window : globalThis);
