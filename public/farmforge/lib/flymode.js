/* flymode.js — dolphin VR locomotion (wishlist 🔥46: "move like a dolphin… direction the headset
 * is facing, call it fly mode"). Thumbstick = thrust along where you LOOK (full 3D, incl. pitch),
 * with momentum/glide (dolphin) + damping; trigger = boost. (Trigger isn't the primary thrust
 * because every scape binds it to an action — boost is the conflict-free honoring of the wish.)
 * Replaces the scape's flat xrFly while presenting. Mount once; call update(dt) each frame.
 *   FlyMode.mount(THREE, { renderer, camera, dolly, toast }) -> { update(dt), vel }
 */
(function (root) {
  'use strict';
  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE) return null;
    var renderer = opts.renderer, camera = opts.camera, dolly = opts.dolly;
    if (!renderer || !renderer.xr || !camera || !dolly) return null;
    var vel = new THREE.Vector3(), fwd = new THREE.Vector3(), right = new THREE.Vector3(), up = new THREE.Vector3(0,1,0);
    var ACCEL = 7, MAXV = 9, DAMP = 0.90, DEAD = 0.12;

    function update(dt){
      if (!renderer.xr.isPresenting) return;
      var s = renderer.xr.getSession(); if (!s) return;
      dt = Math.min(dt || 0.016, 0.05);
      var thrust = 0, strafe = 0, boost = 1;
      for (var i = 0; i < s.inputSources.length; i++){
        var gp = s.inputSources[i].gamepad; if (!gp) continue;
        var ax = gp.axes || [];
        // standard XR mapping: axes[2]=stick X, axes[3]=stick Y (push up = -1)
        if (ax.length >= 4){ if (Math.abs(ax[3]) > DEAD) thrust -= ax[3]; if (Math.abs(ax[2]) > DEAD) strafe += ax[2]; }
        var btn = gp.buttons || [];
        if (btn[0] && btn[0].value > 0.5) boost = 2.2;   // trigger = boost (dolphin burst)
      }
      if (thrust || strafe){
        camera.getWorldDirection(fwd);                    // where the headset looks (incl. pitch = dolphin dive/climb)
        right.crossVectors(fwd, up).normalize();
        vel.addScaledVector(fwd, thrust * ACCEL * boost * dt);
        vel.addScaledVector(right, strafe * ACCEL * dt);
      }
      if (vel.lengthSq() > MAXV*MAXV) vel.setLength(MAXV);
      dolly.position.addScaledVector(vel, dt);
      vel.multiplyScalar(DAMP);                            // glide, then ease to rest (the dolphin coast)
      if (dolly.position.y < 0.2) { dolly.position.y = 0.2; if (vel.y < 0) vel.y = 0; }
    }
    return { update: update, vel: vel };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.FlyMode = API;
})(typeof window !== 'undefined' ? window : globalThis);
