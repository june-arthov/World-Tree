// ═══ FLOOR OBJECT MAP — Visual stack positions on the floor ═══
// Every mesh/group/light → colored dot on the floor plane
// Click a dot → select the object in the scene
// Color by type: meshes=violet, groups=cyan, lights=yellow, players=green, bots=pink
// Auto-refreshes positions every frame

(function() {
  'use strict';

  var FloorMap = {
    _markers: [],        // { dot, ring, object, type }
    _active: false,
    _scene: null,
    _settings: {
      markerRadius: 0.12,
      ringRadius: 0.2,
      opacity: 0.85,
      yOffset: 0.02,     // slightly above floor
      updateHz: 5,       // only refresh positions 5x/sec
      showLabels: true,
      labelSize: 1.0,
    },

    // ═══════════════════════════════════════════
    //  INIT
    // ═══════════════════════════════════════════
    init: function(scene) {
      if (!scene || typeof THREE === 'undefined') {
        setTimeout(function() { FloorMap.init(scene); }, 500);
        return;
      }
      this._scene = scene;
      this._loadSettings();
      this.build();
      console.log('[FloorMap] Initialized — object stack visualizer');
    },

    // ═══════════════════════════════════════════
    //  BUILD — scan scene, place markers
    // ═══════════════════════════════════════════
    build: function() {
      if (!this._scene) return;
      this.clear();

      var self = this;
      var s = this._settings;
      var seen = new Set();
      var count = 0;

      this._scene.traverse(function(o) {
        if (o === self._scene) return;
        if (!o.isMesh && !o.isGroup && !o.isLight && !o.isSprite && !o.isBone) return;
        if (seen.has(o.uuid)) return;
        seen.add(o.uuid);

        // Skip floor system itself
        if (o.name && o.name.indexOf('__floor') === 0) return;
        if (o.name && o.name.indexOf('__grid') === 0) return;
        if (o.userData && o.userData.managed && o.name && o.name.indexOf('__') === 0) return;

        // Classify
        var type = self._classify(o);
        var color = self._colorFor(type);
        var worldPos = new THREE.Vector3();
        o.getWorldPosition(worldPos);

        // Create marker
        var marker = self._createMarker(worldPos, color, type, o);
        self._markers.push(marker);
        count++;
      });

      console.log('[FloorMap] ' + count + ' objects mapped to floor');
    },

    // ═══════════════════════════════════════════
    //  CLASSIFY
    // ═══════════════════════════════════════════
    _classify: function(o) {
      if (o.userData && o.userData.isPlayer) return 'player';
      if (o.userData && o.userData.isBot) return 'bot';
      if (o.name && o.name.toLowerCase().indexOf('player') >= 0) return 'player';
      if (o.name && (o.name.toLowerCase().indexOf('npc') >= 0 || o.name.toLowerCase().indexOf('percy') >= 0 || o.name.toLowerCase().indexOf('drxr') >= 0)) return 'bot';
      if (o.isLight) return 'light';
      if (o.isGroup && o.children.length > 0) return 'group';
      if (o.isMesh) {
        if (o.name && o.name.length > 0) return 'named_mesh';
        return 'unnamed_mesh';
      }
      if (o.isSprite) return 'sprite';
      return 'other';
    },

    _colorFor: function(type) {
      var colors = {
        player:      0x3fb950,  // green
        bot:         0xff66cc,  // pink (Percy!)
        light:       0xfbbf24,  // yellow/amber
        group:       0x00e5ff,  // cyan
        named_mesh:  0x7170ff,  // violet (accent)
        unnamed_mesh:0x6b7280,  // gray
        sprite:      0xff5500,  // orange
        other:       0x4a505c,  // dark gray
      };
      return colors[type] || 0x7170ff;
    },

    // ═══════════════════════════════════════════
    //  CREATE MARKER — glowing dot + selection ring
    // ═══════════════════════════════════════════
    _createMarker: function(pos, colorHex, type, object) {
      var s = this._settings;

      // Dot
      var dotGeo = new THREE.CircleGeometry(s.markerRadius, 8);
      dotGeo.rotateX(-Math.PI / 2);
      var dotMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: s.opacity,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      var dot = new THREE.Mesh(dotGeo, dotMat);
      dot.position.set(pos.x, s.yOffset, pos.z);
      dot.userData = { floorMarker: true, objUUID: object.uuid, objType: type };
      dot.renderOrder = 999;
      this._scene.add(dot);

      // Ring
      var ringGeo = new THREE.RingGeometry(s.markerRadius + 0.02, s.ringRadius, 16);
      ringGeo.rotateX(-Math.PI / 2);
      var ringMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: s.opacity * 0.3,
        depthTest: false,
        depthWrite: false,
        side: THREE.DoubleSide,
      });
      var ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.copy(dot.position);
      ring.userData = { floorMarker: true, objUUID: object.uuid };
      ring.renderOrder = 998;
      this._scene.add(ring);

      return { dot: dot, ring: ring, object: object, type: type };
    },

    // ═══════════════════════════════════════════
    //  UPDATE — refresh marker positions (called from game loop)
    // ═══════════════════════════════════════════
    update: function() {
      var s = this._settings;

      for (var i = 0; i < this._markers.length; i++) {
        var m = this._markers[i];
        if (!m.object || !m.object.parent) {
          // Object removed — fade marker
          if (m.dot && m.dot.material) m.dot.material.opacity *= 0.9;
          if (m.ring && m.ring.material) m.ring.material.opacity *= 0.9;
          continue;
        }

        var worldPos = new THREE.Vector3();
        m.object.getWorldPosition(worldPos);

        if (m.dot) {
          m.dot.position.set(worldPos.x, s.yOffset, worldPos.z);
          m.dot.material.opacity = s.opacity;
        }
        if (m.ring) {
          m.ring.position.set(worldPos.x, s.yOffset, worldPos.z);
          m.ring.material.opacity = s.opacity * 0.3;
        }
      }
    },

    // ═══════════════════════════════════════════
    //  REBUILD — full rescan (objects added/removed)
    // ═══════════════════════════════════════════
    rebuild: function() {
      this.clear();
      this.build();
    },

    // ═══════════════════════════════════════════
    //  CLEAR — remove all markers
    // ═══════════════════════════════════════════
    clear: function() {
      for (var i = 0; i < this._markers.length; i++) {
        var m = this._markers[i];
        if (m.dot) {
          if (m.dot.parent) m.dot.parent.remove(m.dot);
          m.dot.geometry.dispose();
          m.dot.material.dispose();
        }
        if (m.ring) {
          if (m.ring.parent) m.ring.parent.remove(m.ring);
          m.ring.geometry.dispose();
          m.ring.material.dispose();
        }
      }
      this._markers = [];
    },

    // ═══════════════════════════════════════════
    //  TOGGLE
    // ═══════════════════════════════════════════
    toggle: function() {
      if (this._markers.length === 0) {
        this.build();
        this._active = true;
        return true;
      }

      this._active = !this._active;
      for (var i = 0; i < this._markers.length; i++) {
        var m = this._markers[i];
        if (m.dot) m.dot.visible = this._active;
        if (m.ring) m.ring.visible = this._active;
      }
      return this._active;
    },

    show: function() {
      this._active = true;
      if (this._markers.length === 0) this.build();
      for (var i = 0; i < this._markers.length; i++) {
        var m = this._markers[i];
        if (m.dot) m.dot.visible = true;
        if (m.ring) m.ring.visible = true;
      }
    },

    hide: function() {
      this._active = false;
      for (var i = 0; i < this._markers.length; i++) {
        var m = this._markers[i];
        if (m.dot) m.dot.visible = false;
        if (m.ring) m.ring.visible = false;
      }
    },

    // ═══════════════════════════════════════════
    //  SELECT — highlight and focus on marker object
    // ═══════════════════════════════════════════
    highlightObject: function(uuid) {
      for (var i = 0; i < this._markers.length; i++) {
        var m = this._markers[i];
        var isTarget = m.object && m.object.uuid === uuid;
        if (m.ring && m.ring.material) {
          m.ring.material.opacity = isTarget ? 0.9 : this._settings.opacity * 0.3;
          m.ring.material.color.set(isTarget ? 0xffffff : this._colorFor(m.type));
        }
        if (m.dot && m.dot.material) {
          m.dot.material.opacity = isTarget ? 1.0 : this._settings.opacity;
          m.dot.scale.setScalar(isTarget ? 2.0 : 1.0);
        }
      }
    },

    // ═══════════════════════════════════════════
    //  RAYCASTER — find closest marker to mouse
    // ═══════════════════════════════════════════
    raycast: function(raycaster) {
      var dots = [];
      for (var i = 0; i < this._markers.length; i++) {
        if (this._markers[i].dot && this._markers[i].dot.visible) {
          dots.push(this._markers[i].dot);
        }
      }
      if (dots.length === 0) return null;
      var hits = raycaster.intersectObjects(dots, false);
      if (hits.length > 0) {
        var uuid = hits[0].object.userData.objUUID;
        return uuid;
      }
      return null;
    },

    // ═══════════════════════════════════════════
    //  STATS
    // ═══════════════════════════════════════════
    stats: function() {
      var types = {};
      for (var i = 0; i < this._markers.length; i++) {
        var t = this._markers[i].type;
        types[t] = (types[t] || 0) + 1;
      }
      return { total: this._markers.length, breakdown: types };
    },

    // ═══════════════════════════════════════════
    //  PERSISTENCE
    // ═══════════════════════════════════════════
    _loadSettings: function() {
      try {
        var saved = JSON.parse(localStorage.getItem('scape-floormap-settings'));
        if (saved) Object.assign(this._settings, saved);
      } catch(e) {}
    },
    _save: function() {
      try { localStorage.setItem('scape-floormap-settings', JSON.stringify(this._settings)); } catch(e) {}
    },
  };

  // ═══════════════════════════════════════════
  //  INIT — wait for builderScene
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      FloorMap.init(builderScene);

      // Hook into game loop for position updates
      var _origUpdate = window._auroraUpdate || function(){};
      var frameCount = 0;
      var updateInterval = Math.round(60 / FloorMap._settings.updateHz);

      window._auroraUpdate = function(t) {
        _origUpdate(t);
        frameCount++;
        if (frameCount % updateInterval === 0 && FloorMap._active) {
          FloorMap.update();
        }
      };

      console.log('[FloorMap] Hooked into _auroraUpdate for position tracking');
    }
  }, 500);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.FloorMap = FloorMap;

  console.log('[FloorMap] Object stack visualizer loaded — toggle with FloorMap.toggle()');
})();
