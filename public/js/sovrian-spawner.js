// ═══ X10: SOVRIAN NPC SPAWNER — 4 NPCs in-scene with patrol + dialogue ═══
// Deployed: Ultrawork Rush, Phase X10
// Depends on: sovrian-npcs.js, navmesh-pathfinder.js, npc-bots.js

(function() {
  'use strict';

  window.SovrianSpawner = {
    _spawned: {},
    _patrolIntervals: {},
    _dialogueTimers: {},
    _initialized: false,

    // ── SPAWN ALL 4 NPCs ──
    spawnAll: function(scene) {
      if (this._initialized) return;
      if (!scene || typeof THREE === 'undefined') {
        setTimeout(function() { window.SovrianSpawner.spawnAll(scene); }, 1000);
        return;
      }

      var ids = window.SovrianNPCs ? window.SovrianNPCs.getAllIds() : [];
      if (ids.length === 0) {
        console.warn('[X10] No Sovrian NPC profiles found');
        return;
      }

      var self = this;
      ids.forEach(function(id) {
        try {
          var group = window.SovrianNPCs.spawnInScene(id, scene);
          if (group) {
            self._spawned[id] = group;
            self._startPatrol(id, group);
            self._startDialogue(id, group);
          }
        } catch(e) {
          console.warn('[X10] Failed to spawn', id, e.message);
        }
      });

      this._initialized = true;
      
      // Register with game loop
      if (window.GameLoop) {
        window.GameLoop.register('SovrianNPCs', function(dt, tick) {
          self._updateAll(dt, tick);
        });
      }

      // Register with NavmeshBaker
      if (window.NavmeshBaker && window.NavmeshBaker.bake && window.NavmeshBaker._walkableTiles.size === 0) {
        setTimeout(function() { window.NavmeshBaker.bake(scene); }, 2000);
      }

      console.log('[X10] All 4 Sovrian NPCs spawned:', Object.keys(this._spawned).join(', '));
    },

    // ── PATROL BEHAVIOR ──
    _startPatrol: function(id, group) {
      var profile = window.SovrianNPCs.profiles[id];
      if (!profile) return;
      
      var self = this;
      var waypointIndex = 0;
      var targetPos = null;
      var pathQueue = [];

      // Generate patrol waypoints around home
      var waypoints = this._generateWaypoints(profile.homeLocation, profile.patrolRadius, 5);

      this._patrolIntervals[id] = setInterval(function() {
        if (!group || !group.parent) return;

        if (pathQueue.length === 0) {
          // Pick next waypoint
          targetPos = waypoints[waypointIndex % waypoints.length];
          waypointIndex++;

          // Pathfind if navmesh exists
          if (window.Pathfinder && window.NavmeshBaker._walkableTiles.size > 0) {
            pathQueue = window.Pathfinder.findPath(
              group.position.x, group.position.z,
              targetPos.x, targetPos.z
            );
          } else {
            pathQueue = [targetPos];
          }
        }

        // Move toward next path point
        if (pathQueue.length > 0) {
          var next = pathQueue[0];
          var dx = next.x - group.position.x;
          var dz = next.z - group.position.z;
          var dist = Math.sqrt(dx * dx + dz * dz);
          
          if (dist < 0.3) {
            pathQueue.shift();
          } else {
            var speed = profile.speed * 0.016; // per frame at ~60fps
            group.position.x += (dx / dist) * speed * 3;
            group.position.z += (dz / dist) * speed * 3;
            // Face movement direction
            group.rotation.y = Math.atan2(dx, dz);
          }
        }

        // Bob animation
        group.children.forEach(function(child) {
          if (child.isMesh && child.geometry && child.geometry.type === 'SphereGeometry') {
            child.position.y = profile.visual.height * 0.65 + Math.sin(Date.now() * 0.005) * 0.02;
          }
        });

      }, 50); // 20fps patrol update
    },

    _generateWaypoints: function(home, radius, count) {
      var points = [];
      for (var i = 0; i < count; i++) {
        var angle = (i / count) * Math.PI * 2 + Math.random() * 0.5;
        var r = radius * (0.3 + Math.random() * 0.7);
        points.push({
          x: home.x + Math.cos(angle) * r,
          z: home.z + Math.sin(angle) * r
        });
      }
      return points;
    },

    // ── DIALOGUE SYSTEM ──
    _startDialogue: function(id, group) {
      var self = this;
      this._dialogueTimers[id] = setInterval(function() {
        if (!group || !group.parent) return;
        
        // Check if player is near
        var playerNear = false;
        if (typeof builderScene !== 'undefined' && builderScene) {
          builderScene.traverse(function(o) {
            if (o.userData && o.userData.isPlayer) {
              var dist = group.position.distanceTo(o.position);
              if (dist < 3) playerNear = true;
            }
          });
        }

        var type = playerNear ? 'greet' : (Math.random() < 0.3 ? 'idle' : null);
        if (!type) return;

        var line = window.SovrianNPCs.getDialogue(id, type);
        self._showSpeechBubble(group, line);

      }, 8000 + Math.random() * 12000); // Every 8-20 seconds
    },

    _showSpeechBubble: function(group, text) {
      // Remove old bubble
      var oldBubble = group.userData._speechBubble;
      if (oldBubble && oldBubble.parentNode) oldBubble.remove();

      var bubble = document.createElement('div');
      bubble.style.cssText = 
        'position:fixed;pointer-events:none;background:rgba(8,9,10,0.92);' +
        'border:1px solid #d4af37;border-radius:8px;padding:6px 10px;' +
        'color:#f7f8f8;font-size:10px;font-family:monospace;max-width:200px;' +
        'z-index:99995;transition:opacity 0.3s;opacity:0;' +
        'box-shadow:0 2px 12px rgba(0,0,0,0.5);';
      bubble.textContent = text;
      document.body.appendChild(bubble);

      // Position via screen projection
      var updatePos = function() {
        if (!group || !group.parent) { bubble.remove(); return; }
        var pos = new THREE.Vector3();
        group.getWorldPosition(pos);
        pos.y += 2.5; // Above head
        
        var cam = window.camera || window.builderCamera;
        if (!cam) return;
        pos.project(cam);
        
        bubble.style.left = ((pos.x * 0.5 + 0.5) * window.innerWidth) + 'px';
        bubble.style.top = ((-pos.y * 0.5 + 0.5) * window.innerHeight - 40) + 'px';
      };

      updatePos();
      bubble.style.opacity = '1';
      
      group.userData._speechBubble = bubble;
      
      // Fade out after 4s
      var posInterval = setInterval(updatePos, 100);
      setTimeout(function() {
        clearInterval(posInterval);
        if (bubble.parentNode) {
          bubble.style.opacity = '0';
          setTimeout(function() { if (bubble.parentNode) bubble.remove(); }, 300);
        }
      }, 4000);
    },

    // ── UPDATE LOOP ──
    _updateAll: function(dt, tick) {
      // Periodic health check
      if (tick % 300 === 0) { // Every 5 seconds
        var self = this;
        Object.keys(this._spawned).forEach(function(id) {
          var group = self._spawned[id];
          if (!group || !group.parent) {
            console.warn('[X10] NPC despawned:', id);
            delete self._spawned[id];
          }
        });
      }
    },

    // ── CLEANUP ──
    destroy: function() {
      var self = this;
      Object.keys(this._patrolIntervals).forEach(function(id) {
        clearInterval(self._patrolIntervals[id]);
      });
      Object.keys(this._dialogueTimers).forEach(function(id) {
        clearInterval(self._dialogueTimers[id]);
      });
      Object.keys(this._spawned).forEach(function(id) {
        var group = self._spawned[id];
        if (group && group.parent) {
          group.parent.remove(group);
        }
      });
      this._spawned = {};
      this._patrolIntervals = {};
      this._dialogueTimers = {};
      this._initialized = false;
      console.log('[X10] Sovrian NPCs destroyed');
    }
  };

  // ── AUTO-SPAWN when scene is ready ──
  var spawnCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      if (window.SovrianNPCs && window.SovrianNPCs.getAllIds().length > 0) {
        clearInterval(spawnCheck);
        setTimeout(function() {
          window.SovrianSpawner.spawnAll(builderScene);
        }, 2000);
      }
    }
  }, 1000);

  console.log('[X10] SovrianSpawner module loaded');
})();
