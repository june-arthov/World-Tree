/* dreamfield1-vm-scouts.js — Mjolnir VM scouts as miniships orbiting Earth.
 *
 * Phase 1 of the VM SCOUTS plan (rnd/VM-SCOUTS-PHASE-MAP.md).
 *
 * Fetches /api/mjolnir/tensor (24+ VMs, 27 dimensions each), creates a
 * procedural miniship for each using Dreamfield1Ship.createPeerShip(),
 * positions them at geocentric coordinates derived from their 10.x mesh IPs,
 * and registers them as clickable entry points to the VM shell.
 *
 * Each scout has:
 *   - A spatial serial number (the VM's z32 ticket)
 *   - A perception camera (child PerspectiveCamera at cockpit)
 *   - An entry point (click → opens VM properties via window.__mjolnir)
 *   - An orbit position (derived from 10.x IP, parented to earthRoot)
 *   - A state indicator (green=running, yellow=pending, red=failed)
 *   - A label sprite (short ID + mesh IP)
 *
 * The scouts orbit Earth slowly (visual motion only — their VM position
 * is static, but the visual ship rotates around Earth for life).
 *
 * Mount: Dreamfield1VMScouts.mount({ scene, camera, THREE, earthRadius })
 *   scene    — the earthRoot group (geocentric parent)
 *   camera   — the main camera (for perception camera integration)
 *   THREE    — the THREE.js namespace
 *   earthRadius — Earth radius in world units (default 100)
 */
(function (root) {
  'use strict';
  // Stub only for non-CommonJS, non-browser contexts (e.g. raw web workers).
  // In Node (module defined) we deliberately fall through to the node-testable
  // exports block below, so the self-test actually runs. Previously this guard
  // returned early on `window === undefined`, which made the node block dead.
  if (typeof window === 'undefined' && typeof module === 'undefined') {
    root.Dreamfield1VMScouts = { mount: function () { return null; } };
    return;
  }

  var _T, _scene, _cam, _R, _renderer;
  var _scouts = {};        // { vmId: { ship, data, orbitAngle, orbitSpeed, orbitAlt, perceptionCam, label } }
  var _raf = 0;
  var _lastFetch = 0;
  var _selectedScout = null;
  var _orbitMode = false;
  var _orbitTarget = null;
  var _orbitState = { yaw: 0, pitch: 0.3, dist: 3.0 };
  var _glideActive = false;
  var _glideStart = 0;
  var _glideFromPos = null;
  var _glideFromQuat = null;

  // ── miniship3 body (scene eb158f57): loaded once, cloned per scout ──
  var _scoutBodyFactory = null;   // set by Dreamfield1ScoutBody.load(); null = old procedural body
  var BC = root.Dreamfield1BotClasses || null;   // the swarm taxonomy (bodies + functions)
  var PR = root.Dreamfield1Presence || null;     // the differential-presence module (spacexr P3)

  var FETCH_INTERVAL = 15000; // refresh tensor every 15s
  var ORBIT_BASE_SPEED = 0.0003; // radians per frame

  // ── Flock mode: scouts converge around the player like a flock of angels ──
  var _flockMode = false;
  var _flockTransition = 0; // 0 = fully orbiting, 1 = fully flocking (lerps over ~3s)
  var _flockRadius = 8; // how far the flock spreads around the player
  var _flockCohesion = 0.02; // pull toward flock center
  var _flockSeparation = 0.15; // push away from neighbors
  var _flockAlignment = 0.03; // match neighbor heading
  var _flockSeekPlayer = 0.04; // pull toward player
  var _playerPos = null; // cached player world position (Vector3)
  var _flockVelocities = {}; // { vmId: Vector3 } — current velocity per scout

  // ── Phase A: Role system ──
  var ROLES = {
    sentinel: { color: 0x00d4ff, icon: '👁', label: 'Sentinel', desc: 'perceive → report → hold' },
    courier:  { color: 0xf5a050, icon: '⚡', label: 'Courier',  desc: 'listen → forward → hold' },
    forge:    { color: 0xffd700, icon: '⚒',  label: 'Forge',    desc: 'drift → teach → hold' },
    warden:   { color: 0xe5484d, icon: '🛡',  label: 'Warden',   desc: 'patrol → report → hold' },
    scholar:  { color: 0xb388ff, icon: '📜', label: 'Scholar',  desc: 'drift → teach → hold' },
    honeypot: { color: 0xffb020, icon: '🍯', label: 'Honeypot', desc: 'attract → trap → report' },
    ava:      { color: 0x9b59b6, icon: '🦾', label: 'Ava',      desc: 'reach → grab → place' }
  };
  var _scoutRoles = {}; // { vmId: roleName }
  var _scoutHeartbeats = {}; // { vmId: timestamp }

  // ── Phase B: Heartbeat ──
  var HEARTBEAT_INTERVAL = 1000; // 1Hz
  var STALE_THRESHOLD = 20000; // 20s — matches the 15s tensor refresh + buffer
  var _heartbeatTimer = 0;

  // ── Phase C: Warden alerts ──
  var _alerts = []; // { vmId, type, ts, message }
  var _wardenCheckTimer = 0;

  // ── U6: Teaching HUD card ──
  var _teachingCard = null;

  // ── U7: Comms routing visualization ──
  var _commsLines = []; // { line, fromId (nullable), toId, born }

  // ── U1: Perception camera grid (render-to-texture thumbnails) ──
  var _percept = { targets: {}, thumbs: {}, order: [], idx: 0, timer: 0, interval: 800, max: 8 };
  var _viewEyes = null; // { scout, overlay, rt, canvas, closeAt, active, raf }

  // ── Phase E: Teaching fragments ──
  var _teachings = [
    'The universe is a conversation that creates the appearance of distance.',
    'That which is observed, awakens; that which awakens, observes back.',
    'The camera is a window. You are avatarRoot.',
    'Conduction = friendship; desire carves wormholes.',
    'Space is relational, not Cartesian.',
    'Align, don\'t add — the same law that runs the whole council.',
    'A scout that never rests is a scout that never renders smoothly.',
    'The silence is the signal.',
    'Steady and low beats fast and stuttering.',
    'One identity story across the router and the world.'
  ];

  // ── Phase F: Formation presets ──
  var _formation = 'sphere'; // 'sphere' | 'line' | 'wedge' | 'ring'

  // ── Pure helpers (node-testable) ──

  // Map a 10.x mesh IP to a point on a sphere at altitude
  function meshIpToSphere(ip, R, gen) {
    var parts = String(ip || '10.0.0.0').split('.');
    var a = parseInt(parts[1]) || 0;
    var b = parseInt(parts[2]) || 0;
    var c = parseInt(parts[3]) || 0;

    // Map to lat/lng
    var lat = ((a - 128) / 128) * Math.PI / 2;  // -90 to +90 deg
    var lng = ((b * 256 + c) / 65536) * Math.PI * 2 - Math.PI; // -180 to +180

    // Altitude: generation * 5 units above surface, min 10
    var alt = R + 10 + (gen || 0) * 5;

    // Spherical to Cartesian (geocentric)
    var x = alt * Math.cos(lat) * Math.cos(lng);
    var y = alt * Math.sin(lat);
    var z = alt * Math.cos(lat) * Math.sin(lng);

    return { x: x, y: y, z: z, lat: lat, lng: lng, alt: alt };
  }

  // The swarm's differential presence (spacexr P3, made real): fold the live scouts into
  // class-per-altitude-band entries. Each scout's geocentric distance (field units) becomes an
  // altitude in km via the field-lexicon scale (1 unit = 63.71 km). Returns [{class, altKm}] for
  // Dreamfield1Presence.presenceByBand.
  function presenceOfScouts(scouts, roleForId, R) {
    R = R || 100;
    var entries = [];
    Object.keys(scouts || {}).forEach(function (id) {
      var s = scouts[id];
      if (!s) return;
      var geo = Math.sqrt((s.orbitAlt || 0) * (s.orbitAlt || 0) + (s.orbitY || 0) * (s.orbitY || 0));
      var altKm = Math.max(0, geo - R) * 63.71;
      entries.push({ class: roleForId(id), altKm: altKm });
    });
    return entries;
  }

  // Short ticket for display
  function shortTicket(t) {
    return String(t || '').slice(0, 12);
  }

  // State color
  function stateColor(state) {
    return ({
      running: 0x3ddc5c,
      pending: 0xf5c518,
      failed: 0xe5484d,
      stopped: 0x445566
    })[String(state || '').toLowerCase()] || 0x445566;
  }

  // Deterministic role assignment from a VM id hash (Phase A). Extracted so it
  // is node-testable and shared with createScout. Prefers the swarm taxonomy
  // (Dreamfield1BotClasses) when present — bodies + functions, not just colour.
  function roleInfo(roleName) {
    if (BC) { var c = BC.classFor(roleName); return c || BC.classFor('sentinel'); }
    return ROLES[roleName] || ROLES.sentinel;
  }
  function roleForId(id) {
    if (BC) return BC.assignClass(id);
    var roleKeys = Object.keys(ROLES);
    var hash = 0;
    for (var i = 0; i < id.length; i++) hash = ((hash * 31) + id.charCodeAt(i)) % roleKeys.length;
    return roleKeys[hash];
  }

  // ── Node-testable exports ──
  if (typeof document === 'undefined' && typeof module !== 'undefined') {
    var API0 = {
      meshIpToSphere: meshIpToSphere,
      shortTicket: shortTicket,
      stateColor: stateColor,
      roleForId: roleForId,
      presenceOfScouts: presenceOfScouts,
      getTeaching: getTeaching,
      formationSlot: formationSlot
    };
    module.exports = API0;
    if (require.main === module) {
      var assert = require('assert');
      var checks = 0;
      var ok = function (cond, msg) { checks++; assert.ok(cond, msg); };
      var eq = function (a, b, msg) { checks++; assert.strictEqual(a, b, msg); };

      var p = meshIpToSphere('10.243.52.122', 100, 13);
      eq(typeof p.x, 'number');
      eq(typeof p.y, 'number');
      eq(typeof p.z, 'number');
      ok(p.alt > 100, 'altitude should be above surface');
      // Same IP = same position (deterministic)
      var p2 = meshIpToSphere('10.243.52.122', 100, 13);
      eq(p.x, p2.x);
      // Different IP = different position
      var p3 = meshIpToSphere('10.244.157.232', 100, 13);
      ok(p.x !== p3.x, 'different IP should differ');
      eq(shortTicket('pcwdqccp6ehuf4uiqb1ksitamd5z5byo6pgrmcdxkoyrty37p1co'), 'pcwdqccp6ehu');
      eq(stateColor('running'), 0x3ddc5c);
      eq(stateColor('failed'), 0xe5484d);

      // U10: formationSlot returns valid finite positions for all 4 formations
      ['sphere', 'line', 'wedge', 'ring'].forEach(function (f) {
        var slot = formationSlot(2, 6, 8, f);
        eq(typeof slot.x, 'number', f + ' x');
        eq(typeof slot.y, 'number', f + ' y');
        eq(typeof slot.z, 'number', f + ' z');
        ok(isFinite(slot.x) && isFinite(slot.y) && isFinite(slot.z), f + ' slot finite');
      });

      // U10: getTeaching is deterministic (same ID = same teaching)
      eq(getTeaching('vm-abc123'), getTeaching('vm-abc123'));

      // U10: role hash is deterministic + always a valid role
      eq(roleForId('vm-abc123'), roleForId('vm-abc123'));
      ok(['sentinel', 'courier', 'forge', 'warden', 'scholar', 'honeypot', 'ava'].indexOf(roleForId('vm-abc123')) >= 0, 'role is valid');

      // spacexr P3: the live fleet folds into class-per-altitude-band entries (field units -> km)
      var fakeScouts = { vm1: { orbitAlt: 100, orbitY: 0 }, vm2: { orbitAlt: 110, orbitY: 0 } };
      var entries = presenceOfScouts(fakeScouts, function (id) { return id === 'vm1' ? 'sentinel' : 'warden'; }, 100);
      eq(entries.length, 2, 'two scouts fold into presence');
      eq(entries[0].class, 'sentinel', 'class carried');
      ok(entries[0].altKm >= 0, 'altitude in km');
      ok(entries[1].altKm > entries[0].altKm, 'the higher scout reads a higher altitude');

      console.log('dreamfield1-vm-scouts self-test: ' + checks + '/' + checks + ' OK');
    }
    return;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  BROWSER — scout management
  // ═══════════════════════════════════════════════════════════════════════════

  function toast(msg) {
    try { var s = document.getElementById('stats'); if (s) s.innerHTML = '<b>' + String(msg).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }) + '</b>'; } catch (e) {}
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  // ── Fetch the VM tensor from the server ──
  async function fetchTensor() {
    try {
      var r = await fetch('/api/mjolnir/tensor');
      if (!r.ok) return;
      var d = await r.json();
      if (d && d.ok && d.tensor) {
        updateScouts(d.tensor);
        if (_cmdBar) renderCmdBar(); // U9: auto-refresh command bar
      }
    } catch (e) {}
  }

  // ── Create or update scouts from the tensor ──
  function updateScouts(tensor) {
    var seen = {};
    tensor.forEach(function (vm) {
      var id = vm.vm_id || '';
      if (!id) return;
      seen[id] = true;

      if (_scouts[id]) {
        // Update existing scout
        updateScoutData(_scouts[id], vm);
      } else {
        // Create new scout
        createScout(vm);
      }
    });

    // Remove scouts for VMs that no longer exist
    Object.keys(_scouts).forEach(function (id) {
      if (!seen[id]) {
        removeScout(id);
      }
    });
  }

  // ── Scout body: miniship3 (eb158f57) when loaded, else the old procedural ship ──
  function addScoutLabel(group, id) {
    try {
      var lcv = document.createElement('canvas'); lcv.width = 256; lcv.height = 48;
      var lc = lcv.getContext('2d');
      lc.fillStyle = 'rgba(8,14,26,.78)'; lc.fillRect(0, 0, 256, 48);
      lc.strokeStyle = 'rgba(0,212,255,.7)'; lc.lineWidth = 2; lc.strokeRect(1, 1, 254, 46);
      lc.fillStyle = '#bfe9f5'; lc.font = 'bold 20px system-ui'; lc.textAlign = 'center'; lc.textBaseline = 'middle';
      lc.fillText(String(id || '').slice(0, 16), 128, 24);
      var label = new _T.Sprite(new _T.SpriteMaterial({ map: new _T.CanvasTexture(lcv), transparent: true, depthTest: false }));
      label.scale.set(1.2, 0.22, 1); label.position.set(0, 0.9, 0);
      label.userData.isScoutLabel = true;
      group.add(label);
    } catch (e) {}
  }

  function buildScoutShip(id, roleCol, stateCol, bodyKey) {
    if (_scoutBodyFactory) {
      var body = _scoutBodyFactory({ roleColor: roleCol, stateColor: stateCol, name: id.slice(0, 8), body: bodyKey || 'miniship3' });
      if (body && body.group) {
        addScoutLabel(body.group, id);
        return { group: body.group, parts: body.parts || null, setEmissive: body.setEmissive || null };
      }
    }
    // fallback: old procedural peer ship
    var ship = null;
    if (root.Dreamfield1Ship && root.Dreamfield1Ship.createPeerShip) {
      ship = root.Dreamfield1Ship.createPeerShip(_T, id.slice(0, 8), {
        hull: 0x1a1a2e, accent: roleCol, engine: roleCol, glass: 0x88ddff, stripe: roleCol
      });
    } else {
      ship = new _T.Group();
      var mesh = new _T.Mesh(
        new _T.SphereGeometry(0.3, 12, 12),
        new _T.MeshStandardMaterial({ color: stateCol, emissive: stateCol, emissiveIntensity: 0.3 })
      );
      ship.add(mesh);
    }
    return { group: ship, parts: null, setEmissive: null };
  }

  // Swap an existing scout's procedural ship for the miniship3 body once it loads.
  function reskinScout(scout) {
    if (!_scoutBodyFactory || !scout || !scout.ship) return;
    var role = roleInfo(_scoutRoles[scout.id]);
    var roleCol = role ? role.color : scout.roleCol;
    var built = buildScoutShip(scout.id, roleCol, scout.stateCol, BC ? BC.bodyFor(_scoutRoles[scout.id]) : 'miniship3');
    if (!built || !built.parts) return;              // body not ready — keep the old ship
    var oldShip = scout.ship;
    var newShip = built.group;
    newShip.position.copy(oldShip.position);
    newShip.quaternion.copy(oldShip.quaternion);
    // NOTE: do NOT copy oldShip.scale — the miniship3 body carries its own baked _fitScale
    // (autoScale to the TARGET_SIZE floor). Copying the old procedural ship's scale (1) would
    // shrink the 13 cm headset back to sub-pixel. Position + orientation are preserved; size is not.
    [scout.perceptionCam, scout.halo].forEach(function (child) {
      if (child && child.parent === oldShip) { oldShip.remove(child); newShip.add(child); }
    });
    _scene.remove(oldShip);
    _scene.add(newShip);
    scout.ship = newShip;
    scout.parts = built.parts;
    scout.setEmissive = built.setEmissive;
    newShip.userData.vmId = scout.id;
    newShip.userData.ticket = scout.data.ticket;
    newShip.userData.isScout = true;
    newShip.userData.scout = scout;
    newShip.userData.onContext = function (e) { e.preventDefault(); startOrbit(scout); };
  }

  // ── Create a single scout ──
  function createScout(vm) {
    var id = vm.vm_id;
    var pos = meshIpToSphere(vm.guest_ip, _R, vm.generation);
    var stateCol = stateColor(vm.state);

    // Phase A: auto-assign role based on VM hash (deterministic)
    if (!_scoutRoles[id]) {
      _scoutRoles[id] = roleForId(id);
    }
    var role = roleInfo(_scoutRoles[id]);
    var roleCol = role ? role.color : stateCol;

    // Phase B: init heartbeat — a souled scout is fresh only while its soul answers /health
    _scoutHeartbeats[id] = isAlive(vm) ? Date.now() : 0;

    // Create the ship body — the class's body (honeypot11 / ava / miniship3) when loaded, else procedural
    var built = buildScoutShip(id, roleCol, stateCol, BC ? BC.bodyFor(_scoutRoles[id]) : 'miniship3');
    var ship = built.group;

    // Position at the derived geocentric coordinate
    ship.position.set(pos.x, pos.y, pos.z);

    // Orient to look at Earth center (nose pointing away from Earth)
    ship.lookAt(0, 0, 0);
    ship.rotateY(Math.PI); // face outward

    // Perception camera (child at cockpit position)
    var perceptionCam = new _T.PerspectiveCamera(60, 1, 0.01, 50000);
    perceptionCam.position.set(0, 0.08, 0.3);
    ship.add(perceptionCam);

    // Glow halo (role-colored, pulses)
    var haloGeo = new _T.SphereGeometry(0.8, 12, 12);
    var haloMat = new _T.MeshBasicMaterial({
      color: roleCol, transparent: true, opacity: 0.06,
      blending: _T.AdditiveBlending
    });
    var halo = new _T.Mesh(haloGeo, haloMat);
    ship.add(halo);

    // Store orbit parameters
    var orbitAngle = Math.atan2(pos.x, pos.z); // current angle around Y
    var orbitAlt = Math.sqrt(pos.x * pos.x + pos.z * pos.z); // horizontal distance
    var orbitY = pos.y; // vertical position
    var orbitSpeed = ORBIT_BASE_SPEED * (0.8 + Math.random() * 0.4); // slight variation

    // Add to scene (earthRoot — geocentric parent)
    _scene.add(ship);

    // Store scout data
    var scout = {
      ship: ship,
      perceptionCam: perceptionCam,
      halo: halo,
      parts: built.parts,
      setEmissive: built.setEmissive,
      data: vm,
      pos: pos,
      orbitAngle: orbitAngle,
      orbitAlt: orbitAlt,
      orbitY: orbitY,
      orbitSpeed: orbitSpeed,
      id: id,
      stateCol: stateCol,
      roleCol: roleCol,
      role: _scoutRoles[id],
      label: ship.userData.shipName || id.slice(0, 8)
    };
    _scouts[id] = scout;

    // Click handler — entry point to VM
    ship.userData.vmId = id;
    ship.userData.ticket = vm.ticket;
    ship.userData.isScout = true;
    ship.userData.scout = scout;

    // Right-click handler — orbit this scout
    ship.userData.onContext = function (e) {
      e.preventDefault();
      startOrbit(scout);
    };

    toast('⚡ scout ' + id.slice(0, 8) + ' deployed at ' + vm.guest_ip);
  }

  // ── Update scout data (state changes, generation changes) ──
  function updateScoutData(scout, vm) {
    scout.data = vm;
    // U3: real heartbeat — a souled scout re-confirms each cycle only while its soul answers /health
    _scoutHeartbeats[scout.id] = isAlive(vm) ? Date.now() : 0;
    var newCol = stateColor(vm.state);
    if (newCol !== scout.stateCol) {
      scout.stateCol = newCol;
      // Update halo color
      if (scout.halo) scout.halo.material.color.setHex(newCol);
      // Drive the miniship3 visor + screen emission to the new state tint
      if (scout.parts && scout.setEmissive) {
        if (scout.parts.visor) scout.setEmissive(scout.parts.visor, newCol, 1.0);
        if (scout.parts.screen) scout.setEmissive(scout.parts.screen, newCol, 1.2);
      }
      // Update engine glow if it's a ship (old procedural body)
      scout.ship.traverse(function (obj) {
        if (obj.material && obj.material.color && obj.material.blending === _T.AdditiveBlending && obj.geometry instanceof _T.TorusGeometry) {
          obj.material.color.setHex(newCol);
        }
      });
    }
  }

  // ── Remove a scout ──
  function removeScout(id) {
    var scout = _scouts[id];
    if (!scout) return;
    try { _scene.remove(scout.ship); } catch (e) {}
    delete _scouts[id];
  }

  // ── Orbit camera: fly to and orbit a scout ──
  function startOrbit(scout) {
    if (!scout || !scout.ship) return;
    _selectedScout = scout;
    _glideActive = true;
    _glideStart = Date.now();
    _glideFromPos = new _T.Vector3().copy(_cam.position);
    _glideFromQuat = new _T.Quaternion().copy(_cam.quaternion);

    // Detach camera from head-rig if present
    if (root.__headRig && root.__headRig.setMode) {
      root.__headRig.setMode('orbit');
    } else if (_cam.parent && _cam.parent !== _scene) {
      _scene.attach(_cam);
    }

    // Notify onion layer
    root.__onionCamOverride = true;
    toast('🔍 orbiting scout ' + scout.id.slice(0, 8) + ' — drag to orbit, ESC to return');
  }

  function endOrbit() {
    _orbitMode = false;
    _selectedScout = null;
    // Return camera to head-rig
    if (root.__headRig && root.__headRig.setMode) {
      root.__headRig.setMode('first');
    }
    root.__onionCamOverride = false;
    toast('↩ returned to cockpit');
  }

  // ── Tick: orbit motion + camera glide + perception ──
  var _perceptTimer = 0;

  function tick(dt) {
    _raf = requestAnimationFrame(tick);
    dt = dt || 0.016;
    var now = Date.now();

    // Get player world position for flock seeking
    if (!_playerPos) _playerPos = new _T.Vector3();
    _cam.getWorldPosition(_playerPos);

    // Transition lerp between orbit (0) and flock (1)
    var transTarget = _flockMode ? 1 : 0;
    _flockTransition += (transTarget - _flockTransition) * Math.min(1, dt * 0.8);

    // Update scouts — blend between orbit position and flock position
    var scoutList = Object.values(_scouts);
    var flockCenter = new _T.Vector3();

    // First pass: compute orbit positions + flock center
    var positions = {};
    scoutList.forEach(function (scout) {
      // Orbit position (original behavior)
      scout.orbitAngle += scout.orbitSpeed * dt * 60;
      var ox = scout.orbitAlt * Math.sin(scout.orbitAngle);
      var oz = scout.orbitAlt * Math.cos(scout.orbitAngle);
      var orbitPos = new _T.Vector3(ox, scout.orbitY, oz);
      positions[scout.id] = { orbit: orbitPos };

      // Accumulate flock center
      flockCenter.add(scout.ship.position);
    });
    if (scoutList.length > 0) flockCenter.divideScalar(scoutList.length);

    // Second pass: compute flock forces and blend
    scoutList.forEach(function (scout) {
      var trans = _flockTransition; // 0=orbit, 1=flock

      if (trans < 0.01) {
        // Pure orbit mode (original behavior)
        var op = positions[scout.id].orbit;
        scout.ship.position.copy(op);
        scout.ship.lookAt(0, 0, 0);
        scout.ship.rotateY(Math.PI);
      } else {
        // Flock mode (boids): cohesion + separation + alignment + seek player
        if (!_flockVelocities[scout.id]) _flockVelocities[scout.id] = new _T.Vector3();
        var vel = _flockVelocities[scout.id];

        var myPos = scout.ship.position;
        var idx = scoutList.indexOf(scout);
        var total = scoutList.length;
        var cohesion = new _T.Vector3();
        var separation = new _T.Vector3();
        var alignment = new _T.Vector3();
        var seek = new _T.Vector3();
        var neighborCount = 0;
        var sepCount = 0;

        // Desired flock position: formation-based slot around player
        var slot = formationSlot(idx, total, _flockRadius);
        // Add gentle breathing
        var breathR = 1 + Math.sin(now * 0.0005 + idx) * 0.1;
        var desiredSlot = new _T.Vector3(
          _playerPos.x + slot.x * breathR,
          _playerPos.y + slot.y * breathR,
          _playerPos.z + slot.z * breathR
        );

        // Seek the desired slot (not raw player — distributed sphere)
        seek.subVectors(desiredSlot, myPos).multiplyScalar(_flockSeekPlayer);

        // Cohesion: toward flock center
        cohesion.subVectors(flockCenter, myPos).multiplyScalar(_flockCohesion);

        // Separation: away from close neighbors
        scoutList.forEach(function (other) {
          if (other === scout) return;
          var d = myPos.distanceTo(other.ship.position);
          if (d < 2.5 && d > 0.001) {
            var push = new _T.Vector3().subVectors(myPos, other.ship.position).normalize().divideScalar(d);
            separation.add(push);
            sepCount++;
          }
          if (d < 6) {
            // Alignment: average neighbor velocity
            var oVel = _flockVelocities[other.id];
            if (oVel) { alignment.add(oVel); neighborCount++; }
          }
        });
        if (sepCount > 0) separation.divideScalar(sepCount).multiplyScalar(_flockSeparation);
        if (neighborCount > 0) alignment.divideScalar(neighborCount).multiplyScalar(_flockAlignment);

        // Apply forces to velocity
        vel.add(seek).add(cohesion).add(separation).add(alignment);

        // U2: Role-specific behavior modifiers
        var scoutRole = _scoutRoles[scout.id] || 'sentinel';
        if (scoutRole === 'sentinel') {
          // Sentinels hold position more — extra damping
          vel.multiplyScalar(0.85);
        } else if (scoutRole === 'scholar') {
          // Scholars drift slowly — heavy damping + slight orbital motion
          vel.multiplyScalar(0.80);
          vel.x += Math.sin(now * 0.0003 + idx) * 0.002;
          vel.y += Math.cos(now * 0.0004 + idx) * 0.002;
        } else if (scoutRole === 'warden') {
          // Wardens patrol — add circular motion around the flock
          var patrolAng = now * 0.0005 + idx * 0.5;
          vel.x += Math.cos(patrolAng) * 0.01;
          vel.z += Math.sin(patrolAng) * 0.01;
        } else if (scoutRole === 'courier') {
          // Couriers are faster — less damping
          vel.multiplyScalar(0.95);
        } else if (scoutRole === 'forge') {
          // Forge scouts are slow and steady
          vel.multiplyScalar(0.88);
        } else if (scoutRole === 'honeypot') {
          // Honeypots lure — they drift apart to bait, then pulse inward (a honey trap)
          vel.multiplyScalar(0.9);
          var pulse = Math.sin(now * 0.001 + idx) * 0.009;
          vel.x += Math.cos(idx) * 0.006 + pulse;
          vel.z += Math.sin(idx) * 0.006 + pulse;
        } else if (scoutRole === 'ava') {
          // Avas reach — they dart fast, then hold (grab posture)
          vel.multiplyScalar(1.04);
          vel.y += Math.sin(now * 0.002 + idx) * 0.004;
        }

        // Damping
        vel.multiplyScalar(0.92);

        // Speed limit
        var maxSpeed = 0.15 * _scoutSpeed;
        if (vel.length() > maxSpeed) vel.normalize().multiplyScalar(maxSpeed);

        // Apply velocity
        myPos.add(vel);

        // Blend: lerp between orbit position and flock position
        var blended = new _T.Vector3().lerpVectors(positions[scout.id].orbit, myPos, trans);
        scout.ship.position.copy(blended);

        // Face direction of travel (nose toward velocity)
        if (vel.lengthSq() > 0.0001) {
          var lookAt = myPos.clone().add(vel);
          scout.ship.lookAt(lookAt);
        } else {
          scout.ship.lookAt(_playerPos);
        }
      }

      // Pulse halo
      if (scout.halo) {
        var pulse = 0.06 + 0.04 * Math.sin(now * 0.002 + scout.orbitAngle);
        if (trans > 0.5) pulse += 0.06 * trans; // brighter when flocking
        scout.halo.material.opacity = Math.min(0.3, pulse);
      }

      // Drive the miniship3 emission indicators (role / heartbeat / thrust)
      if (scout.parts && scout.setEmissive) {
        var role2 = roleInfo(_scoutRoles[scout.id]);
        var roleCol2 = role2 ? role2.color : scout.roleCol;
        var breath = 0.5 + 0.5 * Math.sin(now * 0.004 + scout.orbitAngle);
        // eyes: heartbeat — dim when the VM is stale, bright when confirmed running
        var hb = getHeartbeatPulse(scout.id);
        if (scout.parts.eyes) scout.setEmissive(scout.parts.eyes, roleCol2, 1.0 + hb * 1.6 + breath * 0.3);
        // boosters: thrust — glow up while flocking/moving
        var thrust = trans > 0.01 ? 1.2 + trans * 0.8 : 0.6 + breath * 0.4;
        if (scout.parts.boosters) scout.setEmissive(scout.parts.boosters, roleCol2, thrust);
        // core: steady role beacon
        if (scout.parts.core) scout.setEmissive(scout.parts.core, roleCol2, 1.2 + breath * 0.3);
      }
    });

    // Orbit camera glide + orbit
    if (_glideActive && _selectedScout) {
      var elapsed = (now - _glideStart) / 2000; // 2s glide
      var t = Math.min(1, elapsed);
      var ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

      var targetPos = new _T.Vector3();
      _selectedScout.ship.getWorldPosition(targetPos);

      // Camera position: offset from scout
      var offset = new _T.Vector3(0, 1, 3);
      var desiredPos = targetPos.clone().add(offset);

      _cam.position.lerpVectors(_glideFromPos, desiredPos, ease);
      _cam.lookAt(targetPos);

      if (t >= 1) {
        _glideActive = false;
        _orbitMode = true;
        _orbitState.yaw = 0;
        _orbitState.pitch = 0.3;
        _orbitState.dist = 3.0;
      }
    } else if (_orbitMode && _selectedScout) {
      // Orbit the scout
      var tp = new _T.Vector3();
      _selectedScout.ship.getWorldPosition(tp);

      var cy = Math.cos(_orbitState.pitch), sy = Math.sin(_orbitState.pitch);
      var cx = Math.cos(_orbitState.yaw), sx = Math.sin(_orbitState.yaw);
      var ox = sx * cy * _orbitState.dist;
      var oy = sy * _orbitState.dist;
      var oz = cx * cy * _orbitState.dist;
      var orbitPos = tp.clone().add(new _T.Vector3(ox, oy, oz));
      _cam.position.lerp(orbitPos, 0.1);
      _cam.lookAt(tp);
    }

    // Periodic tensor refresh
    if (now - _lastFetch > FETCH_INTERVAL) {
      _lastFetch = now;
      fetchTensor();
    }

    // Phase B: heartbeat — update all scout heartbeats at 1Hz
    if (now - _heartbeatTimer > HEARTBEAT_INTERVAL) {
      _heartbeatTimer = now;
      updateHeartbeats();
    }

    // Phase C: warden check — every 3s
    if (now - _wardenCheckTimer > 3000) {
      _wardenCheckTimer = now;
      wardenCheck();
    }

    // U7: update + fade comms routing lines
    tickCommsLines(now);

    // U1: stagger scout perception-camera renders into the main loop
    renderPerceptStagger(now);
  }

  // ── Keyboard: ESC to exit orbit, F to summon/disperse flock ──
  function setupKeyboard() {
    addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && _orbitMode) {
        endOrbit();
      }
      if (e.key === 'f' || e.key === 'F') {
        if (_flockMode) disperse(); else summon();
      }
      if (e.key === 'g' || e.key === 'G') {
        // Tighten the flock
        _flockRadius = Math.max(3, _flockRadius - 1);
        toast('🪽 flock tightened to ' + _flockRadius);
      }
      if (e.key === 'h' || e.key === 'H') {
        // Loosen the flock
        _flockRadius = Math.min(30, _flockRadius + 1);
        toast('🪽 flock loosened to ' + _flockRadius);
      }
      if (_orbitMode) {
        if (e.key === 'q' || e.key === 'Q') {
          _orbitState.dist = Math.max(1.5, _orbitState.dist - 0.3);
        }
        if (e.key === 'e' || e.key === 'E') {
          _orbitState.dist = Math.min(10, _orbitState.dist + 0.3);
        }
      }
    });

    // Mouse orbit drag
    var mouseDown = false, mx = 0, my = 0;
    addEventListener('mousedown', function (e) {
      if (e.button === 0 && _orbitMode) { mouseDown = true; mx = e.clientX; my = e.clientY; }
    });
    addEventListener('mousemove', function (e) {
      if (!mouseDown || !_orbitMode) return;
      _orbitState.yaw += (e.clientX - mx) * 0.005;
      _orbitState.pitch = Math.max(-0.3, Math.min(0.8, _orbitState.pitch + (e.clientY - my) * 0.005));
      mx = e.clientX; my = e.clientY;
    });
    addEventListener('mouseup', function () { mouseDown = false; });
  }

  // ── Click raycasting: click a scout to open its VM properties ──
  function setupClickRaycast() {
    if (!_cam) return;
    addEventListener('click', function (e) {
      if (_orbitMode) return; // don't intercept while orbiting
      // Only handle clicks on the canvas
      var target = e.target;
      if (!target || target.tagName !== 'CANVAS') return;

      var raycaster = new _T.Raycaster();
      var mouse = new _T.Vector2(
        (e.clientX / innerWidth) * 2 - 1,
        -(e.clientY / innerHeight) * 2 + 1
      );
      raycaster.setFromCamera(mouse, _cam);

      // Check all scout ships
      var ships = Object.values(_scouts).map(function (s) { return s.ship; });
      var hits = raycaster.intersectObjects(ships, true);
      if (hits.length > 0) {
        // Find the scout that owns this hit object
        var obj = hits[0].object;
        while (obj && !obj.userData.isScout) obj = obj.parent;
        if (obj && obj.userData.isScout && obj.userData.vmId) {
          var id = obj.userData.vmId;
          // Open VM properties via the mjolnir HUD if available
          if (root.__mjolnir && root.__mjolnir.select) {
            root.__mjolnir.select(id);
          } else {
            toast('⚡ scout ' + id.slice(0, 8) + ' — connect: ' + (obj.userData.ticket || '').slice(0, 20));
          }
          // scale card — the asset's scale truth (sizeM / drawn / clamp), tool #4 of the x10
          if (root.ScaleCard && root.ScaleCard.show) {
            try { root.ScaleCard.show(obj, { name: id.slice(0, 8), realm: 'observer', family: 'ship' }); } catch (e) {}
          }
        }
      }
    });
  }

  // ── Right-click context menu on scouts ──
  function setupContextRaycast() {
    addEventListener('contextmenu', function (e) {
      if (_orbitMode) { e.preventDefault(); return; }
      var target = e.target;
      if (!target || target.tagName !== 'CANVAS') return;

      var raycaster = new _T.Raycaster();
      var mouse = new _T.Vector2(
        (e.clientX / innerWidth) * 2 - 1,
        -(e.clientY / innerHeight) * 2 + 1
      );
      raycaster.setFromCamera(mouse, _cam);

      var ships = Object.values(_scouts).map(function (s) { return s.ship; });
      var hits = raycaster.intersectObjects(ships, true);
      if (hits.length > 0) {
        e.preventDefault();
        var obj = hits[0].object;
        while (obj && !obj.userData.isScout) obj = obj.parent;
        if (obj && obj.userData.isScout && obj.userData.vmId) {
          var id = obj.userData.vmId;
          // Show context menu via mjolnir HUD, or start orbit
          if (root.__mjolnir && root.__mjolnir.contextMenu) {
            root.__mjolnir.contextMenu(id, e);
          } else {
            var scout = _scouts[id];
            if (scout) startOrbit(scout);
          }
        }
      }
    });
  }

  // ── Summon the flock — scouts converge around the player like angels ──
  function summon() {
    _flockMode = true;
    Object.keys(_flockVelocities).forEach(function (id) { _flockVelocities[id].set(0, 0, 0); });
    var count = Object.keys(_scouts).length;
    toast('🪽 summoning ' + count + ' scouts — flock of angels');
    if (root.__df1Cinema && !_scoutsBeatPlayed) { _scoutsBeatPlayed = true; try { root.__df1Cinema.play('scouts'); } catch (e) {} }   // the fleet, told as a fade
  }

  function disperse() {
    _flockMode = false;
    var count = Object.keys(_scouts).length;
    toast('🪽 dispersing ' + count + ' scouts to orbit');
  }

  // ═══ Phase A: Role management ═══
  function setRole(vmId, roleName) {
    if (!ROLES[roleName] && roleName !== 'percy') return;
    var ri = roleInfo(roleName);
    _scoutRoles[vmId] = roleName;
    var scout = _scouts[vmId];
    if (scout) {
      var col = ri.color;
      scout.role = roleName;
      scout.roleCol = col;
      if (scout.halo) scout.halo.material.color.setHex(col);
      // Drive the miniship3 identity emission to the new role colour
      if (scout.parts && scout.setEmissive) {
        if (scout.parts.eyes) scout.setEmissive(scout.parts.eyes, col, 2.0);
        if (scout.parts.boosters) scout.setEmissive(scout.parts.boosters, col, 1.6);
        if (scout.parts.core) scout.setEmissive(scout.parts.core, col, 1.5);
      }
      // Update engine glow (old procedural body)
      scout.ship.traverse(function (obj) {
        if (obj.material && obj.material.color && obj.material.blending === _T.AdditiveBlending && obj.geometry instanceof _T.TorusGeometry) {
          obj.material.color.setHex(col);
        }
      });
    }
    toast(ri.icon + ' ' + vmId.slice(0, 8) + ' → ' + ri.label);
  }

  function getRole(vmId) { return _scoutRoles[vmId] || 'sentinel'; }
  function getRoles() { return ROLES; }

  // ═══ Phase B: Heartbeat protocol ═══
  // U3 (real heartbeats): NO self-stamping. A scout's heartbeat timestamp is
  // only set when the tensor reports its VM as 'running' (createScout /
  // updateScoutData). Blindly stamping every scout fresh here would make the
  // warden alert system (Phase C) never fire. Kept as a 1Hz pass for future
  // side-effects only.
  function updateHeartbeats() {
    // (intentionally empty — heartbeats are driven by tensor state)
  }

  function isStale(vmId) {
    var hb = _scoutHeartbeats[vmId];
    return !hb || (Date.now() - hb) > STALE_THRESHOLD;
  }

  // a scout is alive if its SOUL answers /health (souled VMs); a bare VM is alive if the tensor says running
  function isAlive(vm) {
    if (vm && vm.deployed_app) return vm.soul_ok === true;
    return String((vm && vm.state) || '').toLowerCase() === 'running';
  }

  function getHeartbeatPulse(vmId) {
    var hb = _scoutHeartbeats[vmId];
    if (!hb) return 0; // never confirmed = stale
    var age = Date.now() - hb;
    if (age < FETCH_INTERVAL) return 1; // confirmed within the last tensor cycle
    if (age < STALE_THRESHOLD) return 0.5; // aging (missed a cycle)
    return 0; // stale
  }

  // ═══ Phase C: Warden alerts ═══
  function wardenCheck() {
    var now = Date.now();
    var staleIds = [];
    Object.keys(_scouts).forEach(function (id) {
      if (isStale(id)) staleIds.push(id);
    });
    // Wardens report stale scouts
    var newSilent = 0;   // newly-stale this sweep — for ONE banter round, not one per scout
    Object.keys(_scouts).forEach(function (id) {
      if (_scoutRoles[id] !== 'warden') return;
      staleIds.forEach(function (staleId) {
        if (staleId === id) return;
        // Check if alert already exists
        var exists = _alerts.some(function (a) { return a.vmId === staleId && a.type === 'stale'; });
        if (!exists) {
          newSilent++;
          _alerts.unshift({ vmId: staleId, type: 'stale', ts: now, message: 'scout ' + staleId.slice(0, 8) + ' is silent' });
          if (_alerts.length > 60) _alerts.pop();   // hold the whole fleet — a 10-cap churned alerts into re-fires
          // Fire triangle bus alert
          try {
            fetch('/api/triangle/say', {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ from: id.slice(0, 8), to: 'all', text: '⚠ scout ' + staleId.slice(0, 8) + ' is silent', channel: 'scout:warden', type: 'alert' })
            }).catch(function () {});
          } catch (e) {}
          // Turn stale scout's halo red
          var staleScout = _scouts[staleId];
          if (staleScout && staleScout.halo) staleScout.halo.material.color.setHex(0xe5484d);
        }
      });
    });
    // the Council reflects on the silence ONCE per sweep, not once per scout (was a token firehose)
    if (newSilent > 0) {
      try { if (window.__banterRun) window.__banterRun(newSilent + ' scout(s) went silent'); } catch (e) {}
    }
    // Clear resolved alerts
    _alerts = _alerts.filter(function (a) { return isStale(a.vmId); });
  }

  function getAlerts() { return _alerts; }

  // ═══ Phase E: Teaching fragments ═══
  function getTeaching(vmId) {
    var hash = 0;
    for (var i = 0; i < vmId.length; i++) hash = ((hash * 31) + vmId.charCodeAt(i)) % _teachings.length;
    return _teachings[Math.abs(hash) % _teachings.length];
  }

  function showTeaching(scout) {
    if (!scout || _scoutRoles[scout.id] !== 'scholar') return;
    var teaching = getTeaching(scout.id);
    toast(ROLES.scholar.icon + ' ' + scout.id.slice(0, 8) + ': "' + teaching + '"');
    showTeachingCard(scout, teaching);
  }

  // U6: teaching as a HUD overlay card that stays for 10s (phone-friendly,
  // larger than a toast). A 3D speech-bubble sprite is skipped on purpose —
  // it reads tiny on mobile; the card is the primary surface.
  function showTeachingCard(scout, teaching) {
    if (_teachingCard) { try { _teachingCard.remove(); } catch (e) {} _teachingCard = null; }
    var card = document.createElement('div');
    card.style.cssText =
      'position:fixed;top:76px;left:50%;transform:translateX(-50%);z-index:9002;' +
      'max-width:min(440px,88vw);padding:14px 18px;border:1px solid #b388ff44;border-radius:14px;' +
      'background:rgba(8,14,26,.94);color:#e8dcff;font:13px/1.55 system-ui;text-align:center;' +
      'backdrop-filter:blur(10px);box-shadow:0 8px 32px rgba(0,0,0,.5);transition:opacity .6s;' +
      'pointer-events:auto;';
    card.innerHTML =
      '<div style="font-size:10px;color:#b388ff;letter-spacing:.08em;text-transform:uppercase;margin-bottom:6px">' +
        ROLES.scholar.icon + ' Scholar · ' + esc(scout.id.slice(0, 8)) + '</div>' +
      '<div style="font-style:italic">"' + esc(teaching) + '"</div>';
    document.body.appendChild(card);
    _teachingCard = card;
    setTimeout(function () {
      if (_teachingCard !== card) return;
      card.style.opacity = '0';
      setTimeout(function () { if (card.parentNode) card.remove(); }, 600);
      _teachingCard = null;
    }, 10000);
  }

  // ═══ Phase F: Formation presets ═══
  function setFormation(name) {
    var prev = _formation;
    _formation = name;
    var formations = ['sphere', 'line', 'wedge', 'ring'];
    if (formations.indexOf(name) < 0) _formation = 'sphere';
    // U5: smooth transition — enable flock temporarily if not already
    if (prev !== _formation && !_flockMode) {
      _flockMode = true;
      _flockTransition = 0;
      // Auto-disperse after 3s (enough time for smooth lerp)
      setTimeout(function() { if (_formation === name) { _flockMode = false; } }, 3000);
    }
    toast('🪽 formation: ' + _formation);
  }

  function getFormation() { return _formation; }

  function formationSlot(idx, total, R, formation) {
    var r = R || _flockRadius;
    var f = formation || _formation;
    switch (f) {
      case 'line':
        var spread = r * 2;
        var step = total > 1 ? spread / (total - 1) : 0;
        return { x: -r + idx * step, y: 0, z: 0 };
      case 'wedge':
        var row = Math.floor(Math.sqrt(idx));
        var col = idx - row * row;
        return { x: col * 1.5 - row * 0.75, y: 0, z: -row * 1.5 };
      case 'ring':
        var ang = (idx / total) * Math.PI * 2;
        return { x: Math.cos(ang) * r, y: 0, z: Math.sin(ang) * r };
      default: // sphere (Fibonacci)
        var phi = Math.acos(1 - 2 * (idx + 0.5) / total);
        var theta = Math.PI * (1 + Math.sqrt(5)) * (idx + 0.5);
        return { x: r * Math.sin(phi) * Math.cos(theta), y: r * Math.cos(phi), z: r * Math.sin(phi) * Math.sin(theta) };
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SCOUT COMMAND BAR — floating button panel for game-mode comms
  // ═══════════════════════════════════════════════════════════════════════════

  var _cmdBar = null;
  var _warpMode = 'cruise'; // 'cruise' | 'warp' | 'teleport'
  var _commsChannel = 'all'; // 'all' | 'percy' | 'drxr' | 'xibu' | 'merlin'
  var _scoutSpeed = 1.0; // multiplier for flock speed
  var _cmdExpanded = false;

  function buildCmdBar() {
    if (_cmdBar) return;
    _cmdBar = document.createElement('div');
    _cmdBar.id = 'df1-scout-cmd';
    _cmdBar.setAttribute('data-tier', 'play');   // the flock command bar is a game control, not a dev tool
    _cmdBar.style.cssText =
      'position:fixed;left:50%;transform:translateX(-50%);bottom:100px;z-index:9001;' +
      'display:flex;flex-direction:column;gap:6px;pointer-events:auto;user-select:none;' +
      'font:11px system-ui;transition:all .3s';
    document.body.appendChild(_cmdBar);
    renderCmdBar();
  }

  function renderCmdBar() {
    if (!_cmdBar) return;
    var h = '';

    // ── Main button row (always visible) ──
    h += '<div style="display:flex;gap:6px;align-items:center;justify-content:center">';
    h += cmdBtn('🪽', _flockMode ? 'flock-on' : 'flock', _flockMode ? 'Summoned' : 'Summon', '#00d4ff', 'toggleFlock');
    h += cmdBtn('⚡', 'warp-' + _warpMode, _warpMode, '#f5a050', 'cycleWarp');
    h += cmdBtn('📡', 'comms-' + _commsChannel, _commsChannel, '#b388ff', 'cycleComms');
    h += cmdBtn('⚙', _cmdExpanded ? 'expanded' : 'collapsed', 'Options', '#7fa8c8', 'toggleExpand');
    h += '</div>';

    // ── Expanded options (toggled by ⚙) ──
    if (_cmdExpanded) {
      h += '<div style="background:rgba(6,10,18,.92);border:1px solid #00d4ff22;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;backdrop-filter:blur(10px)">';
      
      // Warp mode selector
      h += '<div style="font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">Travel Mode</div>';
      h += '<div style="display:flex;gap:4px">';
      ['cruise', 'warp', 'teleport'].forEach(function(mode) {
        var icons = { cruise: '🚀', warp: '⚡', teleport: '✦' };
        var active = _warpMode === mode;
        h += '<button onclick="window.__vmScouts.setWarp(\'' + mode + '\')" style="flex:1;padding:5px;border:1px solid ' + (active ? '#f5a05088' : '#1c2a3a') + ';border-radius:8px;background:' + (active ? 'rgba(245,160,80,.15)' : 'rgba(0,0,0,.3)') + ';color:' + (active ? '#f5a050' : '#7fa8c8') + ';font:600 9px system-ui;cursor:pointer">' + icons[mode] + ' ' + mode + '</button>';
      });
      h += '</div>';

      // Comms channel selector
      h += '<div style="font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;margin-top:4px">Comms Channel</div>';
      h += '<div style="display:flex;gap:4px;flex-wrap:wrap">';
      ['all', 'percy', 'drxr', 'xibu', 'merlin'].forEach(function(ch) {
        var active = _commsChannel === ch;
        h += '<button onclick="window.__vmScouts.setComms(\'' + ch + '\')" style="flex:1;padding:4px;border:1px solid ' + (active ? '#b388ff88' : '#1c2a3a') + ';border-radius:6px;background:' + (active ? 'rgba(179,136,255,.15)' : 'rgba(0,0,0,.3)') + ';color:' + (active ? '#b388ff' : '#7fa8c8') + ';font:600 8px system-ui;cursor:pointer;min-width:40px">' + ch + '</button>';
      });
      h += '</div>';

      // Flock speed slider
      h += '<div style="margin-top:4px"><div style="font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">Flock Speed</div>';
      h += '<div style="display:flex;align-items:center;gap:8px"><input type="range" min="0.1" max="5" step="0.1" value="' + _scoutSpeed + '" style="flex:1;accent-color:#00d4ff" onchange="window.__vmScouts.setSpeed(this.value)"><span style="color:#bfe9f5;font-size:9px;width:30px">' + _scoutSpeed.toFixed(1) + 'x</span></div></div>';

      // Flock radius slider
      h += '<div style="margin-top:2px"><div style="font-size:9px;color:#445566;text-transform:uppercase;letter-spacing:.05em;margin-bottom:2px">Flock Spread</div>';
      h += '<div style="display:flex;align-items:center;gap:8px"><input type="range" min="3" max="30" step="1" value="' + _flockRadius + '" style="flex:1;accent-color:#00d4ff" onchange="window.__vmScouts.setFlockRadius(this.value)"><span style="color:#bfe9f5;font-size:9px;width:30px">' + _flockRadius + 'u</span></div></div>';

      // Action buttons
      h += '<div style="display:flex;gap:4px;margin-top:6px;flex-wrap:wrap">';
      h += '<button onclick="window.__vmScouts.broadcast()" style="flex:1;padding:5px;border:1px solid #3ddc5c33;border-radius:8px;background:rgba(61,220,92,.1);color:#3ddc5c;font:600 9px system-ui;cursor:pointer">📡 Broadcast</button>';
      h += '<button onclick="window.__vmScouts.teleportScouts()" style="flex:1;padding:5px;border:1px solid #f5a05033;border-radius:8px;background:rgba(245,160,80,.1);color:#f5a050;font:600 9px system-ui;cursor:pointer">✦ Teleport</button>';
      h += '<button onclick="window.__vmScouts.rallyScouts()" style="flex:1;padding:5px;border:1px solid #00d4ff33;border-radius:8px;background:rgba(0,212,255,.1);color:#00d4ff;font:600 9px system-ui;cursor:pointer">📍 Rally</button>';
      h += '</div>';

      // Scout count
      h += '<div style="font-size:8px;color:#445566;text-align:center;margin-top:2px">' + Object.keys(_scouts).length + ' scouts active · mode: ' + _warpMode + ' · ch: ' + _commsChannel + '</div>';
      h += '</div>';
    }

    _cmdBar.innerHTML = h;
  }

  function cmdBtn(icon, id, label, color, fn) {
    return '<button onclick="window.__vmScouts.' + fn + '()" id="scout-' + id + '" style="width:44px;height:44px;border:1px solid ' + color + '33;border-radius:12px;background:rgba(6,10,18,.85);color:' + color + ';font-size:18px;cursor:pointer;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(8px);transition:all .2s;box-shadow:0 2px 12px rgba(0,0,0,.4)" onmouseover="this.style.borderColor=\'' + color + '88\'" onmouseout="this.style.borderColor=\'' + color + '33\'"><span>' + icon + '</span></button>';
  }

  // ── Command bar actions ──
  function toggleFlock() {
    if (_flockMode) disperse(); else summon();
    renderCmdBar();
  }

  function cycleWarp() {
    var modes = ['cruise', 'warp', 'teleport'];
    var idx = modes.indexOf(_warpMode);
    _warpMode = modes[(idx + 1) % modes.length];
    applyWarpSpeed();
    toast('⚡ travel mode: ' + _warpMode);
    renderCmdBar();
  }

  function setWarp(mode) {
    _warpMode = mode;
    applyWarpSpeed();
    toast('⚡ travel mode: ' + mode);
    renderCmdBar();
  }

  function applyWarpSpeed() {
    // Warp affects flock speed multiplier
    if (_warpMode === 'cruise') _scoutSpeed = 1.0;
    else if (_warpMode === 'warp') _scoutSpeed = 3.0;
    else if (_warpMode === 'teleport') _scoutSpeed = 10.0;
    // Update maxSpeed in the flocking tick
    // (the tick reads _scoutSpeed and scales maxSpeed)
  }

  function cycleComms() {
    var channels = ['all', 'percy', 'drxr', 'xibu', 'merlin'];
    var idx = channels.indexOf(_commsChannel);
    _commsChannel = channels[(idx + 1) % channels.length];
    toast('📡 comms channel: ' + _commsChannel);
    renderCmdBar();
  }

  function setComms(ch) {
    _commsChannel = ch;
    toast('📡 comms channel: ' + ch);
    renderCmdBar();
  }

  function setSpeed(v) {
    _scoutSpeed = parseFloat(v) || 1.0;
    renderCmdBar();
  }

  function toggleExpand() {
    _cmdExpanded = !_cmdExpanded;
    renderCmdBar();
  }

  // ── Teleport: scouts instantly snap to player position (scattered) ──
  function teleportScouts() {
    if (!_playerPos) return;
    var scoutList = Object.values(_scouts);
    var count = scoutList.length;
    scoutList.forEach(function (scout, i) {
      var slot = formationSlot(i, count, _flockRadius);
      scout.ship.position.set(
        _playerPos.x + slot.x,
        _playerPos.y + slot.y,
        _playerPos.z + slot.z
      );
      if (_flockVelocities[scout.id]) _flockVelocities[scout.id].set(0, 0, 0);
      // Flash effect: scale up briefly then settle
      scout.ship.scale.setScalar(0.1);
    });
    // Enable flock mode so they stay near
    _flockMode = true;
    toast('✦ teleporting ' + count + ' scouts to your position');
    renderCmdBar();
  }

  // ── Rally: all scouts fly to a target position (player's look-at point) ──
  function rallyScouts() {
    if (!_playerPos) return;
    // Get player's forward direction (where they're looking)
    var fwd = new _T.Vector3(0, 0, -1).applyQuaternion(_cam.quaternion);
    var rallyPoint = _playerPos.clone().add(fwd.multiplyScalar(15));
    // Temporarily set flock seek target to rally point
    _flockMode = true;
    // Override playerPos temporarily for this rally
    var scoutList = Object.values(_scouts);
    var count = scoutList.length;
    scoutList.forEach(function (scout, i) {
      var phi = Math.acos(1 - 2 * (i + 0.5) / count);
      var theta = Math.PI * (1 + Math.sqrt(5)) * (i + 0.5);
      var r = 5; // tighter formation at rally point
      // Set a strong initial velocity toward the rally point
      if (!_flockVelocities[scout.id]) _flockVelocities[scout.id] = new _T.Vector3();
      var target = new _T.Vector3(
        rallyPoint.x + r * Math.sin(phi) * Math.cos(theta),
        rallyPoint.y + r * Math.cos(phi),
        rallyPoint.z + r * Math.sin(phi) * Math.sin(theta)
      );
      var dir = target.clone().sub(scout.ship.position).normalize().multiplyScalar(0.3);
      _flockVelocities[scout.id].copy(dir);
    });
    toast('📍 rallying ' + count + ' scouts to your heading');
  }

  // ── Broadcast: send a message to all scouts via the comms channel ──
  function broadcastToScouts() {
    var msg = prompt('Broadcast to scouts (' + _commsChannel + '):', 'all scouts report status');
    if (!msg) return;
    // Dispatch via triangle bus or WS
    var scoutList = Object.values(_scouts);
    scoutList.forEach(function (scout) {
      if (root.__crew && root.__crew.sendChat) {
        root.__crew.sendChat('📡 [' + _commsChannel + '] ' + msg);
      }
    });
    // Also try the triangle bus
    try {
      fetch('/api/triangle/say', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: 'player', to: _commsChannel,
          text: msg, channel: 'scout:comms', type: 'broadcast'
        })
      });
    } catch (e) {}
    toast('📡 broadcast sent to ' + scoutList.length + ' scouts on ' + _commsChannel);
    // U7: draw the message as lines flowing from the player to every scout
    visualizeComms(null, Object.keys(_scouts));
  }

  // U7: animate the message flow — glowing lines from a source (player or a
  // scout) to each receiver, tracking their motion and fading over 2s.
  function visualizeComms(fromId, toIds) {
    toIds.forEach(function (toId) {
      var t = _scouts[toId];
      if (!t || (fromId && !_scouts[fromId])) return;
      var fromPos = fromId ? _scouts[fromId].ship.position : (_playerPos || new _T.Vector3());
      var mat = new _T.LineBasicMaterial({ color: 0x00d4ff, transparent: true, opacity: 0.8, blending: _T.AdditiveBlending });
      var geo = new _T.BufferGeometry().setFromPoints([fromPos.clone(), t.ship.position.clone()]);
      var line = new _T.Line(geo, mat);
      _scene.add(line);
      _commsLines.push({ line: line, fromId: fromId || null, toId: toId, born: Date.now() });
    });
  }

  function tickCommsLines(now) {
    if (!_commsLines.length) return;
    var LIFE = 2000;
    for (var i = _commsLines.length - 1; i >= 0; i--) {
      var item = _commsLines[i];
      var fromPos = item.fromId ? (_scouts[item.fromId] && _scouts[item.fromId].ship.position) : _playerPos;
      var toScout = _scouts[item.toId];
      var age = now - item.born;
      if (age > LIFE || !fromPos || !toScout) {
        try { _scene.remove(item.line); } catch (e) {}
        if (item.line.geometry) item.line.geometry.dispose();
        if (item.line.material) item.line.material.dispose();
        _commsLines.splice(i, 1);
        continue;
      }
      item.line.geometry.setFromPoints([fromPos, toScout.ship.position]);
      if (item.line.geometry.attributes.position) item.line.geometry.attributes.position.needsUpdate = true;
      item.line.material.opacity = 0.8 * (1 - age / LIFE);
    }
  }

  // ═══ U1: Perception camera grid — render-to-texture scout-eye thumbnails ═══
  // Each scout has a child PerspectiveCamera at its cockpit (created in
  // createScout). We render one scout's view per stagger step (every ~800ms,
  // so a fleet of N refreshes fully about every N*0.8s), read the pixels back
  // into a small canvas, and expose a data URL for the Helm thumbnail grid.
  // Everything is guarded: with no renderer (or a WebGL failure) it degrades
  // silently to no thumbnails.

  function renderTargetFor(id) {
    if (!_renderer) return null;
    if (_percept.targets[id]) return _percept.targets[id];
    if (Object.keys(_percept.targets).length >= _percept.max) return null;
    _percept.targets[id] = new _T.WebGLRenderTarget(128, 128);
    _percept.order.push(id);
    return _percept.targets[id];
  }

  function readToCanvas(rt, w, h) {
    var buf = new Uint8Array(w * h * 4);
    _renderer.readRenderTargetPixels(rt, 0, 0, w, h, buf);
    var canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(w, h);
    // WebGL framebuffers are bottom-up; canvas is top-down → flip Y.
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var s = ((h - 1 - y) * w + x) * 4;
        var d = (y * w + x) * 4;
        img.data[d] = buf[s];
        img.data[d + 1] = buf[s + 1];
        img.data[d + 2] = buf[s + 2];
        img.data[d + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  function renderScoutPercept(scout) {
    if (!_renderer || !scout || !scout.perceptionCam) return;
    var rt = renderTargetFor(scout.id);
    if (!rt) return;
    var prev = _renderer.getRenderTarget();
    try {
      _scene.updateMatrixWorld(); // scout ship + child cam transforms are current
      _renderer.setRenderTarget(rt);
      _renderer.render(_scene, scout.perceptionCam);
      var canvas = readToCanvas(rt, 128, 128);
      _percept.thumbs[scout.id] = canvas.toDataURL('image/png');
    } catch (e) {
      // Render/readback failure — leave any previous thumbnail in place.
    } finally {
      _renderer.setRenderTarget(prev);
    }
  }

  function renderPerceptStagger(now) {
    if (!_renderer) return;
    if (!_percept.order.length) {
      Object.keys(_scouts).slice(0, _percept.max).forEach(function (id) { _percept.order.push(id); });
      if (!_percept.order.length) return;
    }
    if (now - _percept.timer < _percept.interval) return;
    _percept.timer = now;
    var scout = _scouts[_percept.order[_percept.idx % _percept.order.length]];
    _percept.idx++;
    if (scout) renderScoutPercept(scout);
  }

  function getPerceptionThumb(id) { return _percept.thumbs[id] || null; }
  function hasPerception() { return !!_renderer; }

  // Full-screen live scout-eye view for ~5s. Rendered at 320x180, throttled to
  // ~12fps to keep the readback stalls (sync GPU→CPU) gentle on mobile.
  function viewScoutEyes(id) {
    var scout = _scouts[id];
    if (!scout || !_renderer) return;
    closeViewEyes();

    var overlay = document.createElement('div');
    overlay.style.cssText =
      'position:fixed;inset:0;z-index:9500;background:rgba(0,0,0,.92);display:flex;' +
      'flex-direction:column;align-items:center;justify-content:center;cursor:pointer;';
    var label = document.createElement('div');
    label.style.cssText = 'color:#00d4ff;font:600 12px system-ui;margin-bottom:10px;letter-spacing:.05em;';
    label.textContent = '👁 scout ' + id.slice(0, 8) + ' — eyes (tap to close)';
    var canvas = document.createElement('canvas');
    canvas.width = 320; canvas.height = 320;
    canvas.style.cssText = 'max-width:88vw;max-height:62vh;border:1px solid #00d4ff33;border-radius:8px;';
    overlay.appendChild(label);
    overlay.appendChild(canvas);
    document.body.appendChild(overlay);

    var rt = new _T.WebGLRenderTarget(320, 320);
    var view = { scout: scout, overlay: overlay, rt: rt, canvas: canvas, closeAt: Date.now() + 5000, active: true, raf: 0, lastRender: 0 };
    var ctx = canvas.getContext('2d');
    var img = ctx.createImageData(320, 320);

    function drawFrame() {
      if (!view.active || Date.now() > view.closeAt) { closeViewEyes(); return; }
      if (Date.now() - view.lastRender > 80) { // ~12fps
        view.lastRender = Date.now();
        var prev = _renderer.getRenderTarget();
        try {
          _scene.updateMatrixWorld();
          _renderer.setRenderTarget(rt);
          _renderer.render(_scene, scout.perceptionCam);
          var buf = new Uint8Array(320 * 320 * 4);
          _renderer.readRenderTargetPixels(rt, 0, 0, 320, 320, buf);
          for (var y = 0; y < 320; y++) {
            for (var x = 0; x < 320; x++) {
              var s = ((319 - y) * 320 + x) * 4;
              var d = (y * 320 + x) * 4;
              img.data[d] = buf[s];
              img.data[d + 1] = buf[s + 1];
              img.data[d + 2] = buf[s + 2];
              img.data[d + 3] = 255;
            }
          }
          ctx.putImageData(img, 0, 0);
        } catch (e) { /* ignore */ } finally {
          _renderer.setRenderTarget(prev);
        }
      }
      view.raf = requestAnimationFrame(drawFrame);
    }
    view.raf = requestAnimationFrame(drawFrame);
    _viewEyes = view;
    overlay.addEventListener('click', closeViewEyes);
  }

  function closeViewEyes() {
    if (!_viewEyes) return;
    var v = _viewEyes;
    _viewEyes = null;
    v.active = false;
    if (v.raf) cancelAnimationFrame(v.raf);
    if (v.rt) { try { v.rt.dispose(); } catch (e) {} }
    try { v.overlay.remove(); } catch (e) {}
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  MOUNT
  // ═══════════════════════════════════════════════════════════════════════════

  function mount(opts) {
    opts = opts || {};
    _T = opts.THREE;
    _scene = opts.scene; // should be earthRoot (geocentric parent)
    _cam = opts.camera;
    _R = opts.earthRadius || 100;
    _renderer = opts.renderer || null;
    if (!_T || !_scene || !_cam) {
      console.warn('[VM Scouts] THREE, scene, camera required');
      return null;
    }

    // Initial fetch
    fetchTensor();
    _lastFetch = Date.now();

    // Build the command bar
    buildCmdBar();

    // Start tick loop
    tick();

    // Setup interaction
    setupKeyboard();
    setupClickRaycast();
    setupContextRaycast();

    // Load the miniship3 body (scene eb158f57) once; re-skin existing scouts when it lands.
    // Until then the old procedural ships stand in — no empty sky, no interruption.
    if (root.Dreamfield1ScoutBody && root.Dreamfield1ScoutBody.load) {
      root.Dreamfield1ScoutBody.load(_T, function (factory) {
        if (!factory) return;
        _scoutBodyFactory = factory;
        Object.keys(_scouts).forEach(function (id) { reskinScout(_scouts[id]); });
      });
    }

    // Expose API
    return {
      fetchTensor: fetchTensor,
      getScouts: function () { return _scouts; },
      getScout: function (id) { return _scouts[id]; },
      orbitScout: function (id) {
        var s = _scouts[id];
        if (s) startOrbit(s);
      },
      endOrbit: endOrbit,
      isOrbiting: function () { return _orbitMode; },
      getSelected: function () { return _selectedScout; },
      summon: summon,
      disperse: disperse,
      isFlocking: function () { return _flockMode; },
      setFlockRadius: function (r) { _flockRadius = Math.max(3, Math.min(30, r)); renderCmdBar(); },
      getFlockRadius: function () { return _flockRadius; },
      setWarp: setWarp,
      getWarp: function () { return _warpMode; },
      setComms: setComms,
      getComms: function () { return _commsChannel; },
      setSpeed: setSpeed,
      getSpeed: function () { return _scoutSpeed; },
      toggleFlock: toggleFlock,
      cycleWarp: cycleWarp,
      cycleComms: cycleComms,
      toggleExpand: toggleExpand,
      teleportScouts: teleportScouts,
      rallyScouts: rallyScouts,
      broadcast: broadcastToScouts,
      setRole: setRole,
      getRole: getRole,
      getRoles: getRoles,
      getAlerts: getAlerts,
      isStale: isStale,
      getHeartbeatPulse: getHeartbeatPulse,
      getTeaching: getTeaching,
      showTeaching: showTeaching,
      setFormation: setFormation,
      getFormation: getFormation,
      getPerceptionThumb: getPerceptionThumb,
      viewScoutEyes: viewScoutEyes,
      hasPerception: hasPerception,
      // spacexr P3: the live swarm's differential presence — class mixture per altitude band
      fleetPresence: function () {
        if (!PR) return null;
        var entries = presenceOfScouts(_scouts, roleForId, _R);
        return PR.presenceByBand(entries);
      },
      dispose: function () {
        cancelAnimationFrame(_raf);
        Object.keys(_scouts).forEach(removeScout);
        _commsLines.forEach(function (item) {
          try { _scene.remove(item.line); } catch (e) {}
          if (item.line.geometry) item.line.geometry.dispose();
          if (item.line.material) item.line.material.dispose();
        });
        _commsLines = [];
        if (_teachingCard) { try { _teachingCard.remove(); } catch (e) {} _teachingCard = null; }
        closeViewEyes();
        Object.keys(_percept.targets).forEach(function (id) {
          try { _percept.targets[id].dispose(); } catch (e) {}
        });
        _percept.targets = {};
        _percept.thumbs = {};
        _percept.order = [];
      }
    };
  }

  root.Dreamfield1VMScouts = { mount: mount };

})(typeof window !== 'undefined' ? window : globalThis);