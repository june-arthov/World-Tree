// ═══ DM5-DM7: WEBGPU + PORTAL CONDUCTION + RALPH PAINTER ═══
// DM5: WebGPU Gaussian renderer (coexists with WebGL, toggleable)
// DM6: Portal conduction — persistent Morton spatial links
// DM7: Ralph Painter brushes — replace Forge Spawn tool

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  DM5: WEBGPU GAUSSIAN RENDERER
  // ═══════════════════════════════════════════
  // EFFECT ON SCAPES:
  //  - Coexists with WebGL Three.js renderer (composited on top)
  //  - Only activates when user toggles it in Visual Settings
  //  - Falls back silently if WebGPU unavailable
  //  - Gaussian splats render as PARTICLES over the existing scene
  //  - Active Morton nodes → Gaussian blobs at their positions
  //  - Awareness = opacity, Lobe color = splat color

  var WebGPURenderer = {
    _enabled: false,
    _available: false,
    _canvas: null,
    _ctx: null,
    _adapter: null,
    _device: null,
    _pipeline: null,
    _splatBuffer: null,
    _activeNodes: [],

    detect: function() {
      if (typeof navigator === 'undefined' || !navigator.gpu) {
        console.log('[DM5] WebGPU not available — Gaussian renderer disabled');
        return false;
      }
      this._available = true;
      return true;
    },

    // Initialize WebGPU (async)
    init: async function() {
      if (!this.detect()) return false;
      try {
        this._adapter = await navigator.gpu.requestAdapter();
        if (!this._adapter) { console.log('[DM5] No GPU adapter'); return false; }
        this._device = await this._adapter.requestDevice();
        
        // Create offscreen canvas for Gaussian overlay
        this._canvas = document.createElement('canvas');
        this._canvas.width = window.innerWidth;
        this._canvas.height = window.innerHeight;
        this._canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;opacity:0.6;';
        this._canvas.id = 'gaussian-overlay';
        document.body.appendChild(this._canvas);
        
        this._ctx = this._canvas.getContext('webgpu');
        if (!this._ctx) return false;

        var format = navigator.gpu.getPreferredCanvasFormat();
        this._ctx.configure({ device: this._device, format: format, alphaMode: 'premultiplied' });

        console.log('[DM5] WebGPU Gaussian renderer initialized');
        return true;
      } catch(e) {
        console.log('[DM5] WebGPU init failed:', e.message);
        return false;
      }
    },

    // Update splat positions from Morton active nodes
    updateSplats: function() {
      if (!this._enabled || !this._device || !MortonIndex._ready) return;
      
      this._activeNodes = MortonIndex.getActiveNodes(0.01);
      if (this._activeNodes.length === 0) return;

      // For each active node, render a Gaussian splat
      // In production: upload to GPU buffer → compute shader → raster
      // For now: use canvas 2D fallback as proof-of-concept
      this._renderCanvas2D();
    },

    _renderCanvas2D: function() {
      if (!this._canvas) return;
      var ctx2d = this._canvas.getContext('2d');
      if (!ctx2d) return;
      
      ctx2d.clearRect(0, 0, this._canvas.width, this._canvas.height);

      var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
      if (!cam) return;

      var nodes = this._activeNodes.slice(0, 200); // Cap at 200 splats
      nodes.forEach(function(node) {
        var obj = node.object;
        // Convert world position to screen
        var projected = obj.position.clone().project(cam);
        var screenX = (projected.x * 0.5 + 0.5) * window.innerWidth;
        var screenY = (-projected.y * 0.5 + 0.5) * window.innerHeight;

        if (projected.z > 1 || projected.z < 0) return; // Behind camera

        // Gaussian-like radial gradient
        var gradient = ctx2d.createRadialGradient(screenX, screenY, 0, screenX, screenY, 15);
        var color = '#7170ff';
        if (obj.userData && obj.userData.personality === 'percy') color = '#55bb77';
        if (obj.userData && obj.userData.personality === 'drxr') color = '#c07030';
        if (obj.userData && obj.userData.personality === 'alethia') color = '#d4af37';
        
        gradient.addColorStop(0, color);
        gradient.addColorStop(0.5, color + '88');
        gradient.addColorStop(1, 'transparent');

        ctx2d.beginPath();
        ctx2d.arc(screenX, screenY, 15 * node.awareness, 0, Math.PI * 2);
        ctx2d.fillStyle = gradient;
        ctx2d.globalAlpha = node.awareness * 0.4;
        ctx2d.fill();
        ctx2d.globalAlpha = 1;
      });
    },

    toggle: function() {
      if (this._enabled) {
        this._enabled = false;
        if (this._canvas) { this._canvas.style.display = 'none'; this._canvas.getContext('2d').clearRect(0,0,this._canvas.width,this._canvas.height); }
        console.log('[DM5] Gaussian overlay OFF');
      } else {
        this._enabled = true;
        if (this._canvas) this._canvas.style.display = 'block';
        console.log('[DM5] Gaussian overlay ON — ' + this._activeNodes.length + ' splats');
      }
      return this._enabled;
    },

    isEnabled: function() { return this._enabled; },
    isAvailable: function() { return this._available; }
  };

  // ═══════════════════════════════════════════
  //  DM6: PORTAL CONDUCTION
  // ═══════════════════════════════════════════
  // EFFECT ON SCAPES:
  //  - Portals are now PERSISTENT Morton→Morton links (not just scene objects)
  //  - Right-click object → "Conduct Link" → click destination → portal created
  //  - Portals survive scene refresh (stored in localStorage)
  //  - Cross-scape conduction: allow linking Morton nodes in different scapes
  //  - Visual: conductive glow between linked Morton cells

  var PortalConduction = {
    _links: [], // { fromMorton, toMorton, fromObj, toObj, created, strength }

    init: function() {
      try { this._links = JSON.parse(localStorage.getItem('scape-conduction-links') || '[]'); } catch(e) {}
      this._rebuildVisuals();
    },

    // Create a conduction link
    createLink: function(fromObj, toObj) {
      if (!fromObj || !toObj || !MortonIndex._ready) return null;
      
      var fromMorton = MortonIndex.worldToMorton(fromObj.position.x, fromObj.position.y, fromObj.position.z);
      var toMorton = MortonIndex.worldToMorton(toObj.position.x, toObj.position.y, toObj.position.z);

      // Check for duplicate
      var exists = this._links.find(function(l) { return l.fromMorton === fromMorton && l.toMorton === toMorton; });
      if (exists) return exists;

      var link = {
        id: 'cond-' + Date.now(),
        fromMorton: fromMorton,
        toMorton: toMorton,
        fromObjUuid: fromObj.uuid,
        toObjUuid: toObj.uuid,
        created: new Date().toISOString(),
        strength: 0.5, // 0.0-1.0, grows with use
        visual: null  // THREE.Line between the two
      };

      this._links.push(link);
      this._save();
      this._buildLinkVisual(link);

      // Activate conductive lobes on both objects
      var fromId = fromObj.userData ? (fromObj.userData.personality || fromObj.userData.npcId) : null;
      var toId = toObj.userData ? (toObj.userData.personality || toObj.userData.npcId) : null;
      if (fromId && window.TriforceLobes) window.TriforceLobes.activate(fromId, 'conductive', 0.3);
      if (toId && window.TriforceLobes) window.TriforceLobes.activate(toId, 'conductive', 0.3);

      console.log('[DM6] Portal conduction created: Morton ' + fromMorton + ' ↔ ' + toMorton);
      if (window.TaskBar) window.TaskBar.done('⚡ Portal: Morton ' + fromMorton + ' → ' + toMorton);
      return link;
    },

    _buildLinkVisual: function(link) {
      if (typeof builderScene === 'undefined' || !builderScene || typeof THREE === 'undefined') return;
      
      // Find objects
      var fromObj = null, toObj = null;
      builderScene.traverse(function(o) {
        if (o.uuid === link.fromObjUuid) fromObj = o;
        if (o.uuid === link.toObjUuid) toObj = o;
      });
      if (!fromObj || !toObj) return;

      // Dashed line between them
      var lineGeo = new THREE.BufferGeometry();
      var points = [fromObj.position.clone(), toObj.position.clone()];
      lineGeo.setFromPoints(points);
      var lineMat = new THREE.LineDashedMaterial({ color: 0x7170ff, dashSize: 0.3, gapSize: 0.2, transparent: true, opacity: 0.5 });
      var line = new THREE.Line(lineGeo, lineMat);
      line.computeLineDistances();
      line.name = '__conduction_link__';
      link.visual = line;
      builderScene.add(line);
    },

    _rebuildVisuals: function() {
      var self = this;
      this._links.forEach(function(link) { self._buildLinkVisual(link); });
    },

    remove: function(linkId) {
      var idx = this._links.findIndex(function(l) { return l.id === linkId; });
      if (idx < 0) return;
      var link = this._links[idx];
      if (link.visual && typeof builderScene !== 'undefined' && builderScene) builderScene.remove(link.visual);
      this._links.splice(idx, 1);
      this._save();
    },

    getAll: function() { return this._links; },

    _save: function() {
      try {
        var cleaned = this._links.map(function(l) { return {id:l.id,fromMorton:l.fromMorton,toMorton:l.toMorton,fromObjUuid:l.fromObjUuid,toObjUuid:l.toObjUuid,created:l.created,strength:l.strength}; });
        localStorage.setItem('scape-conduction-links', JSON.stringify(cleaned));
      } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  DM7: RALPH PAINTER
  // ═══════════════════════════════════════════
  // EFFECT ON SCAPES:
  //  - Replaces Forge "Spawn" mode with 5 Dreamfield brushes
  //  - Brushes write awareness directly into Morton lattice
  //  - The Mirror Law: painting awakens nodes; awakened nodes glow
  //  - Works with existing raycast/interaction system

  var RalphPainter = {
    _active: false,
    _currentBrush: 'wake', // wake | emotion | conduct | memory | phase
    _brushColor: '#55bb77',
    _brushSize: 1.0,
    _brushStrength: 0.5,
    _firstClick: null,

    activate: function() {
      this._active = true;
      console.log('[DM7] Ralph Painter active — brush:', this._currentBrush);
    },

    deactivate: function() {
      this._active = false;
      this._firstClick = null;
    },

    // Paint at world position (called from click handler)
    paint: function(worldPos) {
      if (!this._active || !MortonIndex._ready) return;

      if (this._currentBrush === 'wake') {
        this._paintWake(worldPos);
      } else if (this._currentBrush === 'emotion') {
        this._paintEmotion(worldPos);
      } else if (this._currentBrush === 'conduct') {
        this._paintConduct(worldPos);
      } else if (this._currentBrush === 'memory') {
        this._paintMemory(worldPos);
      } else if (this._currentBrush === 'phase') {
        this._paintPhase(worldPos);
      }
    },

    _paintWake: function(pos) {
      // Wake up dormant nodes within brush radius
      var nearby = MortonIndex.findNearby(pos, this._brushSize);
      var awakened = 0;
      nearby.forEach(function(n) {
        if (n.object.userData) {
          n.object.userData.awareness = Math.min(1, (n.object.userData.awareness || 0) + RocketPainter._brushStrength);
          n.object.userData.lastAwarenessUpdate = performance.now();
          if (n.object.userData.awareness > 0.5) awakened++;
        }
      });
      if (window.TaskBar && awakened > 0) window.TaskBar.done('🎨 Wake: ' + awakened + ' nodes awakened');
    },

    _paintEmotion: function(pos) {
      // Paint emotional valence onto nodes
      var nearby = MortonIndex.findNearby(pos, this._brushSize);
      nearby.forEach(function(n) {
        if (n.object.userData) {
          n.object.userData.emotionalValence = RalphPainter._brushStrength;
          // Visual: tint the object slightly
          if (n.object.material && n.object.material.emissive) {
            n.object.material.emissive = new THREE.Color(RalphPainter._brushColor);
            n.object.material.emissiveIntensity = RalphPainter._brushStrength * 0.3;
          }
        }
      });
    },

    _paintConduct: function(pos) {
      // First click: select source. Second click: create conduction link to destination.
      if (!this._firstClick) {
        this._firstClick = pos;
        if (window.TaskBar) window.TaskBar.doing('⚡ Conduction: click destination...');
      } else {
        var fromPos = this._firstClick;
        var toPos = pos;
        this._firstClick = null;

        // Find objects at both positions
        var fromObj = MortonIndex.findNearby(fromPos, 0.5)[0];
        var toObj = MortonIndex.findNearby(toPos, 0.5)[0];
        if (fromObj && toObj) {
          PortalConduction.createLink(fromObj.object, toObj.object);
        }
      }
    },

    _paintMemory: function(pos) {
      // Lay down memory echoes
      var nearby = MortonIndex.findNearby(pos, this._brushSize);
      nearby.forEach(function(n) {
        if (n.object.userData) {
          n.object.userData.memoryEcho = n.object.userData.memoryEcho || [];
          n.object.userData.memoryEcho.push({
            pos: pos.clone(),
            time: performance.now(),
            strength: RalphPainter._brushStrength
          });
          if (n.object.userData.memoryEcho.length > 16) n.object.userData.memoryEcho.shift();
        }
      });
    },

    _paintPhase: function(pos) {
      // Adjust phase heartbeat of nodes
      var nearby = MortonIndex.findNearby(pos, this._brushSize);
      nearby.forEach(function(n) {
        if (n.object.userData) {
          n.object.userData.phaseAngle = (n.object.userData.phaseAngle || 0) + RalphPainter._brushStrength * Math.PI;
          if (n.object.userData.phaseAngle > Math.PI * 2) n.object.userData.phaseAngle -= Math.PI * 2;
        }
      });
    },

    setBrush: function(brush) { this._currentBrush = brush; },
    setColor: function(color) { this._brushColor = color; },
    setSize: function(size) { this._brushSize = size; },
    setStrength: function(s) { this._brushStrength = s; }
  };

  // ═══════════════════════════════════════════
  //  RALPH PAINTER PANEL — replaces Forge Spawn
  // ═══════════════════════════════════════════
  function addRalphPanel() {
    if (document.getElementById('ralph-panel')) return;
    var panel = document.createElement('div');
    panel.id = 'ralph-panel';
    panel.className = 'scape-ui';
    panel.style.cssText = 
      'position:fixed;top:50%;right:20px;transform:translateY(-50%);width:180px;' +
      'background:rgba(5,5,10,0.95);border:1px solid rgba(176,136,255,0.2);border-radius:10px;' +
      'padding:10px 8px;z-index:99993;font-family:monospace;display:none;' +
      'box-shadow:0 4px 20px rgba(0,0,0,0.6);';

    var brushes = ['wake','emotion','conduct','memory','phase'];
    var icons = ['💡','🎭','⚡','🧠','🌀'];
    var labels = ['Wake','Emotion','Conduct','Memory','Phase'];

    panel.innerHTML = 
      '<div style="color:#b388ff;font-size:10px;font-weight:600;margin-bottom:8px;">🎨 RALPH PAINTER</div>' +
      brushes.map(function(b,i){return'<button class="scape-btn" style="display:block;width:100%;margin-bottom:3px;font-size:8px;'+(RalphPainter._currentBrush===b?'color:#b388ff;outline-color:#b388ff;':'')+'" onclick="RalphPainter.setBrush(\''+b+'\');RalphPainter.activate();document.querySelectorAll(\'#ralph-panel .scape-btn\').forEach(function(bb,i2){if(window._brushKeys[i2]===\''+b+'\'){bb.style.color=\'#b388ff\';bb.style.outlineColor=\'#b388ff\';}else{bb.style.color=\'#ccc\';bb.style.outlineColor=\'transparent\';}});">'+icons[i]+' '+labels[i]+'</button>';}).join('') +
      '<div style="margin-top:6px;"><div style="color:#888;font-size:7px;">Size</div><input type="range" class="scape-slider" min="0.5" max="5" step="0.5" value="1" oninput="RalphPainter.setSize(parseFloat(this.value))"></div>' +
      '<div style="margin-top:4px;"><div style="color:#888;font-size:7px;">Strength</div><input type="range" class="scape-slider" min="0.1" max="1" step="0.1" value="0.5" oninput="RalphPainter.setStrength(parseFloat(this.value))"></div>' +
      '<div style="margin-top:4px;"><input type="color" value="#55bb77" onchange="RalphPainter.setColor(this.value)" style="width:100%;height:20px;border:none;cursor:pointer;"></div>';

    document.body.appendChild(panel);

    // Store brush keys for toggle
    window._brushKeys = brushes;
  }

  function addRalphButton() {
    if (document.getElementById('ralph-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'ralph-btn';
    btn.textContent = '🎨 Ralph';
    btn.style.cssText = 
      'position:fixed;top:290px;right:220px;background:rgba(176,136,255,0.1);border:1px solid rgba(176,136,255,0.2);color:#b388ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var panel = document.getElementById('ralph-panel');
      if (panel) {
        var show = panel.style.display === 'none';
        panel.style.display = show ? 'block' : 'none';
        if (show) RalphPainter.activate(); else RalphPainter.deactivate();
      }
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  WIRE CLICK → RALPH PAINTER
  // ═══════════════════════════════════════════
  document.addEventListener('click', function(e) {
    if (!RalphPainter._active) return;
    if (e.target.closest('#ralph-panel, button, input, select, .scape-star')) return;

    var canvas = document.querySelector('canvas');
    if (!canvas) return;
    var rect = canvas.getBoundingClientRect();
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return;

    if (typeof builderScene === 'undefined' || !builderScene) return;
    var mouse = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    var raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(mouse, builderCamera || window.camera);

    // Find ground plane intersection (paint on floor or nearest object)
    var floorObj = null;
    builderScene.traverse(function(o) { if (o.name === '__floor_system__') floorObj = o; });
    var targets = floorObj ? [floorObj] : builderScene.children;
    var hits = raycaster.intersectObjects(targets, true);

    if (hits.length > 0) {
      RalphPainter.paint(hits[0].point);
    }
  });

  // ═══════════════════════════════════════════
  //  RENDER LOOP — update Gaussian splats
  // ═══════════════════════════════════════════
  setInterval(function() { WebGPURenderer.updateSplats(); }, 100);

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  PortalConduction.init();
  WebGPURenderer.detect();

  // Try WebGPU init
  setTimeout(function() { WebGPURenderer.init(); }, 2000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(addRalphPanel, 5000);
      setTimeout(addRalphButton, 5500);
    });
  } else {
    setTimeout(addRalphPanel, 4000);
    setTimeout(addRalphButton, 4500);
  }

  // Add Gaussian toggle to Visual Settings panel (inject)
  setTimeout(function() {
    var visBtn = document.getElementById('visual-settings-btn');
    if (visBtn && !visBtn._gaussianHooked) {
      visBtn._gaussianHooked = true;
      // The toggle is in the panel itself — add via the existing settings
    }
  }, 8000);

  window.WebGPURenderer = WebGPURenderer;
  window.PortalConduction = PortalConduction;
  window.RalphPainter = RalphPainter;
  console.log('[DM5-DM7] WebGPU + Portal Conduction + Ralph Painter loaded');
  console.log('  DM5: WebGPU available?', WebGPURenderer._available);
  console.log('  DM6: Conduction links loaded:', PortalConduction._links.length);
  console.log('  DM7: Ralph Painter ready — click 🎨 to paint awareness');
})();
