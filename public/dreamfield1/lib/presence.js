/* presence.js — MULTI-USER PRESENCE: the field becomes shared. Each browser mints a stable
   identity, beats its position (the camera's subsatellite point) into the triangle bus every 8s,
   and renders every OTHER live presence as a coloured dot + name at their position. Real humans
   are now visible to each other in the field — the VR/multiplayer future, one beat at a time.
*/
(function () {
  'use strict';
  var T = null, scene = null, group = null;
  var COLORS = [0x58e6ff, 0xff8fb0, 0x9effa0, 0xffd700, 0xb388ff, 0xf5a050];
  var BEAT_MS = 8000;

  var ME = (function () {
    try { var s = JSON.parse(localStorage.getItem('df-me')); if (s && s.name) return s; } catch (e) {}
    var me = { name: 'dreamer-' + Math.random().toString(36).slice(2, 6), color: COLORS[Math.floor(Math.random() * COLORS.length)] };
    try { localStorage.setItem('df-me', JSON.stringify(me)); } catch (e) {}
    return me;
  })();

  function ready() { T = window.THREE; scene = window.__dfScene || window.__scene; return !!(T && scene); }

  function nameSprite(text, color) {
    var c = document.createElement('canvas'); c.width = 256; c.height = 48;
    var x = c.getContext('2d');
    x.font = '600 20px ui-monospace, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillStyle = 'rgba(5,9,17,.8)'; x.fillRect(0, 0, 256, 48);
    x.fillStyle = '#' + color.toString(16).padStart(6, '0'); x.fillText(text, 128, 25);
    var tex = new T.CanvasTexture(c);
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    s.scale.set(4, 0.75, 1);
    return s;
  }

  function marker(name, color) {
    var g = new T.Group();
    var dot = new T.Mesh(new T.SphereGeometry(0.7, 8, 8), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.9, depthWrite: false }));
    g.add(dot);
    var halo = new T.Mesh(new T.TorusGeometry(1.2, 0.06, 8, 32), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.55, depthWrite: false }));
    g.add(halo);
    var sp = nameSprite(name, color);
    sp.position.y = 2.2;
    g.add(sp);
    return g;
  }

  function render(presence) {
    if (!group) { group = new T.Group(); group.name = 'presence-avatars'; scene.add(group); }
    var seen = {};
    presence.forEach(function (p) {
      seen[p.name] = true;
      var g = group.getObjectByName('presence:' + p.name);
      if (!g) { g = marker(p.name, COLORS[(p.name.length || 0) % COLORS.length]); g.name = 'presence:' + p.name; group.add(g); }
      g.position.set(p.pos[0], p.pos[1], p.pos[2]);
    });
    // drop markers whose presence expired
    var stale = group.children.filter(function (c) { return c.name.indexOf('presence:') === 0 && !seen[c.name.slice(9)]; });
    stale.forEach(function (c) { group.remove(c); });
  }

  function beat() {
    var t = window.__dfTarget;
    if (!t || !t.pos) return;
    // the subsatellite point: project the target's direction onto the surface (R = 100 field units)
    var p = t.pos, r = Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) || 1, R = 100;
    fetch('/api/triangle/beat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ai: ME.name, kind: 'host', pos: [p.x / r * R, p.y / r * R, p.z / r * R], realm: 'dreamfield' })
    }).catch(function () {});
  }
  function poll() {
    fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (j) {
      var others = (j.presence || []).filter(function (p) { return p.name !== ME.name; });
      render(others);
    }).catch(function () {});
  }

  function start() {
    if (!ready()) { setTimeout(start, 800); return; }
    beat(); poll();
    setInterval(beat, BEAT_MS);
    setInterval(poll, BEAT_MS);
    console.log('[presence] ' + ME.name + ' is in the field');
  }
  start();
})();
