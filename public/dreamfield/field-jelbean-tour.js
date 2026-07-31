/* ══════════════════════════════════════════════════════════════════════════
   field-jelbean-tour.js — a third camera mode, and the jelbean flying the
   solar system on its own.

   WRITTEN AS A SEPARATE FILE ON PURPOSE. field-jelbean.js, field-moons.js and
   index.html were all sitting MODIFIED-UNCOMMITTED by devterm's loop when this was
   built (last write 22:29, two `claude --continue` sessions alive 34-37 h). Editing
   any of them would have destroyed work in flight - the exact clobber FORGE-RULES.md
   was written after. Nothing here touches those files; the module is injected by
   nginx and drives the existing public API.

   It hangs off two extension points the rebuild already provides, found by reading
   index.html rather than guessing:
     * window.__dfCamDriver(dt, now)  — return truthy and the page's own camera logic
       stands down for that frame (index.html:447). jelbean uses it for seat/chase;
       ORBIT below is a third consumer.
     * window.__dfFocusBody(key)      — focus a body (index.html:427).
   Planet world positions come from __fieldPlanets.group.children as `planet-<key>`,
   in AU, with 1 unit = 1 AU. Verified live: 8 keys, mercury..neptune, true positions.

   THREE CAMERA MODES
     SEAT   delegates to jelbean's own cockpit eye (it opens the door first, since
            you cannot sit in a sealed craft)
     CHASE  delegates to jelbean's own behind-and-above eye
     ORBIT  this file — a slow cinematic circle around the ship, framed so the
            destination planet stays in shot. The one that suits watching a crossing.

   THE TOUR
     Cruises planet to planet in orbital order, eases in and holds on arrival, then
     moves on and wraps around. The ship is pointed along its own velocity, so it
     travels face-first: measured in field-jelbean.js, GLASFACE/EYES sit at +Z while
     BACKBOOSTER sits at −Z, so +Z is forward.

   Position is only written while the tour runs, and the pre-tour transform is put
   back on stop, so jelbean's own flight/landing logic is never left corrupted.
   ══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || root.__jelbeanTour) return;
  root.__jelbeanTour = true;

  var ORDER = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
  var CRUISE_S = 9;          // seconds crossing between two worlds
  var HOLD_S = 4;            // seconds held at arrival
  var mode = 'off';          // 'off' | 'seat' | 'chase' | 'orbit'
  var touring = false;
  var leg = 0, legT = 0, holding = false, holdT = 0;
  var saved = null;          // ship transform before the tour took over
  var last = 0;
  var THREE_ = null;

  function J() { return root.__fieldJelbean || null; }
  function P() { return root.__fieldPlanets || null; }
  function T() { if (!THREE_) { try { THREE_ = THREE; } catch (e) {} } return THREE_; }
  function camera() { try { return cam; } catch (e) { return null; } }

  // planet-<key> nodes carry the live position; read them fresh every frame because
  // the planets keep orbiting while the tour runs
  function bodyNode(key) {
    var p = P(); if (!p || !p.group) return null;
    var kids = p.group.children || [], i;
    for (i = 0; i < kids.length; i++) if (kids[i].name === 'planet-' + key) return kids[i];
    return null;
  }
  function bodyPos(key, out) {
    var n = bodyNode(key); if (!n) return null;
    return n.getWorldPosition(out || new (T().Vector3)());
  }

  function say(t) {
    var el = document.getElementById('jbt-msg');
    if (el) el.textContent = t || '';
  }

  // ── the third camera ──────────────────────────────────────────────────────
  // A slow circle around the ship, tilted a little above the plane, with the far
  // plane opened up so a gas giant 30 AU away is not clipped away.
  var orbitAngle = 0;
  function installOrbitCam() {
    var t = T(); if (!t) return;
    var eye = new t.Vector3(), look = new t.Vector3(), tmp = new t.Vector3();
    root.__dfCamDriver = function (dt) {
      var j = J(); if (!j) return false;
      var m = null; try { m = j.model(); } catch (e) {}
      if (!m || !m.visible) return false;
      var c = camera(); if (!c) return false;

      orbitAngle += (dt || 0.016) * 0.22;                 // ~29 s per revolution
      var span = 0.02;                                     // AU: framing radius
      try { var st = j.status(); if (st && st.drawnSpan) span = Math.max(st.drawnSpan * 6, 0.004); } catch (e) {}

      m.getWorldPosition(look);
      eye.set(Math.cos(orbitAngle) * span, span * 0.42, Math.sin(orbitAngle) * span).add(look);

      // keep the destination roughly behind the ship in frame by nudging the eye
      // away from it, so a crossing reads as travel rather than hovering
      var dst = ORDER[(leg + 1) % ORDER.length];
      var dp = bodyPos(dst, tmp);
      if (dp) { eye.addScaledVector(dp.sub(look).normalize(), -span * 0.35); }

      var wantNear = Math.max(1e-7, span * 0.01);
      if (Math.abs(c.near - wantNear) > wantNear * 0.1) { c.near = wantNear; c.far = 4000; c.updateProjectionMatrix(); }
      c.position.copy(eye);
      c.up.set(0, 1, 0);
      c.lookAt(look);
      return true;                                         // we own the camera this frame
    };
  }

  function setMode(next) {
    var j = J(); if (!j) return;
    try { if (!j.status().loaded && !j.status().loading) j.show(); } catch (e) {}
    mode = next;
    if (next === 'orbit') {
      try { j.view('off'); } catch (e) {}                  // clears jelbean's driver
      installOrbitCam();
      say('ORBIT view');
    } else if (next === 'seat' || next === 'chase') {
      root.__dfCamDriver = null;                           // let jelbean install its own
      try { j.view(next); } catch (e) {}
      say(next.toUpperCase() + ' view');
    } else {
      root.__dfCamDriver = null;
      try { j.view('off'); } catch (e) {}
      say('free camera');
    }
    paint();
  }

  // ── the tour ──────────────────────────────────────────────────────────────
  function startTour() {
    var j = J(); if (!j) return;
    try { if (!j.status().loaded) j.show(); } catch (e) {}
    var m = null; try { m = j.model(); } catch (e) {}
    if (!m) { say('ship still loading (17.8 MB) — press again in a moment'); return; }
    if (!saved) saved = { pos: m.position.clone(), quat: m.quaternion.clone(), parent: m.parent };
    // jelbean's own loop must not also be writing the position
    try { j.pilot(false); } catch (e) {}
    touring = true; leg = 0; legT = 0; holding = false; holdT = 0;
    if (mode === 'off') setMode('orbit');
    paint();
  }

  function stopTour() {
    touring = false;
    var j = J(), m = null;
    try { m = j && j.model(); } catch (e) {}
    if (m && saved) { m.position.copy(saved.pos); m.quaternion.copy(saved.quat); }
    saved = null;
    say('tour stopped');
    paint();
  }

  function ease(u) { return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; }   // smooth both ends

  function tick(now) {
    requestAnimationFrame(tick);
    var dt = last ? Math.min((now - last) / 1000, 0.05) : 0.016;
    last = now;
    if (!touring) return;

    var j = J(); if (!j) return;
    var m = null; try { m = j.model(); } catch (e) {}
    var t = T(); if (!m || !t) return;

    var from = ORDER[leg], to = ORDER[(leg + 1) % ORDER.length];
    var a = bodyPos(from), b = bodyPos(to);
    if (!a || !b) return;

    if (holding) {
      holdT += dt;
      // hold just off the world, drifting outward a touch so it does not look frozen
      var n = a.clone().normalize();
      m.position.copy(a).addScaledVector(n, 0.02 + holdT * 0.001);
      say('at ' + from.toUpperCase() + ' · next ' + to.toUpperCase());
      if (holdT >= HOLD_S) { holding = false; holdT = 0; leg = (leg + 1) % ORDER.length; }
      return;
    }

    legT += dt;
    var u = Math.min(legT / CRUISE_S, 1);
    var e = ease(u);
    var pos = a.clone().lerp(b, e);
    // arc out of the ecliptic a little so the path is not a dead straight line
    pos.y += Math.sin(e * Math.PI) * a.distanceTo(b) * 0.06;

    // face the direction of travel: +Z is forward on this model
    var prev = m.position.clone();
    m.position.copy(pos);
    var vel = pos.clone().sub(prev);
    if (vel.lengthSq() > 1e-12) {
      var look = pos.clone().add(vel.normalize());
      var mtx = new t.Matrix4().lookAt(pos, look, new t.Vector3(0, 1, 0));
      m.quaternion.setFromRotationMatrix(mtx);
    }

    var auLeft = pos.distanceTo(b);
    say('→ ' + to.toUpperCase() + '  ' + auLeft.toFixed(2) + ' AU  ·  ' + Math.round(e * 100) + '%');

    if (u >= 1) { legT = 0; holding = true; holdT = 0; }
  }

  // ── UI ────────────────────────────────────────────────────────────────────
  function paint() {
    ['seat', 'chase', 'orbit'].forEach(function (k) {
      var b = document.getElementById('jbt-' + k);
      if (b) b.classList.toggle('on', mode === k);
    });
    var t = document.getElementById('jbt-tour');
    if (t) { t.classList.toggle('on', touring); t.textContent = touring ? '■ STOP TOUR' : '▶ AUTO TOUR'; }
  }

  function ui() {
    if (document.getElementById('jbt')) return;
    var st = document.createElement('style');
    st.textContent = [
      '#jbt{position:fixed;left:12px;bottom:12px;z-index:99998;font:600 11px ui-monospace,monospace;',
      '  background:#04080699;border:1px solid #1e3a26;border-radius:10px;padding:8px;backdrop-filter:blur(6px)}',
      '#jbt .r{display:flex;gap:6px;margin-bottom:6px}',
      '#jbt button{min-height:34px;padding:0 10px;border-radius:8px;border:1px solid #2b5c3a;',
      '  background:#0a1a10;color:#cfeeda;font:600 11px ui-monospace,monospace;cursor:pointer}',
      '#jbt button.on{border-color:#39ff6a;color:#39ff6a;background:#07200f}',
      '#jbt-tour{width:100%}',
      '#jbt-msg{color:#ffd18a;font-size:10px;max-width:230px;line-height:1.5}'
    ].join('');
    document.head.appendChild(st);

    var d = document.createElement('div');
    d.id = 'jbt';
    d.innerHTML =
      '<div class="r"><button id="jbt-seat">SEAT</button><button id="jbt-chase">CHASE</button>' +
      '<button id="jbt-orbit">ORBIT</button></div>' +
      '<div class="r"><button id="jbt-tour">▶ AUTO TOUR</button></div>' +
      '<div id="jbt-msg">jelbean · 3 views + tour</div>';
    document.body.appendChild(d);

    document.getElementById('jbt-seat').onclick = function () { setMode('seat'); };
    document.getElementById('jbt-chase').onclick = function () { setMode('chase'); };
    document.getElementById('jbt-orbit').onclick = function () { setMode('orbit'); };
    document.getElementById('jbt-tour').onclick = function () { touring ? stopTour() : startTour(); };
  }

  var tries = 0;
  (function boot() {
    if (!document.body || !root.__fieldJelbean || !root.__fieldPlanets) {
      if (tries++ < 90) return setTimeout(boot, 400);
      return;
    }
    ui();
    requestAnimationFrame(tick);
  })();

  root.JelbeanTour = {
    view: setMode, start: startTour, stop: stopTour,
    state: function () { return { mode: mode, touring: touring, leg: ORDER[leg], next: ORDER[(leg + 1) % ORDER.length] }; }
  };
})(typeof window !== 'undefined' ? window : this);
