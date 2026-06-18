// === Cinematic Camera Transitions for World-Tree OS ===
// Smooth easing between positions, fly-through paths, orbit
// Attaches to window.CameraTransitions
(function() {
  "use strict";

  var _active = false;
  var _t = 0;
  var _duration = 1;
  var _startPos = null;
  var _endPos = null;
  var _startTarget = null;
  var _endTarget = null;
  
  function _ensureVectors() {
    if (!_startPos) {
      _startPos = new THREE.Vector3();
      _endPos = new THREE.Vector3();
      _startTarget = new THREE.Vector3();
      _endTarget = new THREE.Vector3();
    }
  }
  var _easeFn = null;
  var _camera = null;
  var _controls = null;
  var _onComplete = null;

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function easeOutElastic(t) {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t - 1) * (2 * Math.PI) / 0.3) + 1;
  }

  function easeInOutBack(t) {
    var c1 = 1.70158;
    var c2 = c1 * 1.525;
    return t < 0.5
      ? (Math.pow(2 * t, 2) * ((c2 + 1) * 2 * t - c2)) / 2
      : (Math.pow(2 * t - 2, 2) * ((c2 + 1) * (t * 2 - 2) + c2) + 2) / 2;
  }

  function getEaseFn(name) {
    switch(name) {
      case 'easeInOutCubic': return easeInOutCubic;
      case 'easeOutElastic': return easeOutElastic;
      case 'easeInOutBack': return easeInOutBack;
      default: return easeInOutCubic;
    }
  }

  function update(dt) {
    if (!_active) return;
    _t += dt / _duration;
    if (_t >= 1) {
      _t = 1;
      _camera.position.lerpVectors(_startPos, _endPos, 1);
      if (_controls && _controls.target) {
        _controls.target.lerpVectors(_startTarget, _endTarget, 1);
        _controls.update();
      }
      _active = false;
      if (_onComplete) { var cb = _onComplete; _onComplete = null; cb(); }
      return;
    }
    var e = _easeFn(_t);
    _camera.position.lerpVectors(_startPos, _endPos, e);
    if (_controls && _controls.target) {
      _controls.target.lerpVectors(_startTarget, _endTarget, e);
    }
  }

  window.CameraTransitions = {
    update: update,

    flyTo: function(camera, controls, targetPos, lookAt, duration, easeName, onComplete) {
      _ensureVectors();
      _camera = camera;
      _controls = controls || null;
      _startPos.copy(camera.position);
      _endPos.copy(targetPos);
      _startTarget.copy(controls && controls.target ? controls.target : new THREE.Vector3());
      _endTarget.copy(lookAt || new THREE.Vector3());
      _duration = Math.max(0.1, duration || 1);
      _easeFn = getEaseFn(easeName);
      _t = 0;
      _active = true;
      _onComplete = onComplete || null;
    },

    flyPath: function(camera, controls, waypoints, totalDuration, easeName) {
      if (!waypoints || waypoints.length < 2) return;
      _ensureVectors();
      _camera = camera;
      _controls = controls || null;

      var totalDur = totalDuration || waypoints.length * 0.8;
      var perLeg = totalDur / (waypoints.length - 1);
      var idx = 0;

      function nextLeg() {
        if (idx >= waypoints.length - 1) return;
        var wp = waypoints[idx];
        var next = waypoints[idx + 1];
        window.CameraTransitions.flyTo(
          camera, controls,
          new THREE.Vector3(next.pos.x, next.pos.y, next.pos.z),
          next.lookAt ? new THREE.Vector3(next.lookAt.x, next.lookAt.y, next.lookAt.z) : null,
          perLeg, easeName || 'easeInOutCubic',
          function() { idx++; nextLeg(); }
        );
      }

      nextLeg();
    },

    orbitAround: function(camera, controls, target, radius, height, speed) {
      // Simple orbit: set up continuous rotation in the update loop
      // This is a continuous effect, not a one-shot transition
      camera.userData._orbitTarget = target.clone();
      camera.userData._orbitRadius = radius || 2;
      camera.userData._orbitHeight = height || 1;
      camera.userData._orbitSpeed = (speed || 0.3) * 0.001;
      camera.userData._orbitAngle = Math.atan2(
        camera.position.z - target.z,
        camera.position.x - target.x
      );
      camera.userData._orbiting = true;
    },

    stopOrbit: function(camera) {
      if (camera.userData) camera.userData._orbiting = false;
    },

    isActive: function() { return _active; }
  };

  // Hook into global update if available
  setInterval(function() {
    if (_active) update(0.016);
  }, 16);

  console.log('[CameraTransitions] Ready. window.CameraTransitions available.');
})();
