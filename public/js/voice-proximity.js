// ═══ X12: VOICE PROXIMITY — Spatial audio for multiplayer voice chat ═══
// Wires SpatialAudio.js to bot positions + player positions
// 3D audio zones: whisper (<3m), talk (<10m), shout (<20m), silence (>20m)
// Deployed: Phase X12

window.VoiceProximity = {
  _audioContext: null,
  _listener: null,
  _zones: {},
  _players: {},
  _enabled: false,

  init: function() {
    if (this._enabled) return;
    
    try {
      this._audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this._listener = this._audioContext.listener;
      this._enabled = true;
      
      // Set listener position (follows camera)
      this._updateListener();
      
      console.log('[X12] Voice proximity initialized');
    } catch(e) {
      console.warn('[X12] AudioContext not available:', e.message);
    }
  },

  // ── REGISTER PLAYER VOICE ZONE ──
  registerPlayer: function(playerId, position) {
    if (!this._enabled) return;
    
    // Create a panner node for this player's voice
    var panner = this._audioContext.createPanner();
    panner.panningModel = 'HRTF';
    panner.distanceModel = 'inverse';
    panner.refDistance = 3;
    panner.maxDistance = 20;
    panner.rolloffFactor = 1;
    
    this._players[playerId] = {
      id: playerId,
      panner: panner,
      position: position || new THREE.Vector3(),
      lastUpdate: Date.now()
    };
  },

  // ── UPDATE PLAYER POSITION ──
  updatePlayer: function(playerId, position) {
    var player = this._players[playerId];
    if (!player) return;
    player.position.copy(position);
    player.lastUpdate = Date.now();
    
    // Update panner position
    if (player.panner.positionX) {
      player.panner.positionX.value = position.x;
      player.panner.positionY.value = position.y;
      player.panner.positionZ.value = position.z;
    } else {
      player.panner.setPosition(position.x, position.y, position.z);
    }
  },

  // ── GET PROXIMITY ZONE ──
  getZone: function(fromPos, toPos) {
    if (!fromPos || !toPos) return 'silence';
    var dist = fromPos.distanceTo(toPos);
    if (dist < 3) return 'whisper';
    if (dist < 10) return 'talk';
    if (dist < 20) return 'shout';
    return 'silence';
  },

  // ── GET PROXIMITY BETWEEN TWO PLAYERS ──
  getProximity: function(playerIdA, playerIdB) {
    var a = this._players[playerIdA];
    var b = this._players[playerIdB];
    if (!a || !b) return 'silence';
    return this.getZone(a.position, b.position);
  },

  // ── CONNECT AUDIO SOURCE TO PLAYER ──
  connectSource: function(playerId, audioSource) {
    var player = this._players[playerId];
    if (!player || !this._enabled) return null;
    
    // audioSource → panner → destination
    var source = this._audioContext.createMediaStreamSource(audioSource);
    source.connect(player.panner);
    player.panner.connect(this._audioContext.destination);
    return source;
  },

  // ── UPDATE LISTENER ──
  _updateListener: function() {
    if (!this._enabled) return;
    
    var update = function() {
      var cam = window.camera || window.builderCamera;
      if (!cam || !window.VoiceProximity._listener) {
        requestAnimationFrame(update);
        return;
      }
      
      var l = window.VoiceProximity._listener;
      var pos = cam.position;
      var forward = new THREE.Vector3(0, 0, -1);
      forward.applyQuaternion(cam.quaternion);
      var up = new THREE.Vector3(0, 1, 0);
      up.applyQuaternion(cam.quaternion);

      if (l.positionX) {
        l.positionX.value = pos.x;
        l.positionY.value = pos.y;
        l.positionZ.value = pos.z;
        l.forwardX.value = forward.x;
        l.forwardY.value = forward.y;
        l.forwardZ.value = forward.z;
        l.upX.value = up.x;
        l.upY.value = up.y;
        l.upZ.value = up.z;
      } else {
        l.setPosition(pos.x, pos.y, pos.z);
        l.setOrientation(forward.x, forward.y, forward.z, up.x, up.y, up.z);
      }

      requestAnimationFrame(update);
    };
    requestAnimationFrame(update);
  },

  // ── CREATE PROXIMITY ZONE VISUAL ──
  createZoneVisual: function(position, radius, color) {
    if (typeof THREE === 'undefined') return null;
    var ringGeo = new THREE.RingGeometry(radius - 0.1, radius, 32);
    var ringMat = new THREE.MeshBasicMaterial({ color: color, side: THREE.DoubleSide, transparent: true, opacity: 0.15, depthTest: false });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(position);
    ring.position.y = 0.05;
    ring.name = '__voice_zone__';
    return ring;
  },

  // ── CLEANUP ──
  destroy: function() {
    if (this._audioContext) {
      this._audioContext.close();
    }
    this._players = {};
    this._enabled = false;
  }
};

// Auto-init
setTimeout(function() { window.VoiceProximity.init(); }, 3000);

// Register with game loop for zone visualization
setTimeout(function() {
  if (window.GameLoop) {
    window.GameLoop.register('VoiceProximity', function(dt, tick) {
      if (!window.VoiceProximity._enabled) return;
      
      // Update visual zones for each player
      if (tick % 180 === 0) { // Every 3s
        // Remove old zones
        if (typeof builderScene !== 'undefined' && builderScene) {
          var toRemove = [];
          builderScene.traverse(function(o) {
            if (o.name === '__voice_zone__') toRemove.push(o);
          });
          toRemove.forEach(function(o) {
            builderScene.remove(o);
            if (o.geometry) o.geometry.dispose();
            if (o.material) o.material.dispose();
          });
        }
      }
    });
  }
}, 5000);

console.log('[X12] VoiceProximity module loaded');
