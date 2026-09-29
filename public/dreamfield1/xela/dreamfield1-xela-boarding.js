/* dreamfield1-xela-boarding.js — the transitional boarding experience.
 *
 * The full sequence from "I see XELA" to "I am inside XELA":
 *
 *  1. QUEST: Find XELA — she is a light far out. She also seeks you.
 *  2. APPROACH: fly close, gravity effect pulls you toward her.
 *  3. COLLISION: camera enters XELA's hull boundary → triggers transition.
 *  4. PORTAL: fade to tunnel — a star-warp portal sequence (~3s).
 *  5. WAITING ROOM: a sub ambient space — comfortable, data layers, keys,
 *     conversations, XELA's voice greeting you aboard.
 *  6. ENTER: the player's root node parents to XELA's interior.
 *     The camera's center of gravity is now the ship.
 *  7. ENVIRONMENT: the interior is a space you inhabit — the ship IS the world.
 *
 * The tunnel uses the existing /tunnel/ page pattern (star warp + iris).
 * The waiting room is a self-contained overlay with ambient UI.
 * The boarding parents the head-rig's playerRoot to XELA's interior root.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1XelaBoarding = { mount: function () { return null; } };
    return;
  }

  var _T, _scene, _cam, _xelaShip;
  var _state = 'searching'; // searching → approaching → collision → portal → waiting → aboard
  var _boardingOverlay = null;
  var _waitingRoom = null;
  var _gravityActive = false;   // R&D: gravity disabled — open sky free flight. Re-enable via __xelaBoarding.setGravity(true)
  var _gravityStrength = 0;
  var _gravityEnabled = false;  // master switch — off by default (free sky)
  var _collisionRange = 8; // units from XELA center to trigger collision
  var _gravityRange = 80;  // units — gravity starts pulling at this distance
  var _tickTimer = 0;
  var _playerPos = null;
  var _xelaPos = null;
  var _savedCamParent = null;

  var STATES = {
    searching:  '🔍 Quest: find the XELA ship',
    approaching:'🌌 XELA is near — gravity pulling you closer',
    collision:  '💥 Contact — entering the portal',
    portal:     '🌀 Hyperspace tunnel — crossing into the ship',
    waiting:    '🛳 Waiting room — XELA welcomes you',
    aboard:     '⚓ Aboard XELA — you are inside the ship'
  };

  function toast(msg) {
    try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(msg).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {}
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  // ═══════════════════════════════════════════════════════════════════════════
  //  STATE MACHINE
  // ═══════════════════════════════════════════════════════════════════════════

  function setState(newState) {
    if (_state === newState) return;
    _state = newState;
    toast(STATES[_state] || _state);

    switch (newState) {
      case 'collision': startPortal(); break;
      // 'aboard' setup is handled by enterShip() itself — no separate finishBoarding needed
    }
  }

  // ── Tick: gravity + collision detection ──
  function tick(dt) {
    if (!_cam || !_T) return;
    dt = dt || 0.016;
    _tickTimer++;

    if (!_playerPos) _playerPos = new _T.Vector3();
    if (!_xelaPos) _xelaPos = new _T.Vector3();

    _cam.getWorldPosition(_playerPos);
    
    // Also check playerRoot position (camera may have a large offset from playerRoot)
    var pr = null;
    if (root.__headRig && root.__headRig.getRig) {
      var rig = root.__headRig.getRig();
      if (rig && rig.playerRoot) {
        pr = rig.playerRoot;
        var prPos = new _T.Vector3(); pr.getWorldPosition(prPos);
        // Use playerRoot position if it's closer to XELA than camera (handles head-rig offset)
        var distPR = prPos.distanceTo(_xelaPos);
        var distCam = _playerPos.distanceTo(_xelaPos);
        if (distPR < distCam) {
          _playerPos.copy(prPos);
        }
      }
    }

    if (_xelaShip || root.__xelaShip || root.__xelaShell) {
      _xelaShip = _xelaShip || root.__xelaShip || root.__xelaShell;
      _xelaShip.getWorldPosition(_xelaPos);
    } else {
      // XELA not loaded yet — still searching
      if (_tickTimer % 120 === 0 && _state === 'searching') {
        // XELA also seeks you — hint
        if (root.__xelaVoice && root.__xelaVoice.speak) {
          root.__xelaVoice.speak('I am searching for you too, traveller. Look toward the Moon — I drift there.', 5000);
        }
      }
      return;
    }

    var dist = _playerPos.distanceTo(_xelaPos);

    // State transitions
    // Check if we should auto-approach XELA (proximity not yet triggered)
    if (_state === 'searching' && _xelaShip) {
      // Check if XELA is within a reasonable distance for the player to reach
      var distToXela = _playerPos.distanceTo(_xelaPos);
      // If the player is already close (within 200 units), transition to approaching
      if (distToXela < _gravityRange) {
        setState('approaching');
      }
    }

    if (_state === 'approaching') {
      // Gravity: disabled by default (open sky free flight). Re-enable with __xelaBoarding.setGravity(true)
      if (_gravityEnabled && dist > _collisionRange) {
        _gravityStrength = 1 - (dist / _gravityRange); // 0 at edge, 1 at contact
        var pull = new _T.Vector3().subVectors(_xelaPos, _playerPos).normalize().multiplyScalar(_gravityStrength * 0.5 * dt * 60);
        // Gentle pull — don't override player control, just assist
        _cam.position.add(pull.multiplyScalar(0.3));
      }

      // Collision: close enough to trigger portal
      if (dist < _collisionRange) {
        setState('collision');
      }

      // XELA speaks as you approach
      if (_tickTimer % 180 === 0 && root.__xelaVoice && root.__xelaVoice.speak) {
        var msgs = [
          'You are close now. I can feel your gravity. Come to me.',
          'The pull you feel is my hull reaching for you. Let it carry you.',
          'Almost there, crew. The door is opening.'
        ];
        root.__xelaVoice.speak(msgs[Math.floor(Math.random() * msgs.length)], 4000);
      }
    }

    // Gravity visual: only when gravity is enabled
    if (_gravityEnabled && _gravityActive && _state === 'approaching') {
      updateGravityVignette(_gravityStrength);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PORTAL — fade to tunnel sequence
  // ═══════════════════════════════════════════════════════════════════════════

  function startPortal() {
    setState('portal');
    _gravityActive = false;
    updateGravityVignette(0);

    // Build the portal overlay
    if (_boardingOverlay) _boardingOverlay.remove();
    _boardingOverlay = document.createElement('div');
    _boardingOverlay.id = 'xela-portal';
    _boardingOverlay.style.cssText =
      'position:fixed;inset:0;z-index:2147483647;pointer-events:none;' +
      'background:#000;opacity:0;transition:opacity .8s';
    document.body.appendChild(_boardingOverlay);

    // Fade to black
    requestAnimationFrame(function () { _boardingOverlay.style.opacity = '1'; });

    // After fade, show the tunnel
    setTimeout(function () {
      showTunnel();
    }, 900);
  }

  function showTunnel() {
    if (!_boardingOverlay) return;
    // Replace overlay with star tunnel
    _boardingOverlay.innerHTML = '';
    _boardingOverlay.style.background = '#05060e';
    _boardingOverlay.style.transition = 'none';

    // Canvas for star warp
    var canvas = document.createElement('canvas');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%';
    _boardingOverlay.appendChild(canvas);
    var ctx = canvas.getContext('2d');
    canvas.width = innerWidth; canvas.height = innerHeight;

    // Generate stars
    var stars = [];
    for (var i = 0; i < 200; i++) {
      stars.push({
        x: (Math.random() - 0.5) * innerWidth,
        y: (Math.random() - 0.5) * innerHeight,
        z: Math.random() * 1000 + 100,
        col: Math.random() > 0.5 ? '#58e6ff' : '#ff4fd8'
      });
    }

    // HUD text
    var hud = document.createElement('div');
    hud.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);text-align:center;color:#eaf3ff;font:14px system-ui;letter-spacing:.1em;z-index:2147483648';
    hud.innerHTML = '<div style="font-size:22px;margin-bottom:8px">🛳 ENTERING XELA</div><div id="portal-progress" style="color:#58e6ff;font-size:12px">crossing the threshold…</div>';
    _boardingOverlay.appendChild(hud);

    var startTime = Date.now();
    var duration = 2500;

    function animateTunnel() {
      var elapsed = Date.now() - startTime;
      var t = Math.min(1, elapsed / duration);
      var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      ctx.fillStyle = 'rgba(5,6,14,0.3)';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      var cx = canvas.width / 2, cy = canvas.height / 2;
      stars.forEach(function (s) {
        var z = s.z - ease * 800;
        if (z < 1) z = 1000;
        var sx = cx + (s.x / z) * 200;
        var sy = cy + (s.y / z) * 200;
        var size = Math.max(0.5, 3 * (1 - z / 1000));
        ctx.fillStyle = s.col;
        ctx.globalAlpha = 0.8 * (1 - z / 1000);
        ctx.beginPath();
        ctx.arc(sx, sy, size, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;

      // Progress
      var prog = document.getElementById('portal-progress');
      if (prog) prog.textContent = 'crossing the threshold… ' + Math.floor(t * 100) + '%';

      if (t < 1) {
        requestAnimationFrame(animateTunnel);
      } else {
        // Tunnel complete — show waiting room
        showWaitingRoom();
      }
    }
    animateTunnel();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  WAITING ROOM — sub ambient space before entering the ship
  // ═══════════════════════════════════════════════════════════════════════════

  function showWaitingRoom() {
    setState('waiting');
    if (_boardingOverlay) _boardingOverlay.remove();
    _boardingOverlay = null;

    if (_waitingRoom) _waitingRoom.remove();
    _waitingRoom = document.createElement('div');
    _waitingRoom.id = 'xela-waiting-room';
    _waitingRoom.style.cssText =
      'position:fixed;inset:0;z-index:2147483646;background:rgba(5,8,16,.98);' +
      'display:flex;flex-direction:column;align-items:center;justify-content:center;' +
      'font:13px system-ui;color:#bfe9f5;pointer-events:auto;overflow:hidden';

    // Ambient background gradient
    _waitingRoom.innerHTML =
      '<div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 40%,#0a1428,#05060e 70%);opacity:.9"></div>' +
      '<div style="position:absolute;inset:0;background:radial-gradient(circle at 30% 70%,rgba(0,100,200,.08),transparent 50%)"></div>' +
      '<div style="position:relative;z-index:1;text-align:center;max-width:500px;padding:20px">' +
      '<div style="font-size:40px;margin-bottom:10px">🛳</div>' +
      '<div style="color:#58e6ff;font-size:18px;font-weight:700;letter-spacing:.08em;margin-bottom:20px">XELA — WELCOME ABOARD</div>' +
      '<div id="wr-xela-msg" style="color:#bfe9f5;font-size:14px;line-height:1.7;margin-bottom:24px;font-style:italic;min-height:60px"></div>' +
      '<div style="display:grid;grid-template-columns:1fr 1fr;gap:10px;max-width:400px;margin:0 auto 20px">' +
        '<div style="background:rgba(10,20,30,.6);border:1px solid #24405c;border-radius:10px;padding:10px;text-align:left">' +
          '<div style="color:#58e6ff;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px">📍 Position</div>' +
          '<div id="wr-pos" style="color:#7fa8c8;font-size:11px;font-family:monospace">computing…</div>' +
        '</div>' +
        '<div style="background:rgba(10,20,30,.6);border:1px solid #24405c;border-radius:10px;padding:10px;text-align:left">' +
          '<div style="color:#58e6ff;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px">🧭 Bearing</div>' +
          '<div id="wr-bearing" style="color:#7fa8c8;font-size:11px;font-family:monospace">computing…</div>' +
        '</div>' +
        '<div style="background:rgba(10,20,30,.6);border:1px solid #24405c;border-radius:10px;padding:10px;text-align:left">' +
          '<div style="color:#9effa0;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px">👥 Crew</div>' +
          '<div id="wr-crew" style="color:#7fa8c8;font-size:11px">checking…</div>' +
        '</div>' +
        '<div style="background:rgba(10,20,30,.6);border:1px solid #24405c;border-radius:10px;padding:10px;text-align:left">' +
          '<div style="color:#ffd700;font-size:10px;font-weight:700;text-transform:uppercase;margin-bottom:4px">⚡ Scouts</div>' +
          '<div id="wr-scouts" style="color:#7fa8c8;font-size:11px">scanning…</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-bottom:16px">' +
        '<button onclick="window.__xelaBoarding.chat()" style="padding:8px 16px;border:1px solid #58e6ff33;border-radius:10px;background:rgba(88,230,255,.1);color:#58e6ff;font:700 11px system-ui;cursor:pointer">💬 speak to XELA</button>' +
        '<button onclick="window.__xelaBoarding.poem()" style="padding:8px 16px;border:1px solid #b388ff33;border-radius:10px;background:rgba(179,136,255,.1);color:#b388ff;font:700 11px system-ui;cursor:pointer">📜 hear her poem</button>' +
      '</div>' +
      '<button id="wr-enter" onclick="window.__xelaBoarding.enter()" style="padding:14px 36px;border:2px solid #58e6ff;border-radius:14px;background:linear-gradient(180deg,#0f3a4a,#0b2432);color:#bff0ff;font:800 15px system-ui;cursor:pointer;letter-spacing:.08em;text-transform:uppercase;box-shadow:0 4px 20px rgba(88,230,255,.3);transition:all .2s" onmouseover="this.style.transform=\'translateY(-2px)\'" onmouseout="this.style.transform=\'\'">enter the ship →</button>' +
      '<div style="color:#445566;font-size:10px;margin-top:16px">you are in the transition space. take your time.</div>' +
      '</div>';

    document.body.appendChild(_waitingRoom);

    // XELA's welcome message
    setTimeout(function () {
      var msgEl = document.getElementById('wr-xela-msg');
      if (msgEl) {
        msgEl.textContent = 'Welcome, traveller. You found me — and I found you. My hull is warm. My engine hums. When you are ready, step inside. The ship is yours.';
      }
    }, 500);

    // Populate data layers
    setTimeout(updateWaitingRoomData, 1000);

    // Ambient: XELA speaks every 15s
    var ambientTimer = setInterval(function () {
      if (!_waitingRoom) { clearInterval(ambientTimer); return; }
      if (root.__xelaVoice && root.__xelaVoice.speak) {
        var lines = [
          'The airlock is cycling. I am pressurizing for you.',
          'My interior is ready. The helm, the screens, the crew roster — all here.',
          'Take your time. The door is open. I am not going anywhere.',
          'I feel you in my threshold. You are almost home.'
        ];
        root.__xelaVoice.speak(lines[Math.floor(Math.random() * lines.length)], 4000);
      }
    }, 15000);
  }

  function updateWaitingRoomData() {
    // Position
    var posEl = document.getElementById('wr-pos');
    if (posEl && _xelaPos) {
      posEl.textContent = +_xelaPos.x.toFixed(1) + ', ' + +_y.toFixed(1) + ', ' + +_z.toFixed(1);
    }
    // Bearing
    var bearEl = document.getElementById('wr-bearing');
    if (bearEl && _xelaPos) {
      var bearing = (Math.atan2(_xelaPos.x, _xelaPos.z) * 180 / Math.PI).toFixed(1);
      bearEl.textContent = bearing + '° (' + dirOf(bearing) + ')';
    }
    // Crew
    var crewEl = document.getElementById('wr-crew');
    if (crewEl) {
      var roster = document.getElementById('df1-crew');
      var count = roster ? roster.querySelectorAll('[data-pid]').length : 0;
      crewEl.textContent = (count + 1) + ' soul' + (count !== 0 ? 's' : '') + ' aboard';
    }
    // Scouts
    var scoutEl = document.getElementById('wr-scouts');
    if (scoutEl && root.__vmScouts && root.__vmScouts.getScouts) {
      scoutEl.textContent = Object.keys(root.__vmScouts.getScouts()).length + ' scouts in fleet';
    }
  }

  function dirOf(deg) {
    var dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
    return dirs[Math.round(parseFloat(deg) / 45) % 8];
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  ENTER THE SHIP — parent player to XELA's interior
  // ═══════════════════════════════════════════════════════════════════════════

  function enterShip() {
    // Close waiting room
    if (_waitingRoom) { _waitingRoom.style.opacity = '0'; _waitingRoom.style.transition = 'opacity .5s'; setTimeout(function () { if (_waitingRoom) _waitingRoom.remove(); }, 500); }
    _waitingRoom = null;

    // Fade in from black
    if (_boardingOverlay) _boardingOverlay.remove();
    _boardingOverlay = document.createElement('div');
    _boardingOverlay.style.cssText = 'position:fixed;inset:0;z-index:2147483647;background:#000;opacity:1;transition:opacity 1s;pointer-events:none';
    document.body.appendChild(_boardingOverlay);
    requestAnimationFrame(function () { _boardingOverlay.style.opacity = '0'; });
    setTimeout(function () { if (_boardingOverlay) _boardingOverlay.remove(); _boardingOverlay = null; }, 1100);

    // Parent the camera to XELA's interior root
    if (root.__headRig && root.__headRig.getRig) {
      var rig = root.__headRig.getRig();
      if (rig && rig.playerRoot && _xelaShip) {
        // Find or create an anchor inside XELA
        var anchor = new _T.Object3D();
        anchor.position.set(0, 1.2, 0); // cockpit position
        _xelaShip.add(anchor);
        // Parent playerRoot to the anchor (center of gravity = the ship)
        _savedCamParent = rig.playerRoot.parent;
        anchor.attach(rig.playerRoot);
        rig.playerRoot.position.set(0, 0, 0);
        rig.playerRoot.quaternion.set(0, 0, 0, 1);
      }
    } else if (_cam && _cam.parent !== _xelaShip && _xelaShip) {
      // Fallback: parent camera directly to XELA
      _savedCamParent = _cam.parent;
      _xelaShip.attach(_cam);
      _cam.position.set(0, 1.2, 0);
    }

    setState('aboard');
    if (root.__df1Cinema) { try { root.__df1Cinema.play('xela'); } catch (e) {} }   // the pilot seat is yours
    root.__aboardXela = true;                 // the ship owns the camera: onion-layer + follow-cam yield
    root.__onionCamOverride = true;           // stop the render-loop follow-cam from writing into the hull
    toast('⚓ ABOARD XELA — your center of gravity is now the ship. Press E to disembark.');

    // XELA speaks
    setTimeout(function () {
      if (root.__xelaVoice && root.__xelaVoice.speak) {
        root.__xelaVoice.speak('You are inside me now. The helm is yours. The screens are live. The crew is here. Welcome home, crew.', 6000);
      }
    }, 1200);
  }

  function disembark() {
    // Restore camera parent
    if (root.__headRig && root.__headRig.getRig) {
      var rig = root.__headRig.getRig();
      if (rig && rig.playerRoot && _savedCamParent) {
        _savedCamParent.attach(rig.playerRoot);
      }
    } else if (_cam && _savedCamParent) {
      _savedCamParent.attach(_cam);
    }
    _savedCamParent = null;
    root.__aboardXela = false;                // release the camera back to the field
    root.__onionCamOverride = false;
    setState('searching');
    toast('🚪 disembarked — XELA sails on');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  GRAVITY VIGNETTE — visual effect as you approach
  // ═══════════════════════════════════════════════════════════════════════════

  var _vignetteEl = null;

  function updateGravityVignette(strength) {
    if (!_vignetteEl) {
      _vignetteEl = document.createElement('div');
      _vignetteEl.id = 'xela-gravity-vignette';
      _vignetteEl.style.cssText = 'position:fixed;inset:0;z-index:8000;pointer-events:none;transition:opacity .3s';
      document.body.appendChild(_vignetteEl);
    }
    if (strength <= 0) {
      _vignetteEl.style.opacity = '0';
      return;
    }
    var alpha = strength * 0.4;
    _vignetteEl.style.opacity = '1';
    _vignetteEl.style.background = 'radial-gradient(circle at 50% 50%,transparent ' + (60 - strength * 20) + '%,rgba(88,230,255,' + alpha + ') ' + (80 + strength * 10) + '%)';
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  MOUNT
  // ═══════════════════════════════════════════════════════════════════════════

  function mount(opts) {
    opts = opts || {};
    _T = opts.THREE;
    _scene = opts.scene;
    _cam = opts.camera;
    _xelaShip = opts.xelaShip || null;

    // Tick loop
    function tickLoop() {
      requestAnimationFrame(tickLoop);
      tick(0.016);
    }
    tickLoop();

    // Keyboard: E to disembark when aboard
    addEventListener('keydown', function (e) {
      if (e.key === 'e' || e.key === 'E') {
        if (_state === 'aboard') disembark();
      }
    });

    // Expose API
    root.__xelaBoarding = {
      enter: enterShip,
      chat: function () {
        if (root.__xelaVoice && root.__xelaVoice.openChat) root.__xelaVoice.openChat();
      },
      poem: function () {
        if (root.__xelaVoice && root.__xelaVoice.poem) root.__xelaVoice.poem('waking');
      },
      disembark: disembark,
      getState: function () { return _state; },
      setGravity: function (on) { _gravityEnabled = on; toast(on ? '🌌 gravity ON — you will be pulled toward XELA' : '🌌 gravity OFF — open sky free flight'); },
      isGravityOn: function () { return _gravityEnabled; }
    };

    return {
      enter: enterShip,
      disembark: disembark,
      getState: function () { return _state; }
    };
  }

  root.Dreamfield1XelaBoarding = { mount: mount };

})(typeof window !== 'undefined' ? window : globalThis);