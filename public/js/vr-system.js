// ═══ X9: WebXR SYSTEM — VR immersion for sovrians-box ═══
// Deployed: Ultrawork Rush, Phase X9

window.VRSystem = {
  _session: null,
  _renderer: null,
  _scene: null,
  _camera: null,
  _controllers: [],
  _active: false,

  init: function() {
    if (!navigator.xr) {
      console.warn('[X9] WebXR not available in this browser');
      return false;
    }
    this._renderer = window.renderer || window.builderRenderer;
    this._scene = window.builderScene;
    this._camera = window.camera || window.builderCamera;
    
    if (!this._renderer) {
      console.warn('[X9] No renderer found — WebXR requires a WebGLRenderer');
      return false;
    }

    // Enable XR on renderer
    this._renderer.xr.enabled = true;
    console.log('[X9] WebXR initialized');
    return true;
  },

  // ── ENTER VR ──
  enter: async function() {
    if (!this._renderer || !this._renderer.xr) {
      if (!this.init()) return false;
    }

    try {
      this._session = await navigator.xr.requestSession('immersive-vr', {
        optionalFeatures: ['local-floor', 'bounded-floor', 'hand-tracking']
      });
      
      this._renderer.xr.setSession(this._session);
      this._active = true;
      
      this._session.addEventListener('end', this._onSessionEnd.bind(this));
      
      // Setup controllers
      this._setupControllers();
      
      // Add VR overlay
      this._addVROverlay();
      
      console.log('[X9] Entered VR');
      if (window.GameState) window.GameState.set('CINEMATIC');
      
      return true;
    } catch(e) {
      console.error('[X9] VR entry failed:', e.message);
      return false;
    }
  },

  // ── EXIT VR ──
  exit: function() {
    if (this._session) {
      this._session.end();
    }
  },

  _onSessionEnd: function() {
    this._active = false;
    this._session = null;
    this._removeVROverlay();
    if (window.GameState) window.GameState.set('EXPLORE');
    console.log('[X9] Exited VR');
  },

  // ── CONTROLLER SETUP ──
  _setupControllers: function() {
    var self = this;
    
    for (var i = 0; i < 2; i++) {
      var controller = this._renderer.xr.getController(i);
      controller.addEventListener('selectstart', function(e) {
        // Right controller: grab objects
        if (e.target === self._controllers[1]) {
          self._tryGrabObject(e.target);
        }
      });
      controller.addEventListener('selectend', function(e) {
        self._releaseObject();
      });
      
      controller.addEventListener('squeezestart', function(e) {
        // Left controller: teleport
        if (e.target === self._controllers[0]) {
          self._teleport(self._controllers[0]);
        }
      });
      
      this._scene.add(controller);
      this._controllers.push(controller);
      
      // Add controller visual
      var grip = this._renderer.xr.getControllerGrip(i);
      grip.add(this._buildControllerModel());
      this._scene.add(grip);
    }
  },

  _buildControllerModel: function() {
    var group = new THREE.Group();
    var bodyGeo = new THREE.CylinderGeometry(0.02, 0.03, 0.15, 8);
    var bodyMat = new THREE.MeshStandardMaterial({ color: 0x7170ff, emissive: 0x7170ff, emissiveIntensity: 0.3 });
    var body = new THREE.Mesh(bodyGeo, bodyMat);
    body.rotation.x = Math.PI / 2;
    group.add(body);
    
    // Ray for teleport visualization
    var rayGeo = new THREE.CylinderGeometry(0.005, 0.005, 1, 4);
    var rayMat = new THREE.MeshBasicMaterial({ color: 0x7170ff, transparent: true, opacity: 0.5 });
    var ray = new THREE.Mesh(rayGeo, rayMat);
    ray.name = '__vr_teleport_ray__';
    ray.visible = false;
    ray.position.z = -0.5;
    ray.rotation.x = Math.PI / 2;
    group.add(ray);
    
    return group;
  },

  // ── TELEPORT ──
  _teleport: function(controller) {
    if (!this._scene || !this._camera) return;
    
    var raycaster = new THREE.Raycaster();
    var dir = new THREE.Vector3(0, -1, 0);
    dir.applyQuaternion(controller.quaternion);
    raycaster.set(controller.position, dir);
    
    var hits = raycaster.intersectObjects(this._scene.children, true);
    if (hits.length > 0) {
      var point = hits[0].point;
      // Teleport camera rig
      var rig = this._camera.parent || this._camera;
      rig.position.set(point.x, point.y + 1.6, point.z); // Eye height
      console.log('[X9] Teleported to', point.x.toFixed(1), point.y.toFixed(1), point.z.toFixed(1));
    }
  },

  // ── GRAB OBJECT ──
  _grabbedObject: null,
  
  _tryGrabObject: function(controller) {
    var raycaster = new THREE.Raycaster();
    var dir = new THREE.Vector3(0, 0, -1);
    dir.applyQuaternion(controller.quaternion);
    raycaster.set(controller.position, dir);
    
    var hits = raycaster.intersectObjects(this._scene.children, true);
    if (hits.length > 0) {
      var obj = hits[0].object;
      // Find parent that's a root scene object
      while (obj.parent && obj.parent !== this._scene) obj = obj.parent;
      
      if (obj !== this._scene && !obj.userData.isPlayer && !obj.userData.isNPC) {
        this._grabbedObject = obj;
        // Attach to controller
        controller.attach(obj);
        console.log('[X9] Grabbed:', obj.name || '(unnamed)');
      }
    }
  },

  _releaseObject: function() {
    if (this._grabbedObject) {
      this._scene.attach(this._grabbedObject);
      console.log('[X9] Released:', this._grabbedObject.name || '(unnamed)');
      this._grabbedObject = null;
    }
  },

  // ── VR OVERLAY ──
  _addVROverlay: function() {
    var overlay = document.createElement('div');
    overlay.id = 'vr-overlay';
    overlay.style.cssText = 
      'position:fixed;bottom:20px;left:50%;transform:translateX(-50%);' +
      'display:flex;gap:8px;z-index:99999;font-family:monospace;pointer-events:none;';
    overlay.innerHTML = 
      '<span style="background:rgba(8,9,10,0.8);border:1px solid rgba(113,112,255,0.3);border-radius:6px;padding:4px 10px;color:#7170ff;font-size:9px;">🥽 VR ACTIVE</span>' +
      '<span style="background:rgba(8,9,10,0.8);border:1px solid rgba(255,255,255,0.06);border-radius:6px;padding:4px 10px;color:#888;font-size:9px;">Left: Teleport</span>' +
      '<span style="background:rgba(8,9,10,0.8);border:1px solid rgba(255,255,255,0.06);border-radius:6px;padding:4px 10px;color:#888;font-size:9px;">Right: Grab</span>';
    document.body.appendChild(overlay);
  },

  _removeVROverlay: function() {
    var overlay = document.getElementById('vr-overlay');
    if (overlay) overlay.remove();
  },

  isActive: function() { return this._active; }
};

// Wire VR button in persona-card
setTimeout(function() {
  var vrBtn = document.querySelector('[data-action="vr-enter"]');
  if (vrBtn) {
    vrBtn.onclick = function() {
      if (window.VRSystem.isActive()) {
        window.VRSystem.exit();
      } else {
        window.VRSystem.enter();
        this.textContent = window.VRSystem.isActive() ? '🥽 EXIT VR' : '🥽 ENTER VR';
      }
    };
  }
}, 5000);

console.log('[X9] VRSystem module loaded');
