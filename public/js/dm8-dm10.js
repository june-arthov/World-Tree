// ═══ DM8-DM10: MIRROR LAW + DREAMFIELD SCAPE + UNIFIED LATTICE ═══
// DM8: Mirror Law — observation writes back into field, post-FX adapts
// DM9: Dreamfield scape — dedicated scape for pure Gaussian rendering
// DM10: Unified lattice — all scapes = regions in one Morton space

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  DM8: MIRROR LAW
  // ═══════════════════════════════════════════
  var MirrorLaw = {
    _active: true,
    _observationMap: {},  // { uuid: timesObserved }
    _decayRate: 0.001,
    _boostRate: 0.01,

    // Called every frame: camera frustum → increase awareness of observed nodes
    observe: function(camera) {
      if (!this._active || !camera || !MortonIndex._ready) return;

      // Find all Morton nodes in camera frustum
      var dir = new THREE.Vector3(0, 0, -1);
      if (camera.quaternion) dir.applyQuaternion(camera.quaternion);

      for (var d = 1; d < 30; d++) {
        var point = camera.position.clone().add(dir.clone().multiplyScalar(d * 0.3));
        var nearby = MortonIndex.findNearby(point, 0.5);
        nearby.forEach(function(n) {
          var uuid = n.object.uuid;
          this._observationMap[uuid] = (this._observationMap[uuid] || 0) + 1;
          
          // Boost awareness
          if (n.object.userData) {
            n.object.userData.awareness = Math.min(1, (n.object.userData.awareness || 0) + this._boostRate);
            n.object.userData.lastAwarenessUpdate = performance.now();
            n.object.userData.timesObserved = (n.object.userData.timesObserved || 0) + 1;
          }
        }.bind(this));
      }
    },

    // Unobserved nodes decay
    decay: function() {
      if (!this._active || !MortonIndex._ready) return;
      var now = performance.now();
      var decayed = 0;

      MortonIndex._map.forEach(function(obj) {
        if (!obj.userData) return;
        var elapsed = now - (obj.userData.lastAwarenessUpdate || 0);
        if (elapsed > 5000 && (obj.userData.awareness || 0) > 0.01) {
          obj.userData.awareness *= (1 - this._decayRate * (elapsed / 1000));
          if (obj.userData.awareness < 0.001) obj.userData.awareness = 0;
          decayed++;
        }
      }.bind(this));

      return decayed;
    },

    // Post-processing adaptation: awareness affects ambient
    getAmbientModifier: function() {
      var totalAwareness = 0, count = 0;
      if (!MortonIndex._ready) return 1.0;
      MortonIndex._map.forEach(function(obj) {
        var a = (obj.userData && obj.userData.awareness) || 0;
        if (a > 0.01) { totalAwareness += a; count++; }
      });
      return count > 0 ? totalAwareness / count : 0.3;
    },

    getStats: function() {
      return {
        active: this._active,
        observedNodes: Object.keys(this._observationMap).length,
        totalObservations: Object.values(this._observationMap).reduce(function(a,b){return a+b;},0)
      };
    }
  };

  // ═══════════════════════════════════════════
  //  DM9: DREAMFIELD SCAPE — dedicated pure-Gaussian scape
  // ═══════════════════════════════════════════
  var DreamfieldScape = {
    _scapeId: 'dreamfield',
    _nodeCount: 500,
    _nodes: [],
    _visGroup: null,
    _initialized: false,

    init: function(scene) {
      if (!scene || this._initialized) return;
      if (typeof THREE === 'undefined') { setTimeout(function(){DreamfieldScape.init(scene);},500); return; }

      // Create a visual group for Dreamfield nodes
      this._visGroup = new THREE.Group();
      this._visGroup.name = 'Dreamfield Lattice';
      this._visGroup.userData = { isDreamfield: true };

      // Generate diamond lattice nodes as point cloud
      var positions = [];
      var colors = [];
      var cellSize = 2.0;
      var extent = 8;
      
      for (var x = -extent; x <= extent; x++) {
        for (var y = -extent; y <= extent; y++) {
          for (var z = -extent; z <= extent; z++) {
            if (this._nodes.length >= this._nodeCount) break;
            
            // Diamond lattice: two interpenetrating FCC lattices
            var sublattice = (x + y + z) % 2;
            var offset = sublattice === 0 ? 0 : 0.25 * cellSize;
            
            var worldX = x * cellSize + offset;
            var worldY = y * cellSize + offset;
            var worldZ = z * cellSize + offset;

            positions.push(worldX, worldY, worldZ);
            
            // Color by z-coordinate (height)
            var r = 0.2 + (z + extent) / (extent * 2) * 0.6;
            var g = 0.1 + 0.2;
            var b = 0.4 + 0.4;
            colors.push(r, g, b);

            this._nodes.push({
              x: worldX, y: worldY, z: worldZ,
              awareness: Math.random() * 0.3,
              phase: Math.random() * Math.PI * 2
            });
          }
        }
      }

      var geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));

      var mat = new THREE.PointsMaterial({
        size: 0.15,
        vertexColors: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        transparent: true,
        opacity: 0.8
      });

      var pointCloud = new THREE.Points(geo, mat);
      pointCloud.name = 'Dreamfield Nodes';
      this._visGroup.add(pointCloud);

      // Add portal to Dreamfield scape
      if (typeof window.SpawnPortal !== 'undefined') {
        window.SpawnPortal(new THREE.Vector3(8, 1.5, 0), 'dreamfield', 0xb388ff);
      }

      scene.add(this._visGroup);
      this._initialized = true;

      console.log('[DM9] Dreamfield scape: ' + this._nodes.length + ' lattice nodes generated');
    },

    update: function(dt) {
      if (!this._visGroup) return;
      
      // Nodes pulse with awareness
      this._visGroup.children.forEach(function(child) {
        if (child.isPoints) {
          child.rotation.y += 0.001;
          // Pulse opacity with time
          child.material.opacity = 0.5 + Math.sin(performance.now() * 0.001) * 0.3;
        }
      });

      // Mirror Law: what camera observes, awakens
      var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
      if (cam && this._visGroup) {
        this._nodes.forEach(function(node, i) {
          var dist = cam.position.distanceTo(new THREE.Vector3(node.x, node.y, node.z));
          if (dist < 4) {
            node.awareness = Math.min(1, node.awareness + 0.01);
          } else {
            node.awareness *= 0.999;
          }
        });
      }
    },

    getStats: function() {
      return {
        nodes: this._nodes.length,
        initialized: this._initialized,
        avgAwareness: this._nodes.reduce(function(s,n){return s+n.awareness;},0) / this._nodes.length
      };
    }
  };

  // ═══════════════════════════════════════════
  //  DM10: UNIFIED LATTICE
  // ═══════════════════════════════════════════
  var UnifiedLattice = {
    _regions: {}, // { scapeId: { mortonPrefix, bounds, nodes } }

    // Register a scape as a region in the unified lattice
    register: function(scapeId, bounds) {
      this._regions[scapeId] = {
        id: scapeId,
        bounds: bounds || { minX:-10, maxX:10, minZ:-10, maxZ:10 },
        mortonPrefix: this._hash(scapeId) % 1000,
        registered: new Date().toISOString()
      };
      
      console.log('[DM10] Region registered:', scapeId, '→ prefix', this._regions[scapeId].mortonPrefix);
    },

    // Which scape does a world position belong to?
    resolve: function(worldPos) {
      for (var key in this._regions) {
        var region = this._regions[key];
        if (worldPos.x >= region.bounds.minX && worldPos.x <= region.bounds.maxX &&
            worldPos.z >= region.bounds.minZ && worldPos.z <= region.bounds.maxZ) {
          return key;
        }
      }
      return 'unknown';
    },

    // Global Morton: scape prefix + local Morton
    globalMorton: function(scapeId, localMorton) {
      var region = this._regions[scapeId];
      if (!region) return localMorton;
      return (region.mortonPrefix * 1000000) + localMorton;
    },

    getRegions: function() { return this._regions; },

    _hash: function(str) {
      var h = 0;
      for (var i = 0; i < str.length; i++) { h = ((h << 5) - h) + str.charCodeAt(i); h |= 0; }
      return Math.abs(h);
    }
  };

  // ═══════════════════════════════════════════
  //  DREAMFIELD SCAPE BUTTON
  // ═══════════════════════════════════════════
  function addDreamfieldButton() {
    if (document.getElementById('dreamfield-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'dreamfield-btn';
    btn.textContent = '🌌 DF';
    btn.style.cssText = 
      'position:fixed;top:330px;right:12px;width:36px;height:36px;border-radius:50%;padding:0;' +
      'background:rgba(176,136,255,0.1);border:1px solid rgba(176,136,255,0.3);color:#b388ff;cursor:pointer;z-index:99996;' +
      'font-size:14px;display:flex;align-items:center;justify-content:center;' +
      'animation:dfPulse 3s ease infinite;';
    btn.onclick = function() {
      var stats = DreamfieldScape.getStats();
      var mirror = MirrorLaw.getStats();
      var regions = Object.keys(UnifiedLattice._regions).length;
      alert('🌌 DREAMFIELD\n\nMirror Law: ' + mirror.observedNodes + ' nodes observed\nDreamfield nodes: ' + stats.nodes + '\nRegions: ' + regions + '\n\n"Paint the matrix awake."');
    };
    document.body.appendChild(btn);

    if (!document.getElementById('df-pulse-css')) {
      var css = document.createElement('style');
      css.id = 'df-pulse-css';
      css.textContent = '@keyframes dfPulse{0%,100%{box-shadow:0 0 8px rgba(176,136,255,0.2)}50%{box-shadow:0 0 20px rgba(176,136,255,0.5),0 0 40px rgba(176,136,255,0.2)}}';
      document.head.appendChild(css);
    }
  }

  // ═══════════════════════════════════════════
  //  RENDER LOOP
  // ═══════════════════════════════════════════
  setInterval(function() {
    var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
    MirrorLaw.observe(cam);
    MirrorLaw.decay();
    DreamfieldScape.update(0.1);
  }, 500);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  // Register sovrians-box as first region
  UnifiedLattice.register('sovrians-box', { minX:-15, maxX:15, minZ:-15, maxZ:15 });

  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      DreamfieldScape.init(builderScene);
      addDreamfieldButton();
    }
  }, 500);

  window.MirrorLaw = MirrorLaw;
  window.DreamfieldScape = DreamfieldScape;
  window.UnifiedLattice = UnifiedLattice;
  console.log('[DM8-DM10] Mirror Law + Dreamfield Scape + Unified Lattice loaded');
  console.log('  "That which is observed, awakens."');
})();
