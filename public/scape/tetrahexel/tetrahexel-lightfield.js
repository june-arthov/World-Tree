// ═══ HOLOGRAPHIC LIGHT FIELD — Interactive 4DGS Dream Canvas ═══
// Mouse hover → particles glow · Click → ripple wave · Drag → light trail
// Gaussian splat lattice reacts to touch like a living organism

(function() {
  if (window._lightFieldDeployed) return;
  window._lightFieldDeployed = true;

  var LIGHT = {
    active: false,
    mode: 'ripple', // ripple | wave | burst | spectrum | magnet
    mouse3D: null,   // last mouse position in 3D space
    mouseOnCanvas: false,
    trailPoints: [], // recent mouse positions for trail
    raycaster: null,
    mouse: new (typeof THREE !== 'undefined' ? THREE.Vector2 : null) || { x:0, y:0 },
    rippleWaves: [],  // active ripple animations [{center, radius, strength, birth}]
    burstParticles: [], // individual particle bursts
    lastClick: 0,
    breath: 0,
  };

  // ═══ MOUSE TRACKING IN 3D ═══
  function initRaycaster() {
    if (typeof THREE === 'undefined' || !window.scene) { setTimeout(initRaycaster, 1000); return; }
    LIGHT.raycaster = new THREE.Raycaster();
    LIGHT.raycaster.far = 50;
    
    // Track mouse
    window.addEventListener('mousemove', function(e) {
      if (!LIGHT.active) return;
      LIGHT.mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      LIGHT.mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      LIGHT.mouseOnCanvas = true;

      // Raycast to find 3D position on the lattice plane
      if (LIGHT.raycaster && window.camera) {
        LIGHT.raycaster.setFromCamera(LIGHT.mouse, window.camera);
        // Intersect with an invisible plane at y=0
        var plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
        var target = new THREE.Vector3();
        LIGHT.raycaster.ray.intersectPlane(plane, target);
        if (target) {
          LIGHT.mouse3D = [target.x, target.y, target.z];
          LIGHT.trailPoints.push([target.x, target.y, target.z]);
          if (LIGHT.trailPoints.length > 30) LIGHT.trailPoints.shift();
        }
      }
    });

    window.addEventListener('mouseleave', function() { LIGHT.mouseOnCanvas = false; });
    window.addEventListener('mouseenter', function() { LIGHT.mouseOnCanvas = true; });

    // Click = ripple burst
    window.addEventListener('click', function(e) {
      if (!LIGHT.active || !LIGHT.mouse3D) return;
      var now = Date.now();
      if (now - LIGHT.lastClick < 200) return; // debounce
      LIGHT.lastClick = now;

      if (LIGHT.mode === 'ripple') {
        LIGHT.rippleWaves.push({
          center: LIGHT.mouse3D.slice(),
          radius: 0,
          maxRadius: 8,
          strength: 1.0,
          birth: now,
          color: [Math.random(), 0.5 + Math.random() * 0.5, 0.6 + Math.random() * 0.4],
        });
        if (LIGHT.rippleWaves.length > 5) LIGHT.rippleWaves.shift();
      } else if (LIGHT.mode === 'burst') {
        // Create particle burst at click point
        spawnBurst(LIGHT.mouse3D);
        if (window.percy) window.percy.say('✨ BURST!', 1500);
      }
    });

    console.log('[🌌 LightField] Mouse tracking active');
  }

  // ═══ PARTICLE BURST ═══
  function spawnBurst(center) {
    if (!window.nodes) return;
    var count = 40;
    for (var i = 0; i < count; i++) {
      var angle = Math.random() * Math.PI * 2;
      var dist = 1 + Math.random() * 4;
      var bx = center[0] + Math.cos(angle) * dist;
      var bz = center[2] + Math.sin(angle) * dist;
      var by = center[1] + (Math.random() - 0.5) * 3;
      LIGHT.burstParticles.push({
        pos: [bx, by, bz],
        life: 1.0,
        decay: 0.01 + Math.random() * 0.03,
        color: [Math.random(), 0.3 + Math.random() * 0.7, 0.5 + Math.random() * 0.5],
      });
    }
    if (LIGHT.burstParticles.length > 200) LIGHT.burstParticles.splice(0, LIGHT.burstParticles.length - 200);
  }

  // ═══ MAIN ANIMATION TICK ═══
  function tickLightField() {
    if (!LIGHT.active || !window.nodes || !window.scene) { requestAnimationFrame(tickLightField); return; }

    var now = Date.now();
    var t = performance.now() * 0.001;
    LIGHT.breath = Math.sin(t * 0.5) * 0.5 + 0.5;

    // ── HOVER: nearby particles glow ──
    if (LIGHT.mouseOnCanvas && LIGHT.mouse3D && LIGHT.mode !== 'spectrum') {
      var mx = LIGHT.mouse3D[0], my = LIGHT.mouse3D[1], mz = LIGHT.mouse3D[2];
      var hoverRadius = 3;

      window.nodes.forEach(function(n) {
        var dx = n.pos[0] - mx, dy = n.pos[1] - my, dz = n.pos[2] - mz;
        var dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        if (dist < hoverRadius) {
          var influence = Math.pow(1 - dist / hoverRadius, 2);
          // Glow toward cursor color (warm white with hue shift)
          var hue = (t * 0.1 + dist * 0.1) % 1;
          var rgb = hsl2rgb(hue, 0.8, 0.5 + influence * 0.5);
          n.emissive = [rgb[0], rgb[1], rgb[2], 0.3 + influence * 0.7];
          n.awareness = Math.max(n.awareness || 0, influence * 0.8);
          n.scale = [0.04 + influence * 0.1, 0.04 + influence * 0.1, 0.04 + influence * 0.1];
        }
      });
    }

    // ── RIPPLES: expanding waves ──
    LIGHT.rippleWaves.forEach(function(wave) {
      var elapsed = (now - wave.birth) / 1000;
      wave.radius = elapsed * 2.5; // expand at 2.5 units/sec
      
      window.nodes.forEach(function(n) {
        var dx = n.pos[0] - wave.center[0];
        var dz = n.pos[2] - wave.center[2];
        var dist = Math.sqrt(dx*dx + dz*dz);
        var ringDist = Math.abs(dist - wave.radius);
        if (ringDist < 0.6 && wave.radius < wave.maxRadius) {
          var influence = Math.pow(1 - ringDist / 0.6, 1.5) * (1 - wave.radius / wave.maxRadius);
          n.emissive = [wave.color[0] * influence, wave.color[1] * influence, wave.color[2] * influence, influence * 0.9];
          n.awareness = Math.max(n.awareness || 0, influence);
          n.scale = [0.05 + influence * 0.15, 0.05 + influence * 0.15, 0.05 + influence * 0.15];
        }
      });

      // Remove dead waves
      if (wave.radius > wave.maxRadius) wave._dead = true;
    });
    LIGHT.rippleWaves = LIGHT.rippleWaves.filter(function(w) { return !w._dead; });

    // ── BURST PARTICLES ──
    LIGHT.burstParticles.forEach(function(bp) {
      bp.life -= bp.decay;
      if (bp.life <= 0) { bp._dead = true; return; }
      var nearNodes = window.findNear ? window.findNear(bp.pos[0], bp.pos[1], bp.pos[2], 0.6) : [];
      nearNodes.forEach(function(n) {
        var d = Math.sqrt((n.pos[0]-bp.pos[0])**2 + (n.pos[1]-bp.pos[1])**2 + (n.pos[2]-bp.pos[2])**2);
        var inf = Math.max(0, 1 - d/0.6) * bp.life;
        n.emissive = [bp.color[0]*inf, bp.color[1]*inf, bp.color[2]*inf, inf];
        n.awareness = Math.max(n.awareness||0, inf);
        n.scale = [0.04 + inf*0.2, 0.04 + inf*0.2, 0.04 + inf*0.2];
      });
    });
    LIGHT.burstParticles = LIGHT.burstParticles.filter(function(bp) { return !bp._dead; });

    // ── TRAIL: light trail behind cursor ──
    LIGHT.trailPoints.forEach(function(tp, i) {
      var alpha = i / LIGHT.trailPoints.length; // newest = brightest
      var hue = (t * 0.3 + i * 0.02) % 1;
      var rgb = hsl2rgb(hue, 0.9, 0.4 + alpha * 0.4);
      window.nodes.forEach(function(n) {
        var dx = n.pos[0] - tp[0], dy = n.pos[1] - tp[1], dz = n.pos[2] - tp[2];
        var dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
        if (dist < 0.5) {
          var inf = Math.pow(1 - dist/0.5, 2) * alpha * 0.5;
          n.emissive = [rgb[0]*inf, rgb[1]*inf, rgb[2]*inf, inf];
          n.awareness = Math.max(n.awareness||0, inf);
        }
      });
    });

    // ── SPECTRUM MODE: entire field cycles rainbow ──
    if (LIGHT.mode === 'spectrum') {
      window.nodes.forEach(function(n, i) {
        var hue = (t * 0.05 + i * 0.0001) % 1;
        var dist = Math.sqrt(n.pos[0]*n.pos[0] + n.pos[1]*n.pos[1] + n.pos[2]*n.pos[2]);
        var bright = 0.3 + Math.sin(dist * 0.3 + t) * 0.3;
        var rgb = hsl2rgb(hue, 0.8, bright);
        n.emissive = [rgb[0], rgb[1], rgb[2], bright];
        n.awareness = bright;
        n.scale = [0.04, 0.04 + bright * 0.08, 0.04];
      });
    }

    // ── MAGNET MODE: particles pulled toward cursor ──
    if (LIGHT.mode === 'magnet' && LIGHT.mouse3D) {
      var mx2 = LIGHT.mouse3D[0], mz2 = LIGHT.mouse3D[2];
      window.nodes.forEach(function(n) {
        var dx = n.pos[0] - mx2, dz = n.pos[2] - mz2;
        var dist = Math.sqrt(dx*dx + dz*dz);
        if (dist < 6 && dist > 0.1) {
          var force = 0.02 / dist;
          n.pos[0] -= (dx/dist) * force;
          n.pos[2] -= (dz/dist) * force;
        }
        // Color by distance
        var hue = dist / 6;
        var rgb = hsl2rgb(hue, 0.9, 0.5);
        n.emissive = [rgb[0], rgb[1], rgb[2], 0.6];
        n.awareness = 0.5;
      });
    }

    requestAnimationFrame(tickLightField);
  }

  // ═══ MODE SWITCHER ═══
  function createModeUI() {
    var bar = document.createElement('div');
    bar.id = 'lightfield-modes';
    bar.style.cssText = [
      'position:fixed;top:50%;left:10px;transform:translateY(-50%);z-index:55;',
      'display:flex;flex-direction:column;gap:4px;',
    ].join('');

    var modes = [
      { id:'ripple', icon:'🌊', label:'Ripple', desc:'Click = expanding light waves' },
      { id:'burst', icon:'💥', label:'Burst', desc:'Click = particle explosion' },
      { id:'spectrum', icon:'🌈', label:'Spectrum', desc:'Full field rainbow cycle' },
      { id:'magnet', icon:'🧲', label:'Magnet', desc:'Particles pull toward cursor' },
      { id:'off', icon:'⬛', label:'Off', desc:'Disable light field' },
    ];

    modes.forEach(function(m) {
      var btn = document.createElement('button');
      btn.style.cssText = [
        'width:36px;height:36px;background:' + (LIGHT.mode === m.id ? 'rgba(113,112,255,0.15)' : 'rgba(8,9,10,0.8)') + ';',
        'border:1px solid ' + (LIGHT.mode === m.id ? 'rgba(113,112,255,0.3)' : 'rgba(255,255,255,0.05)') + ';',
        'border-radius:8px;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;',
        'color:' + (LIGHT.mode === m.id ? '#7170ff' : '#4a505c') + ';transition:all .2s;',
      ].join('');
      btn.textContent = m.icon;
      btn.title = m.label + ': ' + m.desc;
      btn.addEventListener('click', function() {
        LIGHT.mode = m.id;
        if (m.id === 'off') {
          LIGHT.active = false;
          if (window.clearField) window.clearField();
          if (window.updateDisplay) window.updateDisplay();
        } else {
          LIGHT.active = true;
        }
        // Update button styles
        document.querySelectorAll('#lightfield-modes button').forEach(function(b) {
          b.style.background = 'rgba(8,9,10,0.8)'; b.style.borderColor = 'rgba(255,255,255,0.05)'; b.style.color = '#4a505c';
        });
        btn.style.background = 'rgba(113,112,255,0.15)'; btn.style.borderColor = 'rgba(113,112,255,0.3)'; btn.style.color = '#7170ff';
        if (window.percy && m.id !== 'off') window.percy.say(m.icon + ' ' + m.label + ' mode activated!', 2000);
      });
      bar.appendChild(btn);
    });

    document.body.appendChild(bar);
  }

  function hsl2rgb(h,s,l){var a=s*Math.min(l,1-l);var f=function(n){var k=(n+h*12)%12;return l-a*Math.max(-1,Math.min(k-3,Math.min(9-k,1)));};return[f(0),f(8),f(4)];}

  // ═══ HUDL TAB ═══
  function addLightFieldTab() {
    var iv = setInterval(function() {
      var hudl = document.getElementById('tetrahexel-hudl');
      if (!hudl) return;
      clearInterval(iv);
      
      var btn = document.createElement('button');
      btn.style.cssText = 'background:transparent;color:#4a505c;border:1px solid transparent;border-radius:6px;padding:4px 14px;cursor:pointer;font-family:"JetBrains Mono",monospace;font-size:9px;transition:all .2s;display:flex;align-items:center;gap:5px;';
      btn.innerHTML = '🌌 Light';
      btn.addEventListener('click', function() {
        document.querySelectorAll('#tetrahexel-hudl button').forEach(function(b) { b.style.background='transparent';b.style.borderColor='transparent';b.style.color='#4a505c'; });
        btn.style.background='rgba(113,112,255,0.1)';btn.style.borderColor='rgba(113,112,255,0.15)';btn.style.color='#7170ff';
        LIGHT.active = !LIGHT.active;
        if (LIGHT.active) {
          if (window.applyPreset) window.applyPreset('Void Meditation');
          if (window.percy) window.percy.say('🌌 Light field ACTIVATED! Move mouse over the canvas!', 3000);
        }
      });
      hudl.appendChild(btn);
    }, 1500);
  }

  // ═══ INIT ═══
  setTimeout(function() {
    initRaycaster();
    createModeUI();
    addLightFieldTab();
    setTimeout(function() { tickLightField(); }, 3000);
    
    console.log('[🌌 LightField] Holographic light field modes: ripple · burst · spectrum · magnet');
    console.log('[🌌 LightField] Click the vertical icons on the left edge to switch modes');
    
    window.LightField = LIGHT;
  }, 2000);

})();
