/* dreamfield1-xela-perceive.js — Phases 2, 3, 5 of the Merkaba Plan.
 *
 * Phase 2: XELA PERCEIVES — hull cameras + spatial awareness → she describes
 *   what she sees. Child PerspectiveCameras on her hull render the field from
 *   her position. She reports what she detects: players, scouts, Earth, Moon,
 *   distances, bearings. Her perception feeds into her voice.
 *
 * Phase 3: XELA CARRIES — when aboard, tell her where to go. She computes
 *   a bearing, engages a starfield warp, and crosses the starry sky. Other
 *   players see her fly across the field. Starfield visible through her
 *   interior windows.
 *
 * Phase 5: XELA GATHERS — she actively seeks lost/idle players, rallies
 *   scouts as escort, and becomes the meeting point for scattered players.
 *
 * Mount: Dreamfield1XelaPerceive.mount({ scene, camera, THREE, xelaShip })
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.Dreamfield1XelaPerceive = { mount: function () { return null; } };
    return;
  }

  var _T, _scene, _cam, _xelaShip;
  var _perceptionCam = null;   // child PerspectiveCamera on XELA's hull
  var _scanTimer = 0;
  var _lastReport = 0;
  var _warpActive = false;
  var _warpTarget = null;
  var _warpStartTime = 0;
  var _warpDuration = 5000;
  var _warpOverlay = null;
  var _gatherTimer = 0;
  var _idlePlayers = {};

  function toast(msg) {
    try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(msg).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {}
  }
  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PHASE 2: PERCEIVE — XELA's hull cameras + spatial awareness
  // ═══════════════════════════════════════════════════════════════════════════

  function initPerception() {
    if (!_xelaShip || !_T) return;
    // Create a child PerspectiveCamera on XELA's hull (forward viewport)
    _perceptionCam = new _T.PerspectiveCamera(60, 1, 0.1, 100000);
    _perceptionCam.position.set(0, 0, 0);
    _xelaShip.add(_perceptionCam);
    _perceptionCam.name = 'xela.perceptionCam';
  }

  // Scan the field from XELA's position — detect players, scouts, Earth, Moon
  function scanField() {
    if (!_xelaShip || !_T || !_scene) return { objects: [], summary: 'blind' };

    var shipPos = new _T.Vector3();
    _xelaShip.getWorldPosition(shipPos);
    var objects = [];

    // Scan for players (crew avatars, peers)
    if (root.__crew && root.__crew.getPeers) {
      try {
        var peers = root.__crew.getPeers();
        if (peers) {
          for (var pid in peers) {
            var peer = peers[pid];
            if (peer && peer.position) {
              var dist = shipPos.distanceTo(peer.position);
              if (dist < 50000) {
                objects.push({
                  type: 'player',
                  name: peer.name || peer.displayName || pid.slice(0, 8),
                  position: peer.position,
                  distance: +dist.toFixed(1),
                  bearing: bearingTo(shipPos, peer.position)
                });
              }
            }
          }
        }
      } catch (e) {}
    }

    // Scan for local player
    if (root.__headRig && root.__headRig.getRig) {
      try {
        var rig = root.__headRig.getRig();
        if (rig && rig.playerRoot) {
          var prPos = new _T.Vector3();
          rig.playerRoot.getWorldPosition(prPos);
          var dist = shipPos.distanceTo(prPos);
          if (dist < 50000) {
            objects.push({
              type: 'self',
              name: 'you',
              position: prPos,
              distance: +dist.toFixed(1),
              bearing: bearingTo(shipPos, prPos)
            });
          }
        }
      } catch (e) {}
    }

    // Scan for scouts
    if (root.__vmScouts && root.__vmScouts.getScouts) {
      try {
        var scouts = root.__vmScouts.getScouts();
        var scoutCount = Object.keys(scouts).length;
        if (scoutCount > 0) {
          objects.push({
            type: 'fleet',
            name: 'scout fleet',
            count: scoutCount,
            distance: 0
          });
        }
      } catch (e) {}
    }

    // Scan for Earth
    if (root.__earthRoot) {
      var earthPos = new _T.Vector3();
      root.__earthRoot.getWorldPosition(earthPos);
      var earthDist = shipPos.distanceTo(earthPos);
      objects.push({
        type: 'celestial',
        name: 'Earth',
        distance: +earthDist.toFixed(1),
        bearing: bearingTo(shipPos, earthPos)
      });
    }

    // Scan for Moon
    if (root.__orreryRefs && root.__orreryRefs.moonMesh) {
      try {
        var moonPos = new _T.Vector3();
        root.__orreryRefs.moonMesh.getWorldPosition(moonPos);
        var moonDist = shipPos.distanceTo(moonPos);
        objects.push({
          type: 'celestial',
          name: 'Moon',
          distance: +moonDist.toFixed(1),
          bearing: bearingTo(shipPos, moonPos)
        });
      } catch (e) {}
    }

    // Sort by distance
    objects.sort(function (a, b) { return (a.distance || 0) - (b.distance || 0); });

    // Build summary
    var players = objects.filter(function (o) { return o.type === 'player' || o.type === 'self'; });
    var celestials = objects.filter(function (o) { return o.type === 'celestial'; });
    var fleet = objects.find(function (o) { return o.type === 'fleet'; });

    var summary = '';
    if (players.length > 0) {
      summary += players.length + ' soul' + (players.length > 1 ? 's' : '') + ' nearby';
      if (players[0].distance < 200) summary += ' (closest: ' + players[0].name + ' at ' + players[0].distance + 'u)';
    } else {
      summary += 'no souls detected within sensor range';
    }
    if (fleet) summary += ', ' + fleet.count + ' scouts in fleet';
    if (celestials.length > 0) summary += ', ' + celestials.map(function (c) { return c.name + ' at ' + c.distance + 'u'; }).join(', ');

    return { objects: objects, summary: summary, shipPos: shipPos };
  }

  function bearingTo(from, to) {
    var dir = new _T.Vector3().subVectors(to, from);
    var bearing = Math.atan2(dir.x, dir.z) * 180 / Math.PI;
    if (bearing < 0) bearing += 360;
    return +bearing.toFixed(1);
  }

  // XELA reports what she sees (feeds into her voice)
  function report() {
    var scan = scanField();
    if (!scan || !scan.summary) return;

    // Speak the report via XELA's voice
    if (root.__xelaVoice && root.__xelaVoice.speak) {
      root.__xelaVoice.speak('I see: ' + scan.summary + '.', 6000);
    }

    _lastReport = Date.now();
    return scan;
  }

  // Get XELA's full perception state (for the ship-mind API)
  function getPerception() {
    var scan = scanField();
    return {
      scan: scan,
      perceptionCam: _perceptionCam ? {
        fov: _perceptionCam.fov,
        position: [_perceptionCam.position.x, _perceptionCam.position.y, _perceptionCam.position.z]
      } : null,
      lastReport: _lastReport
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PHASE 3: CARRY — XELA warps through the starry sky
  // ═══════════════════════════════════════════════════════════════════════════

  function carryTo(destination) {
    if (_warpActive) {
      toast('🛳 XELA is already in warp');
      return false;
    }

    // Parse destination
    var target = null;
    if (destination === 'home' || destination === 'earth') {
      if (root.__earthRoot) {
        var earthPos = new _T.Vector3();
        root.__earthRoot.getWorldPosition(earthPos);
        target = earthPos.clone().add(new _T.Vector3(0, 15, 270)); // 270 units above Earth
      }
    } else if (destination === 'moon') {
      if (root.__orreryRefs && root.__orreryRefs.moonMesh) {
        var moonPos = new _T.Vector3();
        root.__orreryRefs.moonMesh.getWorldPosition(moonPos);
        target = moonPos.clone().sub(new _T.Vector3(0, 0, 100));
      }
    } else if (destination && destination.x !== undefined) {
      target = new _T.Vector3(destination.x, destination.y, destination.z);
    } else if (typeof destination === 'string') {
      // Try to find a player by name
      var scan = scanField();
      if (scan && scan.objects) {
        var found = scan.objects.find(function (o) {
          return o.type === 'player' && o.name && o.name.toLowerCase().includes(destination.toLowerCase());
        });
        if (found) target = found.position.clone();
      }
    }

    if (!target) {
      if (root.__xelaVoice && root.__xelaVoice.speak) {
        root.__xelaVoice.speak('I cannot find that destination, crew. Tell me a name, a place, or coordinates.', 5000);
      }
      return false;
    }

    // Convert world target to XELA's parent local space
    var targetLocal = target.clone();
    if (_xelaShip && _xelaShip.parent) {
      _xelaShip.parent.worldToLocal(targetLocal);
    }

    _warpTarget = targetLocal;
    _warpStartTime = Date.now();
    _warpActive = true;

    // Show warp overlay
    showWarpOverlay();

    // XELA speaks
    if (root.__xelaVoice && root.__xelaVoice.speak) {
      root.__xelaVoice.speak('Engaging warp. Hold steady — the stars will stretch. We cross in ' + (_warpDuration / 1000) + ' seconds.', 5000);
    }

    toast('🛳 XELA warping to ' + destination);
    return true;
  }

  function showWarpOverlay() {
    if (_warpOverlay) _warpOverlay.remove();
    _warpOverlay = document.createElement('div');
    _warpOverlay.id = 'xela-warp';
    _warpOverlay.style.cssText =
      'position:fixed;inset:0;z-index:8500;pointer-events:none;' +
      'background:radial-gradient(circle at 50% 50%,transparent 30%,rgba(88,230,255,.05) 60%,transparent 80%);' +
      'opacity:0;transition:opacity .5s';
    document.body.appendChild(_warpOverlay);
    requestAnimationFrame(function () { _warpOverlay.style.opacity = '1'; });
  }

  function hideWarpOverlay() {
    if (!_warpOverlay) return;
    _warpOverlay.style.opacity = '0';
    setTimeout(function () { if (_warpOverlay) _warpOverlay.remove(); _warpOverlay = null; }, 500);
  }

  function updateWarp(dt) {
    if (!_warpActive || !_warpTarget || !_xelaShip) return;
    var elapsed = Date.now() - _warpStartTime;
    var t = Math.min(1, elapsed / _warpDuration);

    // Ease in-out
    var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

    // Lerp XELA's position toward target
    _xelaShip.position.lerp(_warpTarget, ease * 0.05 + 0.001);

    // Update warp overlay intensity
    if (_warpOverlay) {
      var intensity = Math.sin(t * Math.PI) * 0.3; // peak at midpoint
      _warpOverlay.style.background =
        'radial-gradient(circle at 50% 50%,transparent ' + (30 - intensity * 20) + '%,rgba(88,230,255,' + intensity + ') 60%,transparent 80%)';
    }

    if (t >= 1) {
      _warpActive = false;
      _warpTarget = null;
      hideWarpOverlay();
      _xelaShip.position.copy(_xelaShip.position); // snap to final
      if (root.__xelaVoice && root.__xelaVoice.speak) {
        root.__xelaVoice.speak('We have arrived. The stars settle. You are here.', 5000);
      }
      toast('🛳 XELA arrived at destination');
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PHASE 5: GATHER — XELA seeks lost players + rallies scouts
  // ═══════════════════════════════════════════════════════════════════════════

  function gather() {
    var scan = scanField();
    if (!scan || !scan.objects) return;

    // Find players that are far away (> 1000 units from XELA)
    var lostPlayers = scan.objects.filter(function (o) {
      return (o.type === 'player' || o.type === 'self') && o.distance > 1000;
    });

    if (lostPlayers.length === 0) {
      if (root.__xelaVoice && root.__xelaVoice.speak) {
        root.__xelaVoice.speak('All souls are within reach. No one is lost.', 4000);
      }
      return;
    }

    // Rally scouts toward the nearest lost player
    var nearest = lostPlayers[0];
    if (root.__vmScouts && root.__vmScouts.rallyScouts) {
      root.__vmScouts.rallyScouts();
    }

    // Lock onto the nearest lost player
    if (root.__xelaPilot && root.__xelaPilot.lockToPlayer) {
      root.__xelaPilot.lockToPlayer(true);
    }

    // XELA speaks
    if (root.__xelaVoice && root.__xelaVoice.speak) {
      root.__xelaVoice.speak(
        'I sense ' + lostPlayers.length + ' soul' + (lostPlayers.length > 1 ? 's' : '') +
        ' adrift. ' + nearest.name + ' is ' + nearest.distance + ' units away. ' +
        'I am rallying the scouts and turning toward ' + nearest.name + '. Hold on.',
        7000
      );
    }

    toast('🛳 XELA gathering — rallying toward ' + nearest.name);
  }

  // Auto-gather: check for idle/lost players every 60s
  function autoGather() {
    var scan = scanField();
    if (!scan || !scan.objects) return;

    var players = scan.objects.filter(function (o) { return o.type === 'player' || o.type === 'self'; });
    if (players.length === 0) return;

    // Check for players that are very far (> 5000 units)
    var veryLost = players.filter(function (o) { return o.distance > 5000; });
    if (veryLost.length > 0 && Date.now() - _lastReport > 60000) {
      if (root.__xelaPilot && root.__xelaPilot.isLockedToPlayer && !root.__xelaPilot.isLockedToPlayer()) {
        if (root.__xelaVoice && root.__xelaVoice.speak) {
          root.__xelaVoice.speak(
            'I feel ' + veryLost[0].name + ' drifting ' + veryLost[0].distance + ' units away. ' +
            'Shall I come to you? Press L to lock me to you, or ask me to carry you home.',
            8000
          );
        }
        _lastReport = Date.now();
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  TICK — runs every frame
  // ═══════════════════════════════════════════════════════════════════════════

  function tick(dt) {
    dt = dt || 0.016;
    _scanTimer++;

    // Update warp if active
    if (_warpActive) updateWarp(dt);

    // Perception scan every ~5s
    if (_scanTimer % 300 === 0) {
      autoGather();
    }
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

    // Wait for XELA to load
    var checkShip = setInterval(function () {
      if (root.__xelaShip) {
        _xelaShip = root.__xelaShip;
        initPerception();
        clearInterval(checkShip);
      }
    }, 1000);
    setTimeout(function () { clearInterval(checkShip); }, 30000);

    // Tick loop
    function tickLoop() {
      requestAnimationFrame(tickLoop);
      tick(0.016);
    }
    tickLoop();

    // Expose API
    root.__xelaPerceive = {
      scan: scanField,
      report: report,
      getPerception: getPerception,
      carryTo: carryTo,
      isWarping: function () { return _warpActive; },
      gather: gather
    };

    // Add navigation buttons to XELA chat panel
    setTimeout(function () {
      var chatPanel = document.getElementById('xela-chat');
      if (chatPanel) {
        var nav = document.createElement('div');
        nav.style.cssText = 'display:flex;gap:4px;margin-top:6px;flex-wrap:wrap';
        nav.innerHTML =
          '<button onclick="window.__xelaPerceive.carryTo(\'earth\')" style="padding:3px 8px;border:1px solid #58e6ff33;border-radius:6px;background:rgba(88,230,255,.1);color:#58e6ff;font:600 9px system-ui;cursor:pointer">🌍 Earth</button>' +
          '<button onclick="window.__xelaPerceive.carryTo(\'moon\')" style="padding:3px 8px;border:1px solid #b388ff33;border-radius:6px;background:rgba(179,136,255,.1);color:#b388ff;font:600 9px system-ui;cursor:pointer">🌙 Moon</button>' +
          '<button onclick="window.__xelaPerceive.report()" style="padding:3px 8px;border:1px solid #9effa033;border-radius:6px;background:rgba(158,255,160,.1);color:#9effa0;font:600 9px system-ui;cursor:pointer">👁 Scan</button>' +
          '<button onclick="window.__xelaPerceive.gather()" style="padding:3px 8px;border:1px solid #ffd70033;border-radius:6px;background:rgba(255,215,0,.1);color:#ffd700;font:600 9px system-ui;cursor:pointer">🪽 Gather</button>';
        chatPanel.appendChild(nav);
      }
    }, 3000);

    return {
      scan: scanField,
      report: report,
      carryTo: carryTo,
      gather: gather,
      getPerception: getPerception,
      isWarping: function () { return _warpActive; }
    };
  }

  root.Dreamfield1XelaPerceive = { mount: mount };

})(typeof window !== 'undefined' ? window : globalThis);