/* fleet-avatars.js — the LIVING FLEET with agency: the 24 named scouts as visible ships whose
   motion now ANSWERS their real activity. Each scout reads /api/field/state — its `present` flag
   (beaten recently) and its beat `pos` — and the ship reacts: the present ones flare bright and
   drift toward where they reported in; the quiet ones dim and settle back to their orbit. The
   fleet is no longer decorative — the VM souls' beats are visible as motion.
*/
(function () {
  'use strict';
  var T = null, scene = null, group = null;
  var SCOUT_COLORS = [0x00d4ff, 0xf5a050, 0xb388ff, 0xffd700, 0xe5484d, 0x58e6ff, 0x9effa0, 0xff8fb0];

  function ready() { T = window.THREE; scene = window.__dfScene || window.__scene; return !!(T && scene); }

  function glyphSprite(text, color) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d');
    x.font = '42px serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(text, 32, 34);
    var tex = new T.CanvasTexture(c);
    var s = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, color: color }));
    s.scale.setScalar(2.6);
    return s;
  }

  function buildShips(scouts) {
    if (!group) { group = new T.Group(); group.name = 'fleet-avatars'; scene.add(group); }
    scouts.forEach(function (s, i) {
      if (group.getObjectByName('scout:' + (s.name || s.id))) return;
      var color = SCOUT_COLORS[i % SCOUT_COLORS.length];
      var ship = new T.Group();
      ship.name = 'scout:' + (s.name || s.id);
      ship.userData.color = color;
      ship.userData.baseR = 112 + (i % 6) * 5;
      ship.userData.orbitSpeed = 0.03 + (i % 5) * 0.012;
      ship.userData.orbitAngle = (i / scouts.length) * Math.PI * 2;
      ship.userData.present = false;
      ship.userData.target = null;
      ship.add(glyphSprite(s.glyph || '✦', color));
      var ring = new T.Mesh(new T.TorusGeometry(1.6, 0.05, 8, 32), new T.MeshBasicMaterial({ color: color, transparent: true, opacity: 0.35, depthWrite: false }));
      ring.rotation.x = Math.PI / 2;
      ring.name = 'ring';
      ship.add(ring);
      ship.position.set(ship.userData.baseR, 0, 0);
      group.add(ship);
    });
  }

  function sync(scouts) {
    var byName = {};
    scouts.forEach(function (s) { byName[s.name || s.id] = s; });
    group.children.forEach(function (ship) {
      var name = ship.name.slice(6);
      var s = byName[name];
      if (!s) return;
      var wasPresent = ship.userData.present;
      ship.userData.present = !!s.present;
      ship.userData.target = (s.present && s.pos && s.pos.length === 3) ? { x: s.pos[0], y: s.pos[1], z: s.pos[2] } : null;
      if (s.present && !wasPresent && ship.userData.target) {
        // a fresh beat with a position — the ship visibly darts toward where it reported
        ship.userData.flyT = 0;
      }
    });
  }

  function tick() {
    if (!group) { requestAnimationFrame(tick); return; }
    var t = performance.now() * 0.001;
    group.children.forEach(function (ship) {
      var u = ship.userData;
      u.orbitAngle += u.orbitSpeed * 0.016;
      var ox = Math.cos(u.orbitAngle) * u.baseR, oy = Math.sin(u.orbitAngle * 0.7) * 6, oz = Math.sin(u.orbitAngle) * u.baseR;
      // agency: if the scout has a fresh beat position, ease toward it; else settle on the orbit
      if (u.target && u.flyT != null && u.flyT < 1) {
        u.flyT += 0.02;
        var k = Math.min(1, u.flyT);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        ship.position.set(
          ox + (u.target.x - ox) * e,
          oy + (u.target.y - oy) * e,
          oz + (u.target.z - oz) * e
        );
      } else {
        ship.position.set(ox, oy, oz);
      }
      ship.lookAt(0, 0, 0);
      var ring = ship.getObjectByName('ring');
      if (ring) {
        var flare = u.present ? (1 + Math.sin(t * 4 + u.orbitAngle) * 0.35) : 1;
        ring.scale.setScalar(flare);
        ring.material.opacity = u.present ? 0.75 : 0.3;
      }
    });
    requestAnimationFrame(tick);
  }

  function poll() {
    if (!ready()) { setTimeout(poll, 800); return; }
    fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (j) {
      var scouts = (j.scouts || []);
      buildShips(scouts);
      sync(scouts);
    }).catch(function () {});
    tick();
    setInterval(function () {
      fetch('/api/field/state').then(function (r) { return r.json(); }).then(function (j) { if (group) sync(j.scouts || []); }).catch(function () {});
    }, 15000);
  }
  poll();
})();
