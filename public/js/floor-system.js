// ═══ FLOOR SYSTEM — Unified horizontal ground management ═══
// Encapsulates ALL floor/ground/grid objects into one managed system
// Physics collision plane, visual floor, grid overlay, walkable surface

(function() {
  'use strict';

  var FloorSystem = {
    _visualFloor: null,     // The visible floor mesh
    _grid: null,            // THREE.GridHelper
    _physicsFloor: null,    // Rapier collider ref
    _walkableTagged: [],    // Objects tagged as walkable surfaces
    _settings: {
      visible: true,
      gridVisible: false,
      floorSize: 60,
      floorColor: '#1a1a2e',
      floorOpacity: 1.0,
      gridSize: 60,
      gridDivisions: 60,
      gridColor: '#333355',
      gridCenterline: '#7170ff',
      yPosition: 0,
      physicsEnabled: true,
      reflection: false,
    },

    // ═══════════════════════════════════════════
    //  INIT — scan + replace + build
    // ═══════════════════════════════════════════
    init: function(scene) {
      if (!scene || typeof THREE === 'undefined') {
        setTimeout(function() { FloorSystem.init(scene); }, 500);
        return;
      }

      this._scene = scene;
      this._loadSettings();
      
      // 1. Remove ALL existing floor/grid/ground objects
      this._cleanupExistingFloors();
      
      // 2. Build unified floor
      this._buildVisualFloor();
      this._buildGrid();
      this._setupPhysics();

      // 3. Tag existing large horizontal meshes as walkable
      this._scanForWalkable();

      console.log('[Floor] System initialized — size:', this._settings.floorSize + 'm');
    },

    // ═══════════════════════════════════════════
    //  CLEANUP — nuke all existing ground objects
    // ═══════════════════════════════════════════
    _cleanupExistingFloors: function() {
      if (!this._scene) return;
      var toRemove = [];
      var self = this;
      
      this._scene.traverse(function(o) {
        if (o === self._scene) return;
        
        var name = (o.name || '').toLowerCase();
        var isFloor = name.indexOf('floor') >= 0 || name.indexOf('ground') >= 0 ||
                      name.indexOf('plane') >= 0 || name.indexOf('grid') >= 0;
        var isGrid = o instanceof THREE.GridHelper || o instanceof THREE.PolarGridHelper;
        var isLargePlane = o.isMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && 
                           o.position.y < 0.5 && o.scale.x > 5;
        var isTagged = o.userData && (o.userData.isDefaultFloor || o.userData.isEnvironmentDefault || o.userData.isGrid);
        var isBrownFloor = o.isMesh && o.material && o.material.color && 
                           o.material.color.getHex() >= 0x6B5000 && o.material.color.getHex() <= 0xC4A060;

        if (isFloor || isGrid || isLargePlane || isTagged || isBrownFloor) {
          toRemove.push(o);
        }
      });

      toRemove.forEach(function(o) {
        if (o.parent) o.parent.remove(o);
        if (o.geometry) o.geometry.dispose();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach(function(m){m.dispose();});
          else o.material.dispose();
        }
      });

      if (toRemove.length > 0) console.log('[Floor] Cleaned up', toRemove.length, 'existing floor/grid objects');
    },

    // ═══════════════════════════════════════════
    //  BUILD VISUAL FLOOR
    // ═══════════════════════════════════════════
    _buildVisualFloor: function() {
      if (!this._scene) return;
      var s = this._settings;

      // Remove old
      if (this._visualFloor) {
        this._scene.remove(this._visualFloor);
        this._visualFloor.geometry.dispose();
        this._visualFloor.material.dispose();
      }

      var geo = new THREE.PlaneGeometry(s.floorSize, s.floorSize);
      geo.rotateX(-Math.PI / 2);
      
      var mat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(s.floorColor),
        roughness: 0.9,
        metalness: 0.0,
        transparent: s.floorOpacity < 1,
        opacity: s.floorOpacity,
        depthWrite: true,
        side: THREE.DoubleSide
      });

      this._visualFloor = new THREE.Mesh(geo, mat);
      this._visualFloor.name = '__floor_system__';
      this._visualFloor.position.y = s.yPosition;
      this._visualFloor.receiveShadow = true;
      this._visualFloor.userData = { isFloor: true, isWalkable: true, managed: true };
      this._visualFloor.visible = s.visible;

      this._scene.add(this._visualFloor);
    },

    // ═══════════════════════════════════════════
    //  BUILD GRID
    // ═══════════════════════════════════════════
    _buildGrid: function() {
      if (!this._scene) return;
      var s = this._settings;

      if (this._grid) {
        this._scene.remove(this._grid);
        this._grid.geometry.dispose();
        this._grid.material.dispose();
      }

      this._grid = new THREE.GridHelper(s.gridSize, s.gridDivisions, 
        new THREE.Color(s.gridCenterline), new THREE.Color(s.gridColor));
      this._grid.name = '__grid_system__';
      this._grid.position.y = s.yPosition + 0.01;
      this._grid.visible = s.gridVisible;
      this._grid.userData = { isGrid: true, managed: true };

      this._scene.add(this._grid);
    },

    // ═══════════════════════════════════════════
    //  PHYSICS
    // ═══════════════════════════════════════════
    _setupPhysics: function() {
      if (!this._settings.physicsEnabled) return;
      
      // Register with PhysicsEngine if available
      if (window.PhysicsEngine && window.PhysicsEngine._world && typeof RAPIER !== 'undefined') {
        var s = this._settings;
        var colliderDesc = RAPIER.ColliderDesc.cuboid(s.floorSize / 2, 0.1, s.floorSize / 2);
        colliderDesc.setTranslation(0, s.yPosition - 0.05, 0);
        this._physicsFloor = window.PhysicsEngine._world.createCollider(colliderDesc);
        console.log('[Floor] Rapier physics collider added');
      }
    },

    // ═══════════════════════════════════════════
    //  SCAN FOR WALKABLE SURFACES
    // ═══════════════════════════════════════════
    _scanForWalkable: function() {
      if (!this._scene) return;
      this._walkableTagged = [];
      var self = this;

      this._scene.traverse(function(o) {
        if (o === self._scene || o === self._visualFloor) return;
        if (!o.isMesh) return;
        
        // Large horizontal surfaces are walkable
        if (o.geometry) {
          o.geometry.computeBoundingBox();
          var bb = o.geometry.boundingBox;
          var sx = bb.max.x - bb.min.x;
          var sz = bb.max.z - bb.min.z;
          var sy = bb.max.y - bb.min.y;
          
          if (sx > 1 && sz > 1 && sy < 1 && o.position.y < 2) {
            o.userData.walkable = true;
            o.userData.isWalkableSurface = true;
            self._walkableTagged.push(o);
          }
        }
      });

      if (this._walkableTagged.length > 0) {
        console.log('[Floor] Tagged', this._walkableTagged.length, 'walkable surfaces');
      }
    },

    // ═══════════════════════════════════════════
    //  API — SETTINGS
    // ═══════════════════════════════════════════
    setVisible: function(v) {
      this._settings.visible = v;
      if (this._visualFloor) this._visualFloor.visible = v;
      this._save();
    },

    setGridVisible: function(v) {
      this._settings.gridVisible = v;
      if (this._grid) this._grid.visible = v;
      this._save();
    },

    toggleGrid: function() {
      this.setGridVisible(!this._settings.gridVisible);
      return this._settings.gridVisible;
    },

    setColor: function(hex) {
      this._settings.floorColor = hex;
      if (this._visualFloor && this._visualFloor.material) {
        this._visualFloor.material.color.set(hex);
      }
      this._save();
    },

    setOpacity: function(v) {
      this._settings.floorOpacity = Math.max(0, Math.min(1, v));
      if (this._visualFloor && this._visualFloor.material) {
        this._visualFloor.material.opacity = v;
        this._visualFloor.material.transparent = v < 1;
      }
      this._save();
    },

    setSize: function(size) {
      this._settings.floorSize = size;
      if (this._scene) {
        this._buildVisualFloor();
        this._buildGrid();
        if (this._physicsFloor && window.PhysicsEngine && window.PhysicsEngine._world) {
          window.PhysicsEngine._world.removeCollider(this._physicsFloor, true);
        }
        this._setupPhysics();
      }
      this._save();
    },

    // ═══════════════════════════════════════════
    //  QUERY
    // ═══════════════════════════════════════════
    getHeight: function() { return this._settings.yPosition; },
    isWalkable: function(x, z) {
      // Check if position is within floor bounds
      var s = this._settings;
      if (Math.abs(x) > s.floorSize/2 || Math.abs(z) > s.floorSize/2) return false;
      return this._settings.visible;
    },
    getSettings: function() { return Object.assign({}, this._settings); },

    // ═══════════════════════════════════════════
    //  PERSISTENCE
    // ═══════════════════════════════════════════
    _loadSettings: function() {
      try {
        var saved = JSON.parse(localStorage.getItem('scape-floor-settings'));
        if (saved) Object.assign(this._settings, saved);
      } catch(e) {}
    },

    _save: function() {
      try { localStorage.setItem('scape-floor-settings', JSON.stringify(this._settings)); } catch(e) {}
    },

    // ═══════════════════════════════════════════
    //  FLOOR PANEL
    // ═══════════════════════════════════════════
    showPanel: function() {
      var existing = document.getElementById('floor-panel');
      if (existing) { existing.remove(); return; }

      var s = this._settings;
      var panel = document.createElement('div');
      panel.id = 'floor-panel';
      panel.className = 'scape-ui';
      panel.style.cssText = 
        'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:300px;' +
        'background:rgba(5,5,10,0.97);border:1px solid rgba(255,255,255,0.1);border-radius:12px;' +
        'padding:16px;z-index:99995;font-family:monospace;box-shadow:0 4px 32px rgba(0,0,0,0.8);';

      panel.innerHTML = 
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
        '<span style="color:#ccc;font-size:14px;font-weight:600;">⬜ FLOOR SYSTEM</span>' +
        '<button onclick="document.getElementById(\'floor-panel\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button></div>' +
        '<label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;margin-bottom:8px;">Floor Visible <input type="checkbox" '+(s.visible?'checked':'')+' onchange="FloorSystem.setVisible(this.checked)" style="accent-color:#7170ff;"></label>' +
        '<label style="display:flex;justify-content:space-between;align-items:center;color:#ccc;font-size:10px;margin-bottom:8px;">Grid Visible <input type="checkbox" '+(s.gridVisible?'checked':'')+' onchange="FloorSystem.setGridVisible(this.checked)" style="accent-color:#55bb77;"></label>' +
        '<div style="margin-bottom:8px;"><div style="color:#888;font-size:8px;margin-bottom:2px;">Floor Color</div><input type="color" value="'+s.floorColor+'" onchange="FloorSystem.setColor(this.value)" style="width:100%;height:30px;border:none;cursor:pointer;"></div>' +
        '<div style="margin-bottom:8px;"><div style="color:#888;font-size:8px;margin-bottom:2px;">Opacity: ' + s.floorOpacity.toFixed(1) + '</div><input type="range" class="scape-slider" min="0" max="1" step="0.1" value="'+s.floorOpacity+'" oninput="FloorSystem.setOpacity(parseFloat(this.value));this.previousElementSibling.textContent=\'Opacity: \'+this.value"></div>' +
        '<div style="margin-bottom:8px;"><div style="color:#888;font-size:8px;margin-bottom:2px;">Size: ' + s.floorSize + 'm</div><input type="range" class="scape-slider" min="10" max="200" step="10" value="'+s.floorSize+'" onchange="FloorSystem.setSize(parseInt(this.value));document.getElementById(\'floor-panel\').remove();FloorSystem.showPanel();"></div>' +
        '<div style="color:#555;font-size:8px;">Walkable surfaces: ' + this._walkableTagged.length + ' | Physics: ' + (s.physicsEnabled?'ON':'OFF') + '</div>';

      document.body.appendChild(panel);
      panel.addEventListener('click', function(e) { if (e.target === panel) panel.remove(); });
    }
  };

  // ═══════════════════════════════════════════
  //  FLOOR BUTTON
  // ═══════════════════════════════════════════
  function addFloorButton() {
    if (document.getElementById('floor-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'floor-btn';
    btn.textContent = '⬜ Floor';
    btn.style.cssText = 
      'position:fixed;top:250px;right:150px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.1);color:#ccc;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() { FloorSystem.showPanel(); };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      FloorSystem.init(builderScene);
      addFloorButton();
    }
  }, 500);

  // Expose globally — replace old toggleGrid
  window.FloorSystem = FloorSystem;
  window.toggleGrid = function() { return FloorSystem.toggleGrid(); };

  console.log('[Floor] Unified floor system loaded');
})();
