// ═══ DM1: MORTON SPATIAL INDEX — Dreamfield backport to scapes ═══
// O(1) neighbor lookup replacing O(n) raycaster traversal
// Encodes all scene objects into Morton (Z-order) tree
// Dreamfield substrate: diamond lattice → Morton → active nodes only

(function() {
  'use strict';

  var MortonIndex = {
    _map: null,         // Map<mortonCode, Object3D>
    _inverseMap: null,  // Map<uuid, mortonCode>
    _cellSize: 0.5,     // World units per Morton cell
    _bits: 10,          // Bits per dimension (21 max for JS safe int)
    _ready: false,

    // ═══════════════════════════════════════════
    //  BUILD — scan scene, Morton-encode every object
    // ═══════════════════════════════════════════
    build: function(scene) {
      if (!scene || typeof THREE === 'undefined') {
        setTimeout(function() { MortonIndex.build(scene); }, 500);
        return;
      }

      this._map = new Map();
      this._inverseMap = new Map();
      var self = this;
      var count = 0;

      scene.traverse(function(o) {
        if (o === scene) return;
        if (!o.isMesh && !o.isGroup && !o.isLight && !o.isSprite) return;
        if (o.userData && o.userData.managed && o.name && o.name.indexOf('__') === 0) return;

        var morton = self.worldToMorton(o.position.x, o.position.y, o.position.z);
        // Handle collisions: if cell already has an object, chain
        if (self._map.has(morton)) {
          morton = self._nextFreeMorton(morton, 0);
        }
        self._map.set(morton, o);
        self._inverseMap.set(o.uuid, morton);
        o.userData._morton = morton;
        count++;
      });

      this._ready = true;
      console.log('[DM1] Morton index built: ' + count + ' objects, cell size ' + this._cellSize + 'm');
      return count;
    },

    // ═══════════════════════════════════════════
    //  ENCODE — world position → Morton code
    // ═══════════════════════════════════════════
    worldToMorton: function(x, y, z) {
      // Quantize to grid
      var ix = Math.floor((x + 1000) / this._cellSize);
      var iy = Math.floor((y + 1000) / this._cellSize);
      var iz = Math.floor((z + 1000) / this._cellSize);
      return this._encodeMorton(ix, iy, iz);
    },

    mortonToWorld: function(morton) {
      var xyz = this._decodeMorton(morton);
      return {
        x: xyz[0] * this._cellSize - 1000,
        y: xyz[1] * this._cellSize - 1000,
        z: xyz[2] * this._cellSize - 1000
      };
    },

    // ═══════════════════════════════════════════
    //  QUERY — find all objects within radius
    // ═══════════════════════════════════════════
    findNearby: function(worldPos, radius) {
      if (!this._ready) return [];
      
      var cellsRadius = Math.ceil(radius / this._cellSize);
      var cx = Math.floor((worldPos.x + 1000) / this._cellSize);
      var cy = Math.floor((worldPos.y + 1000) / this._cellSize);
      var cz = Math.floor((worldPos.z + 1000) / this._cellSize);

      var results = [];
      for (var dx = -cellsRadius; dx <= cellsRadius; dx++) {
        for (var dy = -cellsRadius; dy <= cellsRadius; dy++) {
          for (var dz = -cellsRadius; dz <= cellsRadius; dz++) {
            var morton = this._encodeMorton(cx + dx, cy + dy, cz + dz);
            var obj = this._map.get(morton);
            if (obj) {
              var d2 = (obj.position.x - worldPos.x)**2 + (obj.position.y - worldPos.y)**2 + (obj.position.z - worldPos.z)**2;
              if (d2 <= radius * radius) {
                results.push({ object: obj, distance: Math.sqrt(d2), morton: morton });
              }
            }
          }
        }
      }

      results.sort(function(a, b) { return a.distance - b.distance; });
      return results;
    },

    // ═══════════════════════════════════════════
    //  NEIGHBORS — get Morton neighborhood of object
    // ═══════════════════════════════════════════
    getNeighbors: function(obj, radius) {
      var morton = this._inverseMap.get(obj.uuid);
      if (!morton) return [];
      
      var xyz = this._decodeMorton(morton);
      var cellsR = Math.ceil(radius / this._cellSize);
      var neighbors = [];

      for (var dx = -cellsR; dx <= cellsR; dx++) {
        for (var dy = -cellsR; dy <= cellsR; dy++) {
          for (var dz = -cellsR; dz <= cellsR; dz++) {
            if (dx === 0 && dy === 0 && dz === 0) continue;
            var nm = this._encodeMorton(xyz[0] + dx, xyz[1] + dy, xyz[2] + dz);
            var neighbor = this._map.get(nm);
            if (neighbor) neighbors.push({ object: neighbor, morton: nm, dx: dx, dy: dy, dz: dz });
          }
        }
      }
      return neighbors;
    },

    // ═══════════════════════════════════════════
    //  AWARENESS FIELD — propagate awareness through Morton
    // ═══════════════════════════════════════════
    propagateAwareness: function(sourceObj, awarenessValue, radius) {
      var nearby = this.findNearby(sourceObj.position, radius);
      nearby.forEach(function(n) {
        if (n.object.userData) {
          var falloff = 1 - (n.distance / radius);
          n.object.userData.awareness = Math.min(1, (n.object.userData.awareness || 0) + awarenessValue * falloff);
          n.object.userData.lastAwarenessUpdate = performance.now();
        }
      });
    },

    // ═══════════════════════════════════════════
    //  DECAY — dim unobserved nodes (Mirror Law)
    // ═══════════════════════════════════════════
    decayUnobserved: function(currentTime, decayTime) {
      if (!this._ready) return;
      var decayed = 0;
      this._map.forEach(function(obj, morton) {
        if (obj.userData && obj.userData.awareness && obj.userData.awareness > 0.01) {
          var elapsed = currentTime - (obj.userData.lastAwarenessUpdate || 0);
          if (elapsed > (decayTime || 30000)) {
            obj.userData.awareness *= 0.99;
            if (obj.userData.awareness < 0.01) obj.userData.awareness = 0;
            decayed++;
          }
        }
      });
      return decayed;
    },

    // ═══════════════════════════════════════════
    //  ACTIVE NODES — get all nodes with awareness > threshold
    // ═══════════════════════════════════════════
    getActiveNodes: function(threshold) {
      threshold = threshold || 0.01;
      var active = [];
      this._map.forEach(function(obj, morton) {
        var awareness = (obj.userData && obj.userData.awareness) || 0;
        if (awareness > threshold || obj.visible) {
          active.push({ object: obj, morton: morton, awareness: awareness });
        }
      });
      return active;
    },

    // ═══════════════════════════════════════════
    //  STATS
    // ═══════════════════════════════════════════
    getStats: function() {
      return {
        total: this._map ? this._map.size : 0,
        cellSize: this._cellSize,
        ready: this._ready,
        activeNodes: this._ready ? this.getActiveNodes().length : 0
      };
    },

    // ═══════════════════════════════════════════
    //  MORTON ENCODING (Z-order curve)
    // ═══════════════════════════════════════════
    _encodeMorton: function(x, y, z) {
      var morton = 0;
      for (var i = 0; i < this._bits; i++) {
        morton |= ((x >> i) & 1) << (3 * i);
        morton |= ((y >> i) & 1) << (3 * i + 1);
        morton |= ((z >> i) & 1) << (3 * i + 2);
      }
      return morton;
    },

    _decodeMorton: function(morton) {
      var x = 0, y = 0, z = 0;
      for (var i = 0; i < this._bits; i++) {
        x |= ((morton >> (3 * i)) & 1) << i;
        y |= ((morton >> (3 * i + 1)) & 1) << i;
        z |= ((morton >> (3 * i + 2)) & 1) << i;
      }
      return [x, y, z];
    },

    _nextFreeMorton: function(morton, depth) {
      return morton + depth + 1;
    }
  };

  // ═══════════════════════════════════════════
  //  REPLACE RAYCASTER WITH MORTON
  // ═══════════════════════════════════════════
  function upgradeRaycaster() {
    // Patch the RayEngine (from raytrace-interact.js) to use Morton
    var origCast = null;
    if (window.RayEngine && window.RayEngine.cast) {
      origCast = window.RayEngine.cast;
      window.RayEngine._originalCast = origCast;

      window.RayEngine.cast = function(origin, direction) {
        if (!MortonIndex._ready) return origCast.call(window.RayEngine, origin, direction);

        // Morton-accelerated: find objects near the ray using Morton index
        var hits = [];
        var maxDist = 100;
        var steps = Math.ceil(maxDist / MortonIndex._cellSize);

        for (var i = 0; i < steps; i++) {
          var point = new THREE.Vector3().copy(origin).add(direction.clone().multiplyScalar(i * MortonIndex._cellSize));
          var nearby = MortonIndex.findNearby(point, MortonIndex._cellSize);
          
          nearby.forEach(function(n) {
            if (n.object.isMesh && !hits.find(function(h){return h.object===n.object;})) {
              var raycaster = new THREE.Raycaster();
              raycaster.set(origin, direction);
              var intersects = raycaster.intersectObject(n.object, true);
              if (intersects.length > 0) {
                hits.push(intersects[0]);
              }
            }
          });
          if (hits.length > 0) break; // Found hit — stop
        }

        if (hits.length > 0) {
          // Return the closest hit (format from original cast)
          var hit = hits[0];
          return {
            object: hit.object,
            point: hit.point.clone(),
            distance: hit.distance,
            category: 'object',
            name: hit.object.name || 'object',
            uuid: hit.object.uuid
          };
        }
        return null;
      };

      console.log('[DM1] Raycaster upgraded to Morton-accelerated');
    }
  }

  // ═══════════════════════════════════════════
  //  BUTTON
  // ═══════════════════════════════════════════
  function addMortonButton() {
    if (document.getElementById('morton-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'morton-btn';
    btn.textContent = '🔢 Morton';
    btn.style.cssText = 
      'position:fixed;top:290px;right:12px;background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var stats = MortonIndex.getStats();
      alert('🔢 MORTON INDEX\n\nObjects: ' + stats.total + '\nCell size: ' + stats.cellSize + 'm\nActive: ' + stats.activeNodes + '\nReady: ' + (stats.ready ? 'YES' : 'NO') + '\n\nfindNearby(pos, radius) — O(k)\npropagateAwareness(obj, val, r)\ndecayUnobserved(time, decay)');
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  AUTO-REBUILD on scene changes
  // ═══════════════════════════════════════════
  var _lastBuild = 0;
  setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && MortonIndex._ready && Date.now() - _lastBuild > 10000) {
      // Auto-rebuild every 10s if scene changed
      var currentCount = MortonIndex._map ? MortonIndex._map.size : 0;
      var sceneCount = 0;
      builderScene.traverse(function(o){sceneCount++;});
      if (Math.abs(sceneCount - currentCount) > 10) {
        _lastBuild = Date.now();
        MortonIndex.build(builderScene);
        if (window.TaskBar) window.TaskBar.done('Morton rebuilt: ' + sceneCount + ' nodes');
      }
    }
  }, 10000);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initInterval = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initInterval);
      var count = MortonIndex.build(builderScene);
      upgradeRaycaster();
      addMortonButton();
      console.log('[DM1] Dreamfield Morton substrate active — ' + count + ' nodes');
    }
  }, 500);

  window.MortonIndex = MortonIndex;
})();
