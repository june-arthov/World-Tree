/* dreamfield1-xela-pilot.js — XELA ship stabilization + field awareness + pilot AI.
 * v3: PID tuning sliders, target selection, orbital hold, formation flight.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _scene, _cam, _xelaShip;
  var _pilotState = 'idle';
  var _targetPos = null;
  var _targetObject = null;
  var _velocity = new THREE.Vector3(0, 0, 0);
  var _angularVelocity = new THREE.Vector3(0, 0, 0);
  var _fieldRadius = 150;
  var _damping = 0.98; // higher = more stable, less oscillation
  var _stabilizationActive = true;
  var _autoPilot = false;
  var _lockToPlayer = false; // when true, XELA holds position relative to player
  var _lockOffset = null; // offset from player when locked
  var _obstacles = [];
  var _pilotInterval = null;
  var _lastTime = Date.now();

  // Orbital hold
  var _orbitBody = null;
  var _orbitRadius = null;
  var _orbitSpeed = 0.05;
  var _orbitAngle = 0;

  // Formation flight
  var _formationLeader = null;
  var _formationOffset = new THREE.Vector3(20, 0, -20);

  function toast(m) {
    try {
      var s = document.getElementById('stats');
      if (s) s.innerHTML = '<b>' + String(m).replace(/[<>\u0026]/g, function(c) {
        return {'<':'&lt;','>':'&gt;','\u0026':'\u0026amp;'}[c] || c;
      }) + '</b>';
    } catch(e) {}
  }

  /* ═══ PID CONTROLLER ═══ */
  function PIDController(kp, ki, kd) {
    this.kp = kp || 1.0; this.ki = ki || 0.1; this.kd = kd || 0.5;
    this.integral = 0; this.lastError = 0;
  }
  PIDController.prototype.update = function(error, dt) {
    this.integral += error * dt;
    var derivative = (error - this.lastError) / dt;
    this.lastError = error;
    return this.kp * error + this.ki * this.integral + this.kd * derivative;
  };
  PIDController.prototype.reset = function() { this.integral = 0; this.lastError = 0; };

  // Tuned for STABILITY: low Kp (no overshoot), zero Ki (no windup/oscillation), low Kd (no amplification)
  var _posPID = new PIDController(0.3, 0.0, 0.1);
  var _rotPID = new PIDController(0.2, 0.0, 0.05);

  /* ═══ FIELD AWARENESS ═══ */
  function scanField() {
    if (!_scene || !_xelaShip) return [];
    var shipPos = _xelaShip.position.clone();
    var obstacles = [];
    _scene.traverse(function(obj) {
      if (!obj || obj === _xelaShip) return;
      // Skip friends: player avatar, scouts, peers, crew — they are NOT obstacles
      if (obj.userData && (obj.userData.isScout || obj.userData.isShip || obj.userData.vmId)) return;
      if (obj.parent && obj.parent.userData && (obj.parent.userData.isScout || obj.parent.userData.isShip)) return;
      // Only large objects are obstacles (Earth, Moon), not small ships
      if (obj.isMesh || obj.isGroup) {
        var worldPos = obj.getWorldPosition(new THREE.Vector3());
        var dist = worldPos.distanceTo(shipPos);
        if (dist < _fieldRadius && dist > 1) {
          var type = 'object';
          if (obj.name && /sun|moon|earth|planet|star/i.test(obj.name)) type = 'celestial';
          if (obj.userData && obj.userData.isPlayer) type = 'user';
          if (obj.userData && obj.userData.isShip) type = 'ship';
          obstacles.push({
            object: obj,
            distance: dist,
            type: type,
            position: worldPos,
            radius: obj.geometry ? (obj.geometry.boundingSphere ? obj.geometry.boundingSphere.radius : 5) : 5
          });
        }
      }
    });
    obstacles.sort(function(a, b) { return a.distance - b.distance; });
    _obstacles = obstacles;
    return obstacles;
  }

  function getNearestObstacle() {
    return _obstacles.length > 0 ? _obstacles[0] : null;
  }

  function getCompoundExtent() {
    if (!_xelaShip) return 10;
    var maxExtent = 0;
    _xelaShip.traverse(function(child) {
      if (child.isMesh && child.geometry) {
        var r = child.geometry.boundingSphere ? child.geometry.boundingSphere.radius : 0;
        var pos = child.position.length();
        maxExtent = Math.max(maxExtent, r + pos);
      }
    });
    return maxExtent || 10;
  }

  /* ═══ STABILIZATION ═══ */
  function stabilize(dt) {
    if (!_xelaShip) return;
    if (_pilotState === 'docked') return;

    var pos = _xelaShip.position.clone();
    var quat = _xelaShip.quaternion.clone();

    // LOCK TO PLAYER mode: XELA holds a stable offset from the player — no PID, no oscillation
    if (_lockToPlayer && _cam && _T) {
      if (!_lockOffset) {
        // Compute initial offset: 30 units in front of player, 10 above
        var camPos = new _T.Vector3(); _cam.getWorldPosition(camPos);
        var camFwd = new _T.Vector3(0, 0, -1).applyQuaternion(_cam.quaternion);
        _lockOffset = camFwd.multiplyScalar(30); _lockOffset.y += 10;
      }
      // Target = player world position + offset (WORLD SPACE)
      var camPos2 = new _T.Vector3(); _cam.getWorldPosition(camPos2);
      var targetWorld = camPos2.clone().add(_lockOffset);
      // Convert world target to XELA's parent local space
      var targetLocal = targetWorld.clone();
      if (_xelaShip.parent) {
        _xelaShip.parent.worldToLocal(targetLocal);
      }
      // Smooth lerp — fast enough to catch the player, stable enough not to overshoot
      _xelaShip.position.lerp(targetLocal, Math.min(1, dt * 4.0));
      // Face the player (use world positions for direction)
      var lookAt = new _T.Vector3(); _cam.getWorldPosition(lookAt);
      var shipWorld = new _T.Vector3(); _xelaShip.getWorldPosition(shipWorld);
      var dir = new _T.Vector3().subVectors(lookAt, shipWorld);
      if (dir.lengthSq() > 0.001) {
        dir.normalize();
        var targetQuat = new _T.Quaternion().setFromUnitVectors(new _T.Vector3(0, 0, -1), dir);
        // Convert world quaternion to local
        if (_xelaShip.parent) {
          var parentQuat = new _T.Quaternion();
          _xelaShip.parent.getWorldQuaternion(parentQuat);
          parentQuat.invert();
          targetQuat.premultiply(parentQuat);
        }
        _xelaShip.quaternion.slerp(targetQuat, Math.min(1, dt * 3.0));
      }
      // Zero velocity — no drift
      _velocity.set(0, 0, 0);
      _angularVelocity.set(0, 0, 0);
      _xelaShip.updateMatrixWorld();
      return;
    }

    if (_pilotState === 'hover' || _pilotState === 'idle') {
      if (!_targetPos) _targetPos = pos.clone();
      var targetPos = _targetPos;

      // Level out rotation
      var up = new THREE.Vector3(0, 1, 0);
      var currentUp = new THREE.Vector3(0, 1, 0).applyQuaternion(quat);
      var axis = new THREE.Vector3().crossVectors(currentUp, up).normalize();
      var angle = Math.acos(Math.min(1, Math.max(-1, currentUp.dot(up))));
      if (axis.lengthSq() > 0.001) {
        var correction = new THREE.Quaternion().setFromAxisAngle(axis, angle * dt * 2.0);
        _xelaShip.quaternion.premultiply(correction);
      }

      // PID position hold
      if (_pilotState === 'hover') {
        var error = new THREE.Vector3().subVectors(targetPos, pos);
        var correction2 = new THREE.Vector3(
          _posPID.update(error.x, dt),
          _posPID.update(error.y, dt),
          _posPID.update(error.z, dt)
        );
        _velocity.add(correction2.multiplyScalar(dt));
      }
    } else if (_pilotState === 'approach' && _targetPos) {
      var toTarget = new THREE.Vector3().subVectors(_targetPos, pos).normalize();
      var targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), toTarget);
      _xelaShip.quaternion.slerp(targetQuat, dt * 1.5);
    }

    // Inertial dampening
    _velocity.multiplyScalar(_damping);
    _angularVelocity.multiplyScalar(_damping);

    // Obstacle avoidance
    var nearest = getNearestObstacle();
    if (nearest && nearest.distance < nearest.radius + getCompoundExtent() + 20) {
      var away = new THREE.Vector3().subVectors(pos, nearest.position).normalize();
      _velocity.add(away.multiplyScalar(5.0 * dt));
      toast('⚠ proximity alert: ' + nearest.type + ' at ' + nearest.distance.toFixed(1) + 'u');
    }

    _xelaShip.position.add(_velocity.clone().multiplyScalar(dt));

    var av = _angularVelocity.clone().multiplyScalar(dt);
    if (av.lengthSq() > 0.0001) {
      var avAxis = av.clone().normalize();
      var avAngle = av.length();
      var avQuat = new THREE.Quaternion().setFromAxisAngle(avAxis, avAngle);
      _xelaShip.quaternion.premultiply(avQuat);
    }

    _xelaShip.updateMatrixWorld();
  }

  /* ═══ PILOT STATES ═══ */
  function setPilotState(state) {
    _pilotState = state;
    _posPID.reset();
    _rotPID.reset();
    switch(state) {
      case 'idle': toast('◈ XELA: standing by'); break;
      case 'hover':
        _targetPos = _xelaShip ? _xelaShip.position.clone() : new THREE.Vector3();
        toast('◈ XELA: holding position'); break;
      case 'cruise': toast('◈ XELA: cruise mode'); break;
      case 'approach': toast('◈ XELA: approaching target'); break;
      case 'orbit': toast('◈ XELA: orbital hold'); break;
      case 'formation': toast('◈ XELA: formation flight'); break;
      case 'docked':
        _velocity.set(0,0,0); _angularVelocity.set(0,0,0);
        toast('◈ XELA: docked'); break;
    }
  }

  function thrust(direction, magnitude) {
    if (_pilotState === 'docked' || !_xelaShip) return;
    var accel = direction.clone().normalize().multiplyScalar(magnitude || 1.0);
    _velocity.add(accel);
  }

  function rotate(axis, angle) {
    if (_pilotState === 'docked' || !_xelaShip) return;
    _angularVelocity.add(axis.clone().normalize().multiplyScalar(angle));
  }

  /* ═══ TARGET SELECTION ═══ */
  function setTargetPosition(pos) {
    _targetPos = pos.clone();
    _targetObject = null;
    setPilotState('approach');
  }

  function setTargetObject(obj) {
    _targetObject = obj;
    if (obj) {
      _targetPos = obj.getWorldPosition(new THREE.Vector3());
      setPilotState('approach');
    }
  }

  /* ═══ ORBITAL HOLD ═══ */
  function enterOrbit(bodyObj, radius) {
    if (!bodyObj) return;
    _orbitBody = bodyObj;
    _orbitRadius = radius || (bodyObj.geometry && bodyObj.geometry.boundingSphere ? bodyObj.geometry.boundingSphere.radius * 2.5 : 100);
    _orbitAngle = 0;
    setPilotState('orbit');
  }

  function updateOrbit(dt) {
    if (!_orbitBody || _pilotState !== 'orbit') return;
    _orbitAngle += _orbitSpeed * dt;
    var center = _orbitBody.getWorldPosition(new THREE.Vector3());
    var x = center.x + Math.cos(_orbitAngle) * _orbitRadius;
    var z = center.z + Math.sin(_orbitAngle) * _orbitRadius;
    var y = center.y;
    var targetPos = new THREE.Vector3(x, y, z);

    // Move ship toward orbit position
    var dir = new THREE.Vector3().subVectors(targetPos, _xelaShip.position);
    var dist = dir.length();
    if (dist > 1) {
      thrust(dir.normalize(), Math.min(5.0, dist * 0.8) * dt);
    }
    // Face direction of travel
    var tangent = new THREE.Vector3(-Math.sin(_orbitAngle), 0, Math.cos(_orbitAngle));
    var targetQuat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, -1), tangent);
    _xelaShip.quaternion.slerp(targetQuat, dt * 2.0);
  }

  /* ═══ FORMATION FLIGHT ═══ */
  function enterFormation(leaderShip, offset) {
    _formationLeader = leaderShip;
    if (offset) _formationOffset = offset.clone();
    setPilotState('formation');
  }

  function updateFormation(dt) {
    if (!_formationLeader || _pilotState !== 'formation') return;
    // Compute target = leader position + offset (rotated by leader's orientation)
    var leaderPos = _formationLeader.getWorldPosition(new THREE.Vector3());
    var leaderQuat = _formationLeader.quaternion.clone();
    var offsetWorld = _formationOffset.clone().applyQuaternion(leaderQuat);
    var targetPos = leaderPos.clone().add(offsetWorld);

    // Move toward formation slot
    var dir = new THREE.Vector3().subVectors(targetPos, _xelaShip.position);
    var dist = dir.length();
    if (dist > 1) {
      thrust(dir.normalize(), Math.min(4.0, dist * 0.6) * dt);
    }
    // Match leader orientation
    _xelaShip.quaternion.slerp(leaderQuat, dt * 1.5);
  }

  /* ═══ MANUAL CONTROLS ═══ */
  var _manualThrust = { forward: 0, backward: 0, left: 0, right: 0, up: 0, down: 0 };
  var _manualRotation = { yaw: 0, pitch: 0, roll: 0 };
  function setManualInput(input) {
    _manualThrust = input.thrust || _manualThrust;
    _manualRotation = input.rotation || _manualRotation;
  }
  function applyManualInputs(dt) {
    if (_pilotState === 'docked') return;
    var thrustVec = new THREE.Vector3(
      _manualThrust.right - _manualThrust.left,
      _manualThrust.up - _manualThrust.down,
      _manualThrust.backward - _manualThrust.forward
    );
    if (thrustVec.lengthSq() > 0) {
      thrustVec.normalize().multiplyScalar(2.0 * dt);
      _velocity.add(thrustVec);
    }
    var rotVec = new THREE.Vector3(_manualRotation.pitch, _manualRotation.yaw, _manualRotation.roll);
    if (rotVec.lengthSq() > 0) {
      rotVec.multiplyScalar(dt * 0.5);
      _angularVelocity.add(rotVec);
    }
  }

  /* ═══ MAIN TICK ═══ */
  function tick() {
    var now = Date.now();
    var dt = Math.min(0.1, (now - _lastTime) / 1000);
    _lastTime = now;

    if (!_xelaShip) {
      _xelaShip = window.__xelaShip || window.__xelaShell;
      if (!_xelaShip) return;
    }

    // 🛳 CREW ABOARD — XELA holds perfectly still. Any rotation or motion here
    // would spin the player, whose camera is parented inside the hull. The
    // boarding module sets window.__aboardXela; while it's set, the pilot must
    // not turn or move the ship (orbit / approach / hover level-out / lock-to-
    // player would all fight the player's stillness).
    if (root.__aboardXela) {
      _velocity.set(0, 0, 0);
      _angularVelocity.set(0, 0, 0);
      return;
    }

    if (now % 500 < 20) scanField();

    applyManualInputs(dt);

    // Mode-specific updates
    updateOrbit(dt);
    updateFormation(dt);

    if (_pilotState === 'approach' && _targetPos) {
      var dist = _xelaShip.position.distanceTo(_targetPos);
      if (dist < 5) {
        setPilotState('hover');
      } else {
        var toTarget = new THREE.Vector3().subVectors(_targetPos, _xelaShip.position).normalize();
        thrust(toTarget, Math.min(3.0, dist * 0.5) * dt);
      }
    }

    if (_pilotState === 'cruise') {
      if (_velocity.length() < 2.0) {
        var forward = new THREE.Vector3(0, 0, -1).applyQuaternion(_xelaShip.quaternion);
        thrust(forward, 1.0 * dt);
      }
    }

    if (_stabilizationActive) stabilize(dt);
  }

  /* ═══ UI ═══ */
  function mountPilotUI() {
    var existing = document.getElementById('xela-pilot-ui');
    if (existing) existing.remove();

    var panel = document.createElement('div');
    panel.id = 'xela-pilot-ui';
    panel.style.cssText = 'position:fixed;right:12px;bottom:60px;z-index:45;background:rgba(6,10,18,.95);border:1px solid #234055;border-radius:12px;padding:10px;min-width:200px;backdrop-filter:blur(10px);font:10px system-ui;color:#bfe9f5;max-height:80vh;overflow:auto';

    var html = '<div style="font-size:9px;color:#00d4ff;margin-bottom:8px;text-transform:uppercase;letter-spacing:.5px;font-weight:700">◈ XELA PILOT</div>';

    // State
    html += '<div style="display:flex;align-items:center;gap:6px;margin-bottom:8px">';
    html += '<div id="pilot-state-dot" style="width:6px;height:6px;border-radius:50%;background:#7fffd4"></div>';
    html += '<span id="pilot-state-text" style="font-size:9px;color:#5a8a9a">' + _pilotState + '</span>';
    html += '</div>';

    // State buttons
    html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;margin-bottom:8px">';
    html += '<button data-state="hover" class="state-btn" style="padding:5px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:9px system-ui;cursor:pointer">◈ Hover</button>';
    html += '<button data-state="cruise" class="state-btn" style="padding:5px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:9px system-ui;cursor:pointer">➤ Cruise</button>';
    html += '<button data-state="idle" class="state-btn" style="padding:5px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:9px system-ui;cursor:pointer">✕ Drift</button>';
    html += '<button data-state="docked" class="state-btn" style="padding:5px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:9px system-ui;cursor:pointer">⚓ Dock</button>';
    html += '</div>';

    // PID tuning
    html += '<div style="font-size:8px;color:#5a8a9a;margin-bottom:4px">PID TUNING</div>';
    html += '<div style="margin-bottom:6px">';
    html += '<label style="font-size:8px;color:#5a8a9a">kp (position): <span id="kp-val">2.0</span></label>';
    html += '<input type="range" id="pid-kp" min="0" max="10" step="0.1" value="2.0" style="width:100%;accent-color:#00d4ff">';
    html += '</div>';
    html += '<div style="margin-bottom:6px">';
    html += '<label style="font-size:8px;color:#5a8a9a">ki (integral): <span id="ki-val">0.1</span></label>';
    html += '<input type="range" id="pid-ki" min="0" max="2" step="0.05" value="0.1" style="width:100%;accent-color:#00d4ff">';
    html += '</div>';
    html += '<div style="margin-bottom:6px">';
    html += '<label style="font-size:8px;color:#5a8a9a">kd (damping): <span id="kd-val">1.2</span></label>';
    html += '<input type="range" id="pid-kd" min="0" max="5" step="0.1" value="1.2" style="width:100%;accent-color:#00d4ff">';
    html += '</div>';
    html += '<div style="margin-bottom:8px">';
    html += '<label style="font-size:8px;color:#5a8a9a">inertial dampening: <span id="damp-val">0.92</span></label>';
    html += '<input type="range" id="damp-slider" min="0.5" max="0.99" step="0.01" value="0.92" style="width:100%;accent-color:#ffd700">';
    html += '</div>';

    // Field awareness with clickable targets
    html += '<div style="font-size:8px;color:#5a8a9a;margin-bottom:4px">FIELD AWARENESS (tap to approach)</div>';
    html += '<div id="field-obstacles" style="font-size:9px;color:#3a5a6a;max-height:90px;overflow:auto;margin-bottom:6px">scanning...</div>';

    // Orbital + formation
    html += '<div style="display:grid;grid-template-columns:1fr 1fr;gap:4px">';
    html += '<button id="btn-orbit" style="padding:5px;background:rgba(245,160,80,.08);border:1px solid #f5a05022;border-radius:6px;color:#f5a050;font:9px system-ui;cursor:pointer">🪐 Orbit</button>';
    html += '<button id="btn-formation" style="padding:5px;background:rgba(127,255,212,.08);border:1px solid #7fffd422;border-radius:6px;color:#7fffd4;font:9px system-ui;cursor:pointer">▲ Formation</button>';
    html += '</div>';

    panel.innerHTML = html;
    document.body.appendChild(panel);

    // Wire state buttons
    panel.querySelectorAll('.state-btn').forEach(function(btn) {
      btn.addEventListener('click', function() { setPilotState(this.dataset.state); });
    });

    // Wire PID sliders
    function wireSlider(id, valId, applyFn) {
      var slider = panel.querySelector(id);
      var val = panel.querySelector(valId);
      if (!slider || !val) return;
      slider.addEventListener('input', function() {
        var v = parseFloat(this.value);
        val.textContent = v.toFixed(2);
        applyFn(v);
      });
    }
    wireSlider('#pid-kp', '#kp-val', function(v) { _posPID.kp = v; });
    wireSlider('#pid-ki', '#ki-val', function(v) { _posPID.ki = v; });
    wireSlider('#pid-kd', '#kd-val', function(v) { _posPID.kd = v; });
    wireSlider('#damp-slider', '#damp-val', function(v) { _damping = v; });

    // Orbital + formation
    panel.querySelector('#btn-orbit').addEventListener('click', function() {
      var nearest = getNearestObstacle();
      if (nearest && nearest.type === 'celestial') {
        enterOrbit(nearest.object);
      } else {
        toast('no celestial body nearby to orbit');
      }
    });
    panel.querySelector('#btn-formation').addEventListener('click', function() {
      var leader = null;
      _obstacles.forEach(function(o) {
        if (o.type === 'ship' && !leader) leader = o.object;
      });
      if (leader) {
        enterFormation(leader);
      } else {
        toast('no friendly ship nearby for formation');
      }
    });

    // UI update loop
    setInterval(function() {
      var stateDot = panel.querySelector('#pilot-state-dot');
      var stateText = panel.querySelector('#pilot-state-text');
      var obstaclesDiv = panel.querySelector('#field-obstacles');

      if (stateDot) {
        var colors = { idle: '#3a5a6a', hover: '#7fffd4', cruise: '#00d4ff', approach: '#f5a050', orbit: '#f5a050', formation: '#7fffd4', docked: '#ffd700' };
        stateDot.style.background = colors[_pilotState] || '#3a5a6a';
      }
      if (stateText) stateText.textContent = _pilotState;

      if (obstaclesDiv) {
        if (!_obstacles.length) {
          obstaclesDiv.innerHTML = '<div style="padding:4px">no objects in field</div>';
        } else {
          var html = '';
          _obstacles.slice(0, 6).forEach(function(o, i) {
            var icon = o.type === 'celestial' ? '🪐' : o.type === 'user' ? '👤' : o.type === 'ship' ? '🛳' : '▫';
            html += '<div data-target-idx="' + i + '" style="display:flex;align-items:center;gap:5px;padding:3px;border-radius:4px;cursor:pointer" class="target-row">';
            html += '<span>' + icon + '</span>';
            html += '<span style="flex:1;color:#5a8a9a">' + o.type + '</span>';
            html += '<span style="color:#3a5a6a">' + o.distance.toFixed(0) + 'u</span>';
            html += '</div>';
          });
          obstaclesDiv.innerHTML = html;

          obstaclesDiv.querySelectorAll('.target-row').forEach(function(row) {
            row.addEventListener('mouseenter', function() { row.style.background = 'rgba(0,212,255,.1)'; });
            row.addEventListener('mouseleave', function() { row.style.background = 'none'; });
            row.addEventListener('click', function() {
              var idx = parseInt(this.dataset.targetIdx);
              if (_obstacles[idx]) {
                setTargetObject(_obstacles[idx].object);
              }
            });
          });
        }
      }
    }, 500);
  }

  /* ═══ INIT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE;
    _xelaShip = window.__xelaShip || window.__xelaShell;

    if (!_scene || !_cam || !_T) {
      setTimeout(function() { mount(opts); }, 500);
      return null;
    }

    if (!_pilotInterval) {
      _pilotInterval = setInterval(tick, 50);
    }

    mountPilotUI();

    return {
      setState: setPilotState,
      getState: function() { return _pilotState; },
      thrust: thrust,
      rotate: rotate,
      setTarget: setTargetPosition,
      setTargetObject: setTargetObject,
      enterOrbit: enterOrbit,
      enterFormation: enterFormation,
      setManualInput: setManualInput,
      scanField: scanField,
      getObstacles: function() { return _obstacles; },
      getVelocity: function() { return _velocity.clone(); },
      stabilization: function(on) { _stabilizationActive = on; },
      // ◆ Lock to player: XELA holds a stable position relative to the player (no oscillation)
      lockToPlayer: function(on) {
        _lockToPlayer = on;
        _lockOffset = null; // recompute offset on next tick
        if (on) { _velocity.set(0,0,0); _angularVelocity.set(0,0,0); toast('🛳 XELA locked to you — holding position'); }
        else toast('🛳 XELA released — free flight');
      },
      isLockedToPlayer: function() { return _lockToPlayer; }
    };
  }

  root.Dreamfield1XelaPilot = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
