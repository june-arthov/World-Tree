// ═══ X11: RAPIER PHYSICS — gravity, collision, NPC body collision ═══
// Deployed: Phase X11
// Uses Rapier WASM via CDN (rapier.rs)

window.PhysicsEngine = {
  _world: null,
  _bodies: {},
  _initialized: false,
  _gravity: -9.81,

  init: async function(scene) {
    if (this._initialized) return;
    if (typeof RAPIER === 'undefined') {
      console.warn('[X11] Rapier not loaded yet. Add CDN: @dimforge/rapier3d-compat');
      // Fallback: simple gravity + AABB collision
      this._initFallback(scene);
      return;
    }

    try {
      await RAPIER.init();
      this._world = new RAPIER.World({ x: 0, y: this._gravity, z: 0 });
      this._initialized = true;
      console.log('[X11] Rapier physics world initialized');
      
      // Add floor collider
      var floorDesc = RAPIER.ColliderDesc.cuboid(50, 0.1, 50);
      floorDesc.setTranslation(0, 0, 0);
      this._world.createCollider(floorDesc);

      this._scene = scene;
    } catch(e) {
      console.warn('[X11] Rapier init failed, using fallback:', e.message);
      this._initFallback(scene);
    }
  },

  _initFallback: function(scene) {
    this._scene = scene;
    this._initialized = true;
    this._bodies = {};
    console.log('[X11] Fallback physics active — simple AABB + gravity');
  },

  // ── ADD BODY ──
  addBody: function(id, mesh, opts) {
    opts = opts || {};
    if (!this._initialized) return null;

    // Get world position
    var pos = new THREE.Vector3();
    mesh.getWorldPosition(pos);

    var body = {
      id: id,
      mesh: mesh,
      velocity: { x: 0, y: 0, z: 0 },
      mass: opts.mass || 1,
      radius: opts.radius || 0.3,
      grounded: false,
      collider: opts.collider || 'sphere',
      size: opts.size || { x: 1, y: 1, z: 1 }
    };

    if (this._world && typeof RAPIER !== 'undefined') {
      // Rapier rigid body
      var rbDesc = RAPIER.RigidBodyDesc.dynamic();
      rbDesc.setTranslation(pos.x, pos.y, pos.z);
      var rb = this._world.createRigidBody(rbDesc);
      
      var colliderDesc;
      if (body.collider === 'sphere') {
        colliderDesc = RAPIER.ColliderDesc.ball(body.radius);
      } else {
        colliderDesc = RAPIER.ColliderDesc.cuboid(body.size.x / 2, body.size.y / 2, body.size.z / 2);
      }
      this._world.createCollider(colliderDesc, rb);
      
      body._rb = rb;
    }

    this._bodies[id] = body;
    return body;
  },

  // ── REMOVE BODY ──
  removeBody: function(id) {
    if (this._bodies[id] && this._bodies[id]._rb) {
      this._world.removeRigidBody(this._bodies[id]._rb);
    }
    delete this._bodies[id];
  },

  // ── STEP ──
  step: function(dt) {
    if (!this._initialized) return;
    dt = Math.min(dt || 0.016, 0.05);

    if (this._world && typeof RAPIER !== 'undefined') {
      this._world.step();
    }

    var self = this;
    Object.keys(this._bodies).forEach(function(id) {
      var body = self._bodies[id];
      if (!body || !body.mesh) return;

      if (body._rb) {
        // Read Rapier position
        var pos = body._rb.translation();
        body.mesh.position.set(pos.x, pos.y, pos.z);
        var rot = body._rb.rotation();
        body.mesh.quaternion.set(rot.x, rot.y, rot.z, rot.w);
      } else {
        // Fallback: simple gravity + ground collision
        body.velocity.y += self._gravity * dt;

        // Ground collision
        var y = body.mesh.position.y;
        var groundY = body.radius || 0.3;
        if (y + body.velocity.y * dt <= groundY) {
          body.mesh.position.y = groundY;
          body.velocity.y = 0;
          body.grounded = true;
        } else {
          body.grounded = false;
        }

        body.mesh.position.y += body.velocity.y * dt;
      }

      // NPC collision (AABB sweep)
      Object.keys(self._bodies).forEach(function(otherId) {
        if (otherId === id) return;
        var other = self._bodies[otherId];
        if (!other || !other.mesh) return;
        
        var dx = body.mesh.position.x - other.mesh.position.x;
        var dz = body.mesh.position.z - other.mesh.position.z;
        var dist = Math.sqrt(dx * dx + dz * dz);
        var minDist = (body.radius + other.radius);
        
        if (dist < minDist && dist > 0.001) {
          var nx = dx / dist;
          var nz = dz / dist;
          var overlap = minDist - dist;
          body.mesh.position.x += nx * overlap * 0.5;
          body.mesh.position.z += nz * overlap * 0.5;
          other.mesh.position.x -= nx * overlap * 0.5;
          other.mesh.position.z -= nz * overlap * 0.5;
        }
      });
    });
  },

  // ── RAYCAST ──
  raycast: function(origin, direction, maxDist) {
    maxDist = maxDist || 100;
    if (this._world && typeof RAPIER !== 'undefined') {
      var ray = new RAPIER.Ray(origin, direction);
      var hit = this._world.castRay(ray, maxDist, true);
      if (hit) {
        return { point: hit.point(), normal: hit.normal(), distance: hit.toi };
      }
    }
    return null;
  },

  // ── GET BODY ──
  getBody: function(id) {
    return this._bodies[id] || null;
  },

  // ── APPLY FORCE ──
  applyForce: function(id, fx, fy, fz) {
    var body = this._bodies[id];
    if (!body) return;
    if (body._rb) {
      body._rb.applyImpulse({ x: fx, y: fy, z: fz }, true);
    } else {
      body.velocity.x += fx / body.mass;
      body.velocity.y += fy / body.mass;
      body.velocity.z += fz / body.mass;
    }
  }
};

// Register with game loop
setTimeout(function() {
  if (window.GameLoop) {
    window.GameLoop.register('Physics', function(dt) {
      window.PhysicsEngine.step(dt);
    });
  }
  // Auto-init with scene
  if (typeof builderScene !== 'undefined' && builderScene) {
    window.PhysicsEngine.init(builderScene);
  }
}, 5000);

// Try loading Rapier CDN
(function() {
  var script = document.createElement('script');
  script.src = 'https://cdn.jsdelivr.net/npm/@dimforge/rapier3d-compat@0.13.1/rapier.es.js';
  script.type = 'module';
  script.onload = function() { console.log('[X11] Rapier CDN loaded'); };
  script.onerror = function() { console.log('[X11] Rapier CDN unavailable — using fallback'); };
  document.head.appendChild(script);
})();

console.log('[X11] PhysicsEngine module loaded');
