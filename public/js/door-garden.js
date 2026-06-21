// ═══ DOOR GARDEN — Landing screen for World-Tree OS ═══
// 6 doors in hexagon · DingDong center-top 1.5× · Welcome bounce · Pollen trail
// First-visit auto-show · View → Door Garden to reopen · localStorage persistence
// Percy approved: sparkles, bounce, pollen. MERLIN approved: 6 doors, one protagonist.

(function() {
  'use strict';

  var _garden = null, _particles = null, _visited = false;
  var _doors = [];
  var DINGDONG_URL = '/dingdong';

  // ═══════════════════════════════════════════
  //  DOOR DEFINITIONS
  // ═══════════════════════════════════════════
  var DOORS = [
    { id:'dingdong', icon:'🏛', name:'DingDong', sub:'Sanctum', color:'#7170ff', size:1.5, angle:-90, desc:'Arcade cabinets, NPC bots, ballroom hub' },
    { id:'cosmic',   icon:'🌌', name:'Cosmic',   sub:'Void',    color:'#7c3aed', size:1.0, angle:-30, desc:'Deep space, starfields, neon voids' },
    { id:'arcade',   icon:'🎮', name:'Arcade',   sub:'Bay',     color:'#fbbf24', size:1.0, angle:30,  desc:'Game cabinets, emulators, cartridges' },
    { id:'nature',   icon:'🌿', name:'Nature',   sub:'Grove',   color:'#22c55e', size:1.0, angle:90,  desc:'Forests, organic shapes, ambient life' },
    { id:'cyberpunk',icon:'🏙', name:'Cyber',    sub:'City',    color:'#f97316', size:1.0, angle:150, desc:'Neon streets, rain, hologram ads' },
    { id:'gallery',  icon:'🎨', name:'Gallery',  sub:'Exhibit', color:'#ec4899', size:1.0, angle:210, desc:'Art displays, exhibition spaces' },
  ];

  // ═══════════════════════════════════════════
  //  BUILD GARDEN
  // ═══════════════════════════════════════════
  function build() {
    if (_garden) return;
    _visited = localStorage.getItem('door-garden-visited') === 'true';

    injectCSS();

    _garden = document.createElement('div');
    _garden.id = 'door-garden';
    _garden.style.cssText = [
      'position:fixed;inset:0;z-index:100001;',
      'background:radial-gradient(ellipse at center, rgba(8,9,10,0.95), #08090a);',
      'display:flex;align-items:center;justify-content:center;',
      'font-family:"JetBrains Mono",monospace;',
      'opacity:0;transition:opacity 0.6s;',
    ].join('');

    // Particles canvas
    _particles = document.createElement('canvas');
    _particles.id = 'dg-particles';
    _particles.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
    _garden.appendChild(_particles);

    // Doors container
    var doorsEl = document.createElement('div');
    doorsEl.style.cssText = 'position:relative;width:600px;height:500px;';

    var cx = 300, cy = 220, baseR = 160;

    DOORS.forEach(function(d, i) {
      var angleRad = d.angle * Math.PI / 180;
      var x = cx + baseR * Math.cos(angleRad) - (d.size === 1.5 ? 0 : 0);
      var y = cy + baseR * Math.sin(angleRad);
      // DingDong at top center
      if (d.size === 1.5) { x = cx; y = cy - 140; }

      var door = document.createElement('div');
      door.className = 'dg-door';
      door.style.cssText = [
        'position:absolute;left:' + (x - d.size*50) + 'px;top:' + (y - d.size*50) + 'px;',
        'width:' + (d.size*100) + 'px;height:' + (d.size*100) + 'px;',
        'border-radius:50%;cursor:pointer;',
        'background:radial-gradient(circle at 40% 35%, rgba(255,255,255,0.15), ' + d.color + '22 60%, rgba(8,9,10,0.9) 100%);',
        'border:2px solid ' + d.color + '44;',
        'box-shadow:0 0 ' + (d.size*20) + 'px ' + d.color + '22, 0 0 ' + (d.size*60) + 'px ' + d.color + '11;',
        'display:flex;flex-direction:column;align-items:center;justify-content:center;',
        'transition:all 0.3s ease;opacity:0;',
      ].join('');

      door.innerHTML = [
        '<span style="font-size:' + (d.size*28) + 'px;text-shadow:0 0 20px ' + d.color + ';">' + d.icon + '</span>',
        '<span style="color:' + d.color + ';font-size:' + (d.size*10) + 'px;font-weight:600;margin-top:4px;">' + d.name + '</span>',
        '<span style="color:#4a505c;font-size:8px;">' + d.sub + '</span>',
        '<span style="color:#6b7280;font-size:7px;margin-top:2px;text-align:center;max-width:80px;display:none;" class="dg-desc">' + d.desc + '</span>',
      ].join('');

      // Hover effects
      door.onmouseenter = function() {
        door.style.borderColor = d.color;
        door.style.boxShadow = '0 0 ' + (d.size*30) + 'px ' + d.color + '44, 0 0 ' + (d.size*80) + 'px ' + d.color + '22';
        door.style.transform = 'scale(1.08)';
        door.querySelector('.dg-desc').style.display = 'block';
      };
      door.onmouseleave = function() {
        door.style.borderColor = d.color + '44';
        door.style.boxShadow = '0 0 ' + (d.size*20) + 'px ' + d.color + '22, 0 0 ' + (d.size*60) + 'px ' + d.color + '11';
        door.style.transform = 'scale(1)';
        door.querySelector('.dg-desc').style.display = 'none';
      };

      // Click → enter scape
      door.onclick = function() {
        enterDoor(d);
      };

      doorsEl.appendChild(door);
      _doors.push({ el:door, data:d });
    });

    _garden.appendChild(doorsEl);

    // Title
    var title = document.createElement('div');
    title.style.cssText = 'position:absolute;bottom:100px;left:50%;transform:translateX(-50%);color:#f7f8f8;font-size:14px;text-align:center;letter-spacing:1px;';
    title.innerHTML = '✨ Welcome, traveler ✨<br><span style="color:#4a505c;font-size:10px;">Choose a door to begin</span>';
    _garden.appendChild(title);

    // Skip button
    var skip = document.createElement('button');
    skip.textContent = 'Skip → Blank Canvas';
    skip.style.cssText = [
      'position:absolute;bottom:40px;left:50%;transform:translateX(-50%);',
      'background:none;border:1px solid rgba(255,255,255,0.08);color:#4a505c;',
      'border-radius:6px;padding:8px 20px;cursor:pointer;',
      'font-size:10px;font-family:"JetBrains Mono",monospace;transition:all 0.2s;',
    ].join('');
    skip.onmouseenter = function() { skip.style.borderColor = 'rgba(255,255,255,0.2)'; skip.style.color = '#6b7280'; };
    skip.onmouseleave = function() { skip.style.borderColor = 'rgba(255,255,255,0.08)'; skip.style.color = '#4a505c'; };
    skip.onclick = function() { closeGarden(true); };
    _garden.appendChild(skip);

    document.body.appendChild(_garden);

    // Particles
    startParticles();

    // Fade in
    setTimeout(function() { _garden.style.opacity = '1'; }, 100);

    // Welcome animation
    animateWelcome();
  }

  // ═══════════════════════════════════════════
  //  WELCOME ANIMATION
  // ═══════════════════════════════════════════
  function animateWelcome() {
    // Stagger fade-in for all doors
    _doors.forEach(function(d, i) {
      setTimeout(function() {
        d.el.style.opacity = '1';
        // DingDong bounce
        if (d.data.size === 1.5) {
          bounceDoor(d.el, i);
        }
      }, 300 + i * 120);
    });

    // Pollen trail sparkles
    setTimeout(createPollenTrail, 600);
  }

  function bounceDoor(el, i) {
    var start = 600 + i * 120;
    setTimeout(function() {
      el.style.transition = 'all 0.4s cubic-bezier(0.68, -0.55, 0.27, 1.55)';
      el.style.transform = 'scale(1.2) translateY(-20px)';
      setTimeout(function() {
        el.style.transform = 'scale(0.95) translateY(5px)';
        setTimeout(function() {
          el.style.transform = 'scale(1.05) translateY(-5px)';
          setTimeout(function() {
            el.style.transform = 'scale(1) translateY(0)';
            el.style.transition = 'all 0.3s ease';
            // Sparkle burst
            createSparkleBurst(el);
            // Speech bubble
            createSpeechBubble(el);
          }, 200);
        }, 150);
      }, 400);
    }, start);
  }

  function createSparkleBurst(el) {
    var rect = el.getBoundingClientRect();
    var cx = rect.left + rect.width/2;
    var cy = rect.top + rect.height/2;
    for (var i = 0; i < 12; i++) {
      var sparkle = document.createElement('div');
      sparkle.style.cssText = [
        'position:fixed;left:' + cx + 'px;top:' + cy + 'px;z-index:100003;',
        'width:4px;height:4px;border-radius:50%;background:#7170ff;',
        'pointer-events:none;transition:all 0.8s ease-out;opacity:1;',
      ].join('');
      document.body.appendChild(sparkle);
      var angle = (i/12)*Math.PI*2;
      var dist = 40 + Math.random()*60;
      setTimeout(function() {
        sparkle.style.left = (cx + Math.cos(angle)*dist) + 'px';
        sparkle.style.top = (cy + Math.sin(angle)*dist) + 'px';
        sparkle.style.opacity = '0';
        sparkle.style.width = '2px';
        sparkle.style.height = '2px';
      }, 20);
      setTimeout(function() { sparkle.remove(); }, 900);
    }
  }

  function createSpeechBubble(el) {
    var rect = el.getBoundingClientRect();
    var bubble = document.createElement('div');
    bubble.style.cssText = [
      'position:fixed;left:' + (rect.left + rect.width/2 - 80) + 'px;top:' + (rect.top - 35) + 'px;z-index:100003;',
      'background:rgba(8,9,10,0.95);border:1px solid rgba(113,112,255,0.3);border-radius:6px;',
      'padding:6px 12px;font-family:"JetBrains Mono",monospace;font-size:10px;color:#7170ff;',
      'pointer-events:none;opacity:0;transition:opacity 0.3s;',
    ].join('');
    bubble.textContent = '🏛 Welcome!';
    document.body.appendChild(bubble);
    setTimeout(function() { bubble.style.opacity = '1'; }, 100);
    setTimeout(function() { bubble.style.opacity = '0'; }, 2500);
    setTimeout(function() { bubble.remove(); }, 2800);
  }

  function createPollenTrail() {
    var dd = _doors.find(function(d) { return d.data.id === 'dingdong'; });
    if (!dd) return;
    var rect = dd.el.getBoundingClientRect();
    var tx = rect.left + rect.width/2;
    var ty = rect.top + rect.height/2;
    var sx = window.innerWidth/2;
    var sy = window.innerHeight/2 + 100;

    for (var i = 0; i < 20; i++) {
      var dot = document.createElement('div');
      var t = i/20;
      var x = sx + (tx - sx)*t + Math.sin(t*Math.PI*3)*30;
      var y = sy + (ty - sy)*t;
      dot.style.cssText = [
        'position:fixed;left:' + x + 'px;top:' + y + 'px;z-index:100002;',
        'width:' + (2+Math.random()*2) + 'px;height:' + (2+Math.random()*2) + 'px;border-radius:50%;',
        'background:#fbbf24;pointer-events:none;opacity:0;',
        'box-shadow:0 0 6px #fbbf24;',
      ].join('');
      document.body.appendChild(dot);
      setTimeout(function() {
        dot.style.opacity = (0.3 + Math.random()*0.4).toString();
      }, i * 80);
      setTimeout(function() {
        dot.style.opacity = '0';
        dot.style.transition = 'opacity 0.5s';
      }, 2000 + i * 30);
      setTimeout(function() { dot.remove(); }, 3000);
    }
  }

  // ═══════════════════════════════════════════
  //  ENTER DOOR
  // ═══════════════════════════════════════════
  function enterDoor(door) {
    if (door.id === 'dingdong') {
      // Launch DingDong in new tab
      window.open(DINGDONG_URL, '_blank');
      closeGarden(true);
      return;
    }

    // Create a scape with this category
    if (window.ScapeClassification && window.ScapeClassification.applyTemplate) {
      if (door.id === 'cosmic') window.ScapeClassification.applyTemplate('cosmic');
      else if (door.id === 'arcade') window.ScapeClassification.applyTemplate('arcade');
      else window.ScapeClassification.applyTemplate(door.id);
    }

    // Store category choice
    window._selectedRoomCategory = door.id;
    closeGarden(true);
  }

  // ═══════════════════════════════════════════
  //  CLOSE GARDEN
  // ═══════════════════════════════════════════
  function closeGarden(markVisited) {
    if (!_garden) return;
    _garden.style.opacity = '0';
    setTimeout(function() {
      if (_garden) _garden.remove();
      _garden = null;
      if (_particles) { _particles = null; }
    }, 600);
    if (markVisited) {
      localStorage.setItem('door-garden-visited', 'true');
      _visited = true;
    }
  }

  // ═══════════════════════════════════════════
  //  PARTICLES
  // ═══════════════════════════════════════════
  function startParticles() {
    var canvas = _particles;
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    var ctx = canvas.getContext('2d');
    var dots = [];
    for (var i = 0; i < 60; i++) {
      dots.push({
        x:Math.random()*canvas.width, y:Math.random()*canvas.height,
        r:0.5+Math.random()*1.5, vx:(Math.random()-0.5)*0.3, vy:(Math.random()-0.5)*0.3,
        o:0.2+Math.random()*0.4, c:['#7170ff','#ff66cc','#fbbf24','#00ff88'][Math.floor(Math.random()*4)],
      });
    }
    function draw() {
      if (!_garden || !_particles) return;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      dots.forEach(function(d) {
        d.x += d.vx; d.y += d.vy;
        if (d.x < 0 || d.x > canvas.width) d.vx *= -1;
        if (d.y < 0 || d.y > canvas.height) d.vy *= -1;
        ctx.beginPath();
        ctx.arc(d.x, d.y, d.r, 0, Math.PI*2);
        ctx.fillStyle = d.c;
        ctx.globalAlpha = d.o;
        ctx.fill();
      });
      ctx.globalAlpha = 1;
      requestAnimationFrame(draw);
    }
    draw();
  }

  // ═══════════════════════════════════════════
  //  CSS
  // ═══════════════════════════════════════════
  function injectCSS() {
    if (document.getElementById('dg-css')) return;
    var css = document.createElement('style'); css.id = 'dg-css';
    css.textContent = '#door-garden * { box-sizing:border-box; }';
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  FIND DINGDONG PORT
  // ═══════════════════════════════════════════
  function findDingDongPort(cb) {
    var ports = location.protocol === 'https:' ? [] : [5173, 5174, 5175, 5176, 3000];
    var idx = 0;
    function tryNext() {
      if (idx >= ports.length) return cb(null);
      var port = ports[idx++];
      var xhr = new XMLHttpRequest();
      xhr.open('GET', 'http://localhost:' + port, true);
      xhr.timeout = 2000;
      xhr.onload = function() { if (xhr.status === 200) cb(port); else tryNext(); };
      xhr.onerror = function() { tryNext(); };
      try { xhr.send(); } catch(e) { tryNext(); }
    }
    tryNext();
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(function() {
    findDingDongPort(function(port) {
      if (port) DINGDONG_URL = 'http://localhost:' + port;
    });

    if (!_visited) {
      // First visit — auto-show garden
      build();
    }

    // Hook View menu: "Door Garden" option reopens
    console.log('[DoorGarden] Ready — ' + (_visited ? 'visited before, use View → Door Garden' : 'first visit, showing garden now'));
  }, 3000);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.DoorGarden = {
    show: function() { if (!_garden) build(); else _garden.style.opacity = '1'; },
    hide: function() { closeGarden(true); },
    toggle: function() { _garden && _garden.style.opacity !== '0' ? closeGarden(true) : build(); },
  };

})();
