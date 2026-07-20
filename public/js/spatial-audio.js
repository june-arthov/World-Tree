// === Spatial Audio for World-Tree OS ===
// WebAudio API positional sound zones
// Attaches to window.SpatialAudio
(function() {
  "use strict";

  var _ctx = null;
  var _listener = null;
  var _zones = [];
  var _sounds = [];

  function getContext() {
    if (!_ctx) {
      try {
        _ctx = (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext || window.webkitAudioContext)();
        _listener = _ctx.listener;
        console.log('[SpatialAudio] AudioContext created');
      } catch(e) {
        console.warn('[SpatialAudio] WebAudio not available:', e);
        return null;
      }
    }
    if (_ctx.state === 'suspended') _ctx.resume();
    return _ctx;
  }

  window.SpatialAudio = {
    init: function() { return getContext(); },

    loadSound: function(url, position, loop) {
      var ctx = getContext();
      if (!ctx) return null;

      var panner = ctx.createPanner();
      panner.panningModel = 'HRTF';
      panner.distanceModel = 'inverse';
      panner.refDistance = 1;
      panner.maxDistance = 50;
      panner.rolloffFactor = 1;

      if (position) {
        panner.positionX.value = position.x || 0;
        panner.positionY.value = position.y || 0;
        panner.positionZ.value = position.z || 0;
      }

      var gainNode = ctx.createGain();
      gainNode.gain.value = 0.6;

      panner.connect(gainNode);
      gainNode.connect(ctx.destination);

      var sound = {
        panner: panner,
        gain: gainNode,
        source: null,
        buffer: null,
        loop: loop || false,
        loaded: false
      };

      fetch(url)
        .then(function(r) { return r.arrayBuffer(); })
        .then(function(buf) { return ctx.decodeAudioData(buf); })
        .then(function(audioBuffer) {
          sound.buffer = audioBuffer;
          sound.loaded = true;
          if (sound.loop) sound.play();
        })
        .catch(function(e) { console.warn('[SpatialAudio] Load failed:', url, e); });

      sound.play = function() {
        if (!sound.buffer || !ctx) return;
        if (sound.source) sound.source.stop();
        sound.source = ctx.createBufferSource();
        sound.source.buffer = sound.buffer;
        sound.source.loop = sound.loop;
        sound.source.connect(sound.panner);
        sound.source.start(0);
      };

      sound.stop = function() {
        if (sound.source) {
          try { sound.source.stop(); } catch(e) {}
          sound.source = null;
        }
      };

      sound.setPosition = function(x, y, z) {
        sound.panner.positionX.value = x;
        sound.panner.positionY.value = y;
        sound.panner.positionZ.value = z;
      };

      _sounds.push(sound);
      return sound;
    },

    updateListener: function(camera) {
      if (!_listener || !camera) return;
      if (_listener.positionX) {
        _listener.positionX.value = camera.position.x;
        _listener.positionY.value = camera.position.y;
        _listener.positionZ.value = camera.position.z;
      }

      if (_listener.forwardX && _listener.forwardX.setValueAtTime) {
        var dir = new THREE.Vector3(0, 0, -1);
        dir.applyQuaternion(camera.quaternion);
        var up = new THREE.Vector3(0, 1, 0);
        up.applyQuaternion(camera.quaternion);

        _listener.forwardX.setValueAtTime(dir.x, _ctx.currentTime);
        _listener.forwardY.setValueAtTime(dir.y, _ctx.currentTime);
        _listener.forwardZ.setValueAtTime(dir.z, _ctx.currentTime);
        _listener.upX.setValueAtTime(up.x, _ctx.currentTime);
        _listener.upY.setValueAtTime(up.y, _ctx.currentTime);
        _listener.upZ.setValueAtTime(up.z, _ctx.currentTime);
      } else if (_listener.setOrientation) {
        var dir2 = new THREE.Vector3(0, 0, -1);
        dir2.applyQuaternion(camera.quaternion);
        var up2 = new THREE.Vector3(0, 1, 0);
        up2.applyQuaternion(camera.quaternion);
        _listener.setOrientation(dir2.x, dir2.y, dir2.z, up2.x, up2.y, up2.z);
      }
    },

    createZone: function(position, radius, soundUrl) {
      var zone = {
        position: position.clone ? position.clone() : new THREE.Vector3(position.x, position.y, position.z),
        radius: radius || 3,
        sound: null,
        active: false,
        soundUrl: soundUrl
      };

      if (soundUrl) {
        zone.sound = window.SpatialAudio.loadSound(soundUrl, position, true);
      }

      _zones.push(zone);
      return zone;
    },

    checkZones: function(camera) {
      if (!camera) return;
      var cp = camera.position;

      for (var i = 0; i < _zones.length; i++) {
        var z = _zones[i];
        var dx = cp.x - z.position.x;
        var dy = cp.y - z.position.y;
        var dz = cp.z - z.position.z;
        var dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        var inZone = dist < z.radius;

        if (inZone && !z.active && z.sound) {
          z.sound.play();
          z.active = true;
        } else if (!inZone && z.active && z.sound) {
          z.sound.stop();
          z.active = false;
        }
      }
    },

    destroy: function() {
      _sounds.forEach(function(s) { s.stop(); });
      _sounds = [];
      _zones = [];
      if (_ctx) {
        _ctx.close();
        _ctx = null;
      }
    }
  };

  console.log('[SpatialAudio] Ready. window.SpatialAudio available.');
})();
