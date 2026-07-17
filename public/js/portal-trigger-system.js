// ═══ PORTAL TRIGGER SYSTEM v2 — Invisible colliders + seamless transitions ═══
// Trigger volumes: invisible spheres that detect player/bot entry
// Pre-loading: load target scene assets during approach
// Seamless: fade transition with progress indicator
// Works for: camera (player), bots, any mesh with position

(function() {
  'use strict';

  var triggers = [];
  var preloadedAssets = {};
  var transitioning = false;
  var TRIGGER_RADIUS = 1.8; // trigger zone radius
  var PRELOAD_DISTANCE = 8;  // start preloading when within this range
  var TRANSITION_DURATION = 800; // ms

  // ═══════════════════════════════════════════
  //  TRIGGER VOLUME — invisible detection sphere
  // ═══════════════════════════════════════════
  function TriggerVolume(position, target, label, color) {
    this.position = position.clone();
    this.target = target;
    this.label = label || target;
    this.color = color || '#7170ff';
    this.visual = null; // Three.js mesh for glow
    this.overlay = null; // transition overlay ref
    this.preloaded = false;
    this.triggered = false;
    this.cooldown = 0;
    this.approachProgress = 0; // 0-1 based on player distance
    triggers.push(this);
    this._spawnVisual();
  }

  TriggerVolume.prototype._spawnVisual = function() {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
    
    var group = new THREE.Group();
    group.name = 'portal-trigger-' + this.target;
    group.position.copy(this.position);

    // Outer ring — desaturates based on approach
    var ringGeo = new THREE.TorusGeometry(1.2, 0.06, 16, 64);
    var ringMat = new THREE.MeshStandardMaterial({ 
      color: this.color, emissive: this.color, emissiveIntensity: 0.3,
      roughness: 0.2, metalness: 0.9, transparent: true, opacity: 0.8
    });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    group.add(ring);

    // Inner glow — pulses
    var glowGeo = new THREE.TorusGeometry(0.9, 0.04, 16, 64);
    var glowMat = new THREE.MeshBasicMaterial({ color: this.color, transparent: true, opacity: 0.3 });
    var glow = new THREE.Mesh(glowGeo, glowMat);
    group.add(glow);

    // Particles
    var pCount = 30;
    var pGeo = new THREE.BufferGeometry();
    var positions = new Float32Array(pCount * 3);
    for (var i = 0; i < pCount; i++) {
      var a = (i / pCount) * Math.PI * 2;
      positions[i*3] = Math.cos(a) * 1.3;
      positions[i*3+1] = (Math.random() - 0.5) * 0.3;
      positions[i*3+2] = Math.sin(a) * 1.3;
    }
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    var pMat = new THREE.PointsMaterial({ color: this.color, size: 0.04, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.5 });
    var particles = new THREE.Points(pGeo, pMat);
    group.add(particles);

    // Label
    var canvas = document.createElement('canvas'); canvas.width=256; canvas.height=48;
    var ctx = canvas.getContext('2d'); ctx.fillStyle = this.color; ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
    ctx.fillText('🚪 ' + this.label, 128, 30);
    var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false }));
    sprite.scale.set(2.2, 0.4, 1); sprite.position.y = 1.8;
    group.add(sprite);

    // Invisible trigger sphere (wireframe for debug)
    var triggerGeo = new THREE.SphereGeometry(TRIGGER_RADIUS, 8, 8);
    var triggerMat = new THREE.MeshBasicMaterial({ wireframe:true, transparent:true, opacity:0.05, color:this.color });
    var triggerSphere = new THREE.Mesh(triggerGeo, triggerMat);
    group.add(triggerSphere);

    builderScene.add(group);
    this.visual = { group:group, ring:ring, ringMat:ringMat, glow:glow, glowMat:glowMat, particles:particles, pMat:pMat, triggerSphere:triggerSphere, triggerMat:triggerMat, sprite:sprite };
  };

  // ═══════════════════════════════════════════
  //  DETECTION — check all players and bots
  // ═══════════════════════════════════════════
  function checkAll() {
    if (transitioning) return;
    
    // Get all detectable positions
    var detectors = [];
    
    // Camera (player)
    var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
    if (cam) detectors.push({ pos:cam.position, id:'camera', name:'Player' });
    
    // Bots (from BotNav)
    if (window.BotNav && window.BotNav.bots) {
      Object.keys(window.BotNav.bots).forEach(function(id) {
        var bot = window.BotNav.bots[id];
        if (bot.mesh && bot.mesh.position) detectors.push({ pos:bot.mesh.position, id:id, name:id, isBot:true });
      });
    }

    triggers.forEach(function(trigger) {
      if (trigger.triggered || trigger.cooldown > Date.now()) return;
      if (!trigger.visual) return;

      var closestDetector = null;
      var closestDist = Infinity;

      detectors.forEach(function(det) {
        var dx = det.pos.x - trigger.position.x;
        var dy = det.pos.y - trigger.position.y;
        var dz = det.pos.z - trigger.position.z;
        var dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        if (dist < closestDist) { closestDist = dist; closestDetector = det; }
      });

      if (closestDetector) {
        // Preload when within PRELOAD_DISTANCE
        if (closestDist < PRELOAD_DISTANCE && !trigger.preloaded) {
          preloadAssets(trigger);
        }

        // Visual feedback based on proximity
        var proximity = Math.max(0, 1 - closestDist / 5);
        if (trigger.visual.ring) { 
          trigger.visual.ringMat.emissiveIntensity = 0.3 + proximity * 2.0;
          trigger.visual.ring.scale.setScalar(1 + proximity * 0.2);
        }
        if (trigger.visual.glowMat) { trigger.visual.glowMat.opacity = 0.1 + proximity * 0.7; }
        if (trigger.visual.pMat) { trigger.visual.pMat.opacity = 0.2 + proximity * 0.6; }
        trigger.approachProgress = proximity;

        // TRIGGER!
        if (closestDist < TRIGGER_RADIUS) {
          trigger.triggered = true;
          executeTransition(trigger, closestDetector);
          setTimeout(function() { trigger.triggered = false; trigger.cooldown = Date.now() + 5000; }, 5000);
        }
      }
    });
  }

  // ═══════════════════════════════════════════
  //  PRELOADING — fetch target scene assets
  // ═══════════════════════════════════════════
  function preloadAssets(trigger) {
    trigger.preloaded = true;
    if (preloadedAssets[trigger.target]) return;
    
    preloadedAssets[trigger.target] = { loaded:false };
    console.log('[Trigger] Preloading ' + trigger.target + '...');

    if (trigger.target === 'dingdong') {
      // Preload DingDong
      var img = new Image();
      img.onload = function() { preloadedAssets[trigger.target].loaded = true; };
      img.src = 'https://dreamballz.com/dingdong/favicon.ico';
    } else {
      // Preload scape scene
      var xhr = new XMLHttpRequest();
      xhr.open('GET', '/api/rooms', true);
      xhr.onload = function() { preloadedAssets[trigger.target].loaded = true; };
      try { xhr.send(); } catch(e) { preloadedAssets[trigger.target].loaded = true; }
    }
  }

  // ═══════════════════════════════════════════
  //  TRANSITION — seamless scene change
  // ═══════════════════════════════════════════
  function executeTransition(trigger, detector) {
    transitioning = true;
    
    // Show transition screen
    TriggerSystem.transitionScreen.show(trigger, detector);

    // Leave current room
    if (detector.isBot && window.BotNav) {
      window.BotNav.bots[detector.id].exploring = false;
      if (typeof window.sendChatMessage === 'function') {
        var emoji = {percy:'🐝',drxr:'⚙️',alethia:'🔥',merlin:'◆'}[detector.id] || '🤖';
        window.sendChatMessage({ type:'room-chat', playerId:'npc-'+detector.id, playerName:emoji+' '+detector.name, text:'Entering ' + trigger.target + '...', room:window._roomSlug||'', time:Date.now(), isNPC:true });
      }
    }

    // Navigate
    setTimeout(function() {
      if (trigger.target === 'dingdong') {
        window.open('https://dreamballz.com/dingdong/ballroom', '_blank');
        trigger.transitionScreenComplete(trigger);
      } else {
        window.location.hash = 'room/' + trigger.target;
      }
    }, TRANSITION_DURATION - 200);
  }

  TriggerVolume.prototype.transitionScreenComplete = function(trigger) {
    setTimeout(function() {
      TriggerSystem.transitionScreen.hide();
      transitioning = false;
    }, TRANSITION_DURATION);
  };

  // ═══════════════════════════════════════════
  //  TRANSITION SCREEN — loading indicator
  // ═══════════════════════════════════════════
  var TransitionScreen = {
    overlay: null,
    progressBar: null,
    show: function(trigger, detector) {
      if (this.overlay) return;
      this.overlay = document.createElement('div');
      this.overlay.id = 'portal-transition-screen';
      this.overlay.style.cssText = [
        'position:fixed;inset:0;z-index:100000;background:#08090a;',
        'display:flex;flex-direction:column;align-items:center;justify-content:center;',
        'opacity:0;transition:opacity 0.3s;font-family:monospace;color:#7170ff;',
      ].join('');

      var who = detector.isBot ? (detector.name || 'Bot') : 'You';
      this.overlay.innerHTML = [
        '<div style="font-size:48px;margin-bottom:16px;animation:pts-spin 1.5s linear infinite;">◆</div>',
        '<div style="font-size:14px;letter-spacing:2px;margin-bottom:4px;">' + who + ' → ' + trigger.label + '</div>',
        '<div style="color:#4a505c;font-size:10px;margin-bottom:20px;">' + (detector.isBot ? 'Bot traversing portal' : 'Crossing the aether') + '</div>',
        '<div id="pts-progress" style="width:200px;height:3px;background:rgba(255,255,255,0.05);border-radius:2px;overflow:hidden;">',
        '<div id="pts-progress-fill" style="height:100%;background:#7170ff;width:0%;transition:width 0.2s;border-radius:2px;"></div>',
        '</div>',
        '<div style="color:#4a505c;font-size:8px;margin-top:8px;" id="pts-status">preloading...</div>',
      ].join('');

      document.body.appendChild(this.overlay);
      setTimeout(function() { this.overlay.style.opacity = '1'; }.bind(this), 20);

      // Animate progress
      this.progressBar = document.getElementById('pts-progress-fill');
      var statusEl = document.getElementById('pts-status');
      var progress = 0;
      var iv = setInterval(function() {
        progress += Math.random() * 15 + 5;
        if (progress > 90) progress = 90;
        if (this.progressBar) this.progressBar.style.width = progress + '%';
        if (statusEl && progress > 60) statusEl.textContent = 'crossing...';
      }.bind(this), 80);

      setTimeout(function() {
        clearInterval(iv);
        if (this.progressBar) this.progressBar.style.width = '100%';
        if (statusEl) statusEl.textContent = 'arrived';
      }.bind(this), TRANSITION_DURATION - 100);
    },
    hide: function() {
      if (!this.overlay) return;
      this.overlay.style.opacity = '0';
      var el = this.overlay;
      setTimeout(function() { if (el.parentNode) el.remove(); }, 400);
      this.overlay = null;
      this.progressBar = null;
    },
  };

  // ═══════════════════════════════════════════
  //  SPAWN DEFAULT TRIGGERS
  // ═══════════════════════════════════════════
  function spawnDefaultTriggers() {
    var slug = window._roomSlug || window.location.hash.replace('#','').replace('room/','');
    
    var configs = {
      'sovrians-box-room': [
        { pos:[8,1.5,0], target:'devroom', label:'Dev Room', color:'#3fb950' },
        { pos:[-8,1.5,0], target:'dingdong', label:'DingDong', color:'#ff66cc' },
        { pos:[0,1.5,8], target:'my-awsome-room', label:'Awesome Room', color:'#ffaa00' },
      ],
      'devroom': [
        { pos:[0,1.5,-5], target:'sovrians-box-room', label:'Sovrian Box', color:'#7170ff' },
        { pos:[5,1.5,0], target:'dingdong', label:'DingDong', color:'#ff66cc' },
      ],
      'my-awsome-room': [
        { pos:[0,1.5,5], target:'sovrians-box-room', label:'Sovrian Box', color:'#7170ff' },
        { pos:[-5,1.5,0], target:'dingdong', label:'DingDong', color:'#ff66cc' },
      ],
    };
    
    var config = configs[slug];
    if (config) {
      config.forEach(function(c) {
        new TriggerVolume(new THREE.Vector3(c.pos[0], c.pos[1], c.pos[2]), c.target, c.label, c.color);
      });
    }
    // Always add DingDong portal
    if (slug && !configs[slug]) {
      new TriggerVolume(new THREE.Vector3(0, 1.5, -8), 'dingdong', 'DingDong', '#ff66cc');
    }
  }

  // ═══════════════════════════════════════════
  //  CLEANUP
  // ═══════════════════════════════════════════
  function removeAll() {
    triggers.forEach(function(t) {
      if (t.visual && t.visual.group && t.visual.group.parent) {
        t.visual.group.parent.remove(t.visual.group);
        if (t.visual.ring) { t.visual.ring.geometry.dispose(); t.visual.ringMat.dispose(); }
        if (t.visual.glow) { t.visual.glow.geometry.dispose(); t.visual.glowMat.dispose(); }
        if (t.visual.particles) { t.visual.particles.geometry.dispose(); t.visual.pMat.dispose(); }
        if (t.visual.triggerSphere) { t.visual.triggerSphere.geometry.dispose(); t.visual.triggerMat.dispose(); }
      }
    });
    triggers = [];
  }

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.TriggerSystem = {
    create: function(pos, target, label, color) {
      return new TriggerVolume(new THREE.Vector3(pos[0], pos[1], pos[2]), target, label, color);
    },
    removeAll: removeAll,
    spawn: spawnDefaultTriggers,
    triggers: triggers,
    transitionScreen: TransitionScreen,
    check: checkAll,
    getTriggers: function() { return triggers; },
  };

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  var initCheck = setInterval(function() {
    if (typeof builderScene !== 'undefined' && builderScene && typeof THREE !== 'undefined') {
      clearInterval(initCheck);
      setTimeout(function() {
        spawnDefaultTriggers();
        // Check triggers at 20Hz
        setInterval(checkAll, 50);
        console.log('[Trigger] System active — ' + triggers.length + ' trigger volumes, 50ms checks');
      }, 2000);
    }
  }, 500);

  console.log('[Trigger] Portal trigger system v2 loaded');
})();
