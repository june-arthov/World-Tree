/* dreamfield1-xela.js — inhabit the XELA ship in dreamfield1.
 * Embodies: board · walk the deck · ship systems · forge overlay · find crew from within.
 * Mirrors /field/'s aboard mechanism, adapted for dreamfield1's r128 scene.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T = root.THREE, _scene, _cam, _ctl, _R;
  var __aboard = null;   // { save:{pos,quat,tgt}, anchor, walk }
  var _keys = {};
  var _xforgeFrame = null;

  /* ═══ KEYBOARD ═══ */
  addEventListener('keydown', function (e) {
    _keys[e.key.toLowerCase()] = true;
    if (e.key.toLowerCase() === 'e' && !e.repeat) {
      if (__aboard) disembark();
      else if (window.__arrivedAt === 'xela' && window.__xelaShip) boardXela();
    }
  });
  addEventListener('keyup', function (e) { _keys[e.key.toLowerCase()] = false; });

  /* ═══ BOARD / DISEMBARK ═══ */
  function showBoardChip() {
    if (document.getElementById('board-chip')) return;
    var c = document.createElement('div'); c.id = 'board-chip'; c.className = 'hudl-panel';
    c.style.cssText = 'position:fixed;left:50%;bottom:100px;transform:translateX(-50%);z-index:39;background:rgba(8,12,24,.92);border:1px solid rgba(111,216,255,.5);border-radius:10px;color:#9fe8ff;font:11px ui-monospace,monospace;padding:7px 14px;cursor:pointer;backdrop-filter:blur(6px)';
    c.textContent = '🛳 docked at XELA — E to board her';
    c.onclick = function () { boardXela(); };
    document.body.appendChild(c);
    setTimeout(function () { var el = document.getElementById('board-chip'); if (el && !__aboard) el.remove(); }, 12000);
  }

  function boardXela() {
    var ship = window.__xelaShip || window.__xelaShell;
    if (!ship || __aboard) return;
    var anchor = new _T.Vector3(0, 0, 0), found = null, seatSource = 'proximity-guess (no rig)';
    // 🪑 X4b: the AUTHORED rig carries the pilot when it exists (SEAT_P/EYES_P/FACE_P — commit 2b34fef9)
    var rig = (root.__pilotSeat && root.__pilotSeat.resolve && root.__pilotSeat.resolve(ship)) || null;
    if (rig) {
      anchor.copy(rig.anchor);
      seatSource = rig.source;
    } else {
      // the labeled fallback (the old proximity guess — kept for pages without the rig)
      ship.traverse(function (o) { if (!found && /interior|podium|floor|cockpit|bridge/i.test(o.name || '')) found = o; });
      if (found) { anchor = found.getWorldPosition(new _T.Vector3()); ship.worldToLocal(anchor); }
      anchor.y += 1.2;
    }
    void seatSource;
    root.__pilotSeatSource = seatSource;   // the readout states which authority flies you
    __aboard = { save: { pos: _cam.position.clone(), quat: _cam.quaternion.clone(), tgt: _ctl.target.clone() }, anchor: anchor, walk: new _T.Vector3() };
    window.__aboardXela = true;
    window.__onionCamOverride = true;
    toast('🛳 ABOARD XELA — seat: ' + seatSource + ' · WASD walk · E disembark');
    var chip = document.getElementById('board-chip'); if (chip) chip.remove();
    // activate ship systems
    if (root.__xela) {
      root.__xela.lights.mood('dream', 0x00aaff, 1.2);
      root.__xela.boosters.thrust(0.15);
    }
  }

  function disembark() {
    if (!__aboard) return;
    _cam.position.copy(__aboard.save.pos);
    _cam.quaternion.copy(__aboard.save.quat);
    _ctl.target.copy(__aboard.save.tgt);
    __aboard = null;
    window.__aboardXela = false;
    window.__onionCamOverride = false;
    toast('🛳 disembarked — she sails on');
    if (root.__xela) root.__xela.boosters.thrust(0);
  }

  function aboardTick(dt) {
    if (!__aboard) return;
    var ship = window.__xelaShip || window.__xelaShell;
    if (!ship) { disembark(); return; }
    var w = new _T.Vector3();
    if (_keys['w']) w.z -= 1; if (_keys['s']) w.z += 1;
    if (_keys['a']) w.x -= 1; if (_keys['d']) w.x += 1;
    if (w.lengthSq()) {
      w.normalize().multiplyScalar(2.2 * dt);
      var f = new _T.Vector3(); _cam.getWorldDirection(f);
      var yaw = Math.atan2(f.x, f.z), cos = Math.cos(-yaw), sin = Math.sin(-yaw);
      var ws = Math.max(1e-6, ship.getWorldScale(new _T.Vector3()).x);
      __aboard.walk.x = Math.max(-2.5 / ws, Math.min(2.5 / ws, __aboard.walk.x + (w.x * cos - w.z * sin) / ws));
      __aboard.walk.z = Math.max(-3.5 / ws, Math.min(3.5 / ws, __aboard.walk.z + (w.x * sin + w.z * cos) / ws));
    }
    var world = ship.localToWorld(__aboard.anchor.clone().add(__aboard.walk));
    _cam.position.copy(world);
    var f2 = new _T.Vector3(); _cam.getWorldDirection(f2);
    _ctl.target.copy(world.clone().add(f2.multiplyScalar(2)));
  }

  /* ═══ XELA CARD (click ship → options) ═══ */
  function xelaCard(ship) {
    var existing = document.getElementById('xela-card');
    if (existing) { existing.remove(); return; }
    var c = document.createElement('div'); c.id = 'xela-card'; c.className = 'hudl-panel';
    c.style.cssText = 'position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:45;background:rgba(8,12,24,.95);border:1px solid rgba(111,216,255,.5);border-radius:14px;padding:14px 16px;min-width:220px;max-width:300px;color:#bfe9f5;font:12px ui-monospace,monospace;box-shadow:0 20px 60px rgba(0,0,0,.7);backdrop-filter:blur(10px)';
    function mk(label, fn) {
      var d = document.createElement('div');
      d.style.cssText = 'padding:7px 10px;margin:4px 0;border-radius:7px;cursor:pointer;background:rgba(111,216,255,.08);border:1px solid rgba(111,216,255,.15);color:#9fe8ff;font-size:11px;letter-spacing:.04em;transition:all .15s';
      d.textContent = label;
      d.onmouseover = function () { d.style.background = 'rgba(111,216,255,.18)'; d.style.borderColor = 'rgba(111,216,255,.4)'; };
      d.onmouseout = function () { d.style.background = 'rgba(111,216,255,.08)'; d.style.borderColor = 'rgba(111,216,255,.15)'; };
      d.onclick = function () { fn(); c.remove(); };
      c.appendChild(d);
    }
    c.innerHTML = '<div style="display:flex;align-items:center;gap:8px;margin-bottom:8px"><span style="letter-spacing:.16em;color:#66e0ff;font-size:10px">🛳 XELA — the ship who wakes</span><span style="flex:1"></span><span id="xc-x" style="cursor:pointer;color:#7286a8">✕</span></div>';
    c.querySelector('#xc-x').onclick = function () { c.remove(); };
    mk('🌌 sail to her (glide)', function () {
      var p = ship.position || ship.getWorldPosition(new _T.Vector3());
      root.__glide = { x: p.x, y: p.y, z: p.z, name: 'XELA', id: 'xela' };
    });
    mk('🛳 board her (E)', function () { boardXela(); });
    mk('⚒ edit in forge', function () { toggleXelaForge(); });
    mk('📜 her poem (/poems/xela/)', function () { window.open('/poems/xela/', '_blank'); });
    mk('📋 copy invite', function () {
      var url = location.href.split('?')[0] + '?room=' + (root.__crewRoom || 'dreamfield1');
      if (navigator.clipboard) navigator.clipboard.writeText(url);
      toast('📋 invite copied');
    });
    document.body.appendChild(c);
  }

  /* ═══ FORGE OVERLAY ═══ */
  function toggleXelaForge() {
    if (_xforgeFrame) { _xforgeFrame.remove(); _xforgeFrame = null; return; }
    var w = document.createElement('div'); _xforgeFrame = w; w.className = 'hudl-panel';
    w.style.cssText = 'position:fixed;inset:5vh 4vw;z-index:45;background:rgba(5,7,14,.97);border:1px solid rgba(111,216,255,.5);border-radius:14px;overflow:hidden;box-shadow:0 30px 80px rgba(0,0,0,.7)';
    w.innerHTML = '<div style="display:flex;align-items:center;gap:8px;padding:6px 10px;background:rgba(10,16,32,.9);border-bottom:1px solid rgba(111,216,255,.25);font:10px ui-monospace,monospace;color:#66e0ff;letter-spacing:.14em">⚒ THE FORGE — XELA<span style="flex:1"></span><span id="xf-x" style="cursor:pointer;color:#7286a8;font-size:13px">✕</span></div><iframe src="/forge/?embed=1" style="width:100%;height:calc(100% - 30px);border:none"></iframe>';
    w.querySelector('#xf-x').onclick = function () { _xforgeFrame.remove(); _xforgeFrame = null; };
    document.body.appendChild(w);
  }

  /* ═══ CLICK INTERACTION (raycast to ship) ═══ */
  function bindClick() {
    var ray = new _T.Raycaster(), mv = new _T.Vector2(), pd = null;
    addEventListener('pointerdown', function (e) { pd = { x: e.clientX, y: e.clientY }; });
    addEventListener('pointerup', function (e) {
      if (!pd || Math.hypot(e.clientX - pd.x, e.clientY - pd.y) > 6) return;
      mv.x = (e.clientX / innerWidth) * 2 - 1; mv.y = -(e.clientY / innerHeight) * 2 + 1;
      ray.setFromCamera(mv, _cam);
      // check XELA ship parts
      var ship = window.__xelaShip;
      if (ship) {
        var hits = ray.intersectObjects(ship.children, true);
        for (var i = 0; i < hits.length; i++) {
          var obj = hits[i].object, name = obj.name || '';
          // xela-ship.js interaction lanes
          if (/ship_control_ball/i.test(name)) {
            if (root.__xela) { root.__xela.lights.mood('alert', 0xff2200, 2.0); toast('◈ ALERT MODE'); }
            return;
          }
          if (/under_boosters/i.test(name)) {
            if (root.__xela) { var on = root.__xela.boosters.thrust(0.7); toast('◈ THRUST ' + (on ? 'ON' : 'OFF')); }
            return;
          }
          if (/LARG_MAIN_SCREEN|podium_screen|booth_.*screen|RIGHT_gate_SCREEN/i.test(name)) {
            if (root.__xela) { root.__xela.screens.bind(name, 'webcam'); toast('◈ SCREEN → WEBCAM'); }
            return;
          }
          if (/seats|booths/i.test(name)) {
            toast('🛳 sit and observe'); return;
          }
          // generic ship click → card
          if (i === 0) { xelaCard(ship); return; }
        }
      }
    });
  }

  /* ═══ LOAD REAL XELA GLB (from /field/ field-xela.js pattern) ═══ */
  function loadXelaGLB() {
    var loader = new _T.GLTFLoader();
    if (root.MeshoptDecoder) loader.setMeshoptDecoder(root.MeshoptDecoder);
    var url = '/scenes/e806cf45/scene.glb';  // XELA SMOOTH — latest hull
    loader.load(url, function (gltf) {
      var ship = gltf.scene;
      // find the placeholder and replace it
      var old = window.__xelaShip;
      if (old) {
        var parent = old.parent;
        if (parent) {
          // fit to placeholder's position
          ship.position.copy(old.position);
          ship.quaternion.copy(old.quaternion);
          // scale to reasonable size (the placeholder was ~140 units, GLB is metres)
          var box = new _T.Box3().setFromObject(ship);
          var sz = box.getSize(new _T.Vector3());
          var target = Math.max(12, Math.min(40, _R * 0.4));  // ~25-40 units
          var k = target / (Math.max(sz.x, sz.y, sz.z) || 1);
          ship.scale.setScalar(k);
          var c = box.getCenter(new _T.Vector3()).multiplyScalar(k);
          ship.position.sub(c);  // center it
          parent.remove(old);
          parent.add(ship);
          window.__xelaShip = ship;
          // wire xela-ship.js station lanes
          if (root.XelaShip) {
            root.__xela = XelaShip.mount({ root: ship, THREE: _T });
            if (root.__xela) {
              root.__xela.lights.mood('dream', 0x00aaff, 0.8);
              root.__xela.collision.toggle(false);  // invisible collision mesh
            }
          }
          toast('🛳 XELA hull loaded — click to interact');
        }
      }
    }, undefined, function () {
      // fallback: keep placeholder
      toast('🛳 XELA hull fallback — sealed body');
    });
  }

  /* ═══ UTILS ═══ */
  function toast(m) { try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + m + '</b>'; } catch (e) {} }

  /* ═══ MOUNT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _ctl = opts.controls; _R = opts.earthRadius || 100;
    if (!_scene || !_cam || !_ctl || !_T) return null;
    bindClick();
    // replace placeholder with real GLB after a short delay (scene init)
    setTimeout(loadXelaGLB, 2000);
    // hook into existing board chip mechanism
    var origShowBoardChip = root.showBoardChip || root.__showBoardChip;
    if (!origShowBoardChip && window.__arrivedAt !== undefined) {
      // monitor for arrival at xela
      setInterval(function () {
        if (window.__arrivedAt === 'xela' && !__aboard && !document.getElementById('board-chip')) showBoardChip();
      }, 1000);
    }
    return {
      aboardTick: aboardTick,
      board: boardXela,
      disembark: disembark,
      isAboard: function () { return !!__aboard; },
      showCard: xelaCard,
      showBoardChip: showBoardChip
    };
  }

  root.Dreamfield1Xela = {
    mount: mount,
    board: boardXela,
    disembark: disembark,
    showCard: xelaCard,
    witnessBirth: function (name, address, pos) {
      var ship = window.__xelaShip || window.__xelaShell;
      if (!ship || !root.__fieldCam) { toast('XELA cannot witness — not ready'); return; }
      try {
        var p = { x: pos.x || 0, y: pos.y || 0, z: pos.z || 0 };
        if (root.__setGlideTarget) {
          // Glide to ~150 units away from the birth point, looking toward Earth (origin).
          var offset = { x: p.x * 0.95, y: p.y + 80, z: p.z * 0.95 };
          root.__setGlideTarget(offset, { x: 0, y: 0, z: 0 }, 10000);
        }
        // Move XELA ship near the birth point so it is physically present.
        if (ship.position) ship.position.set(p.x * 1.02, p.y + 40, p.z * 1.02);
        toast('🛳 XELA witnesses ' + (name || 'a voyager') + ' at ' + (address || 'the gate'));
      } catch (e) {}
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
