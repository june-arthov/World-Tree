// ═══ 3D UI MASTERCLASS — 2D Panels in 3D Space ═══
// Cornerstone: UI as spatial objects · Depth as z · Panels as geometry
// Academy lessons on layering, perspective, spatial design

(function() {
  if (window._uiAcademyDeployed) return;
  window._uiAcademyDeployed = true;

  var ACADEMY = {
    lessons: [
      { id:'L1', title:'Layer Depth = Z Position', desc:'Every 2D panel has a 3D position. z-index in CSS = z-position in space. Panels far away appear behind closer ones.' },
      { id:'L2', title:'Draggable = Movable in Space', desc:'A draggable panel is a physics object. It has position, velocity, and bounds. Treat UI like game objects.' },
      { id:'L3', title:'Opacity = Fog Distance', desc:'Transparency maps to spatial distance. Elements far from the viewer fade like objects in fog. Use alpha as depth cue.' },
      { id:'L4', title:'Scale = Visual Hierarchy', desc:'Important elements are BIGGER. Scale in 3D maps to font-size + padding in 2D. The headline is the biggest object in the room.' },
      { id:'L5', title:'Color = Material Property', desc:'Every UI element has PBR: base color, roughness, metalness. Buttons are rough. Glass panels are smooth. Accents are emissive.' },
      { id:'L6', title:'Animation = Physics Simulation', desc:'UI animations are physics: spring easing = Hooke\'s law. Fade = opacity over distance. Bounce = restitution coefficient.' },
    ],
    currentLesson: 0,
    demoPanels: [], // 3D panel objects
    demoLabels: [], // 3D text labels
    active: false,
  };

  // ═══ 3D UI LAB — spawn floating panels in the Dreamfield ═══
  function spawnUILab() {
    if (typeof THREE === 'undefined' || !window.scene) { setTimeout(spawnUILab, 1000); return; }

    // Remove old demo
    ACADEMY.demoPanels.forEach(function(p) { if(p.parent)p.parent.remove(p); });
    ACADEMY.demoLabels.forEach(function(l) { if(l.parent)l.parent.remove(l); });
    ACADEMY.demoPanels = []; ACADEMY.demoLabels = [];

    // Create 6 floating UI panels at different depths
    var panelConfigs = [
      { pos:[0, 1.5, -6], color:'#7170ff', title:'LAYER 0', subtitle:'Canvas · z:0', depth:0 },
      { pos:[-3, 1, -4], color:'#3fb950', title:'PANELS', subtitle:'z:20-29 · Draggable', depth:20 },
      { pos:[3, 2, -5], color:'#ffaa00', title:'HUDL', subtitle:'z:30 · Bottom bar', depth:30 },
      { pos:[-2, 0.5, -2], color:'#ff66cc', title:'SPEECH', subtitle:'z:100 · Bubbles', depth:100 },
      { pos:[2, 3, -7], color:'#60d0ff', title:'MODALS', subtitle:'z:200 · Dialogs', depth:200 },
      { pos:[0, 4.5, -3], color:'#ff4444', title:'ALERTS', subtitle:'z:999 · Critical', depth:999 },
    ];

    panelConfigs.forEach(function(cfg, i) {
      // Panel plane
      var geo = new THREE.PlaneGeometry(2, 1.2);
      var mat = new THREE.MeshStandardMaterial({ color:cfg.color, roughness:0.15, metalness:0.3, transparent:true, opacity:0.85, side:THREE.DoubleSide });
      var panel = new THREE.Mesh(geo, mat);
      panel.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
      panel.lookAt(0, cfg.pos[1], 0); // Face camera
      panel.userData = { cfg:cfg, index:i, baseY:cfg.pos[1] };
      window.scene.add(panel);
      ACADEMY.demoPanels.push(panel);

      // Border glow
      var edgeGeo = new THREE.EdgesGeometry(geo);
      var edgeMat = new THREE.LineBasicMaterial({ color:cfg.color, transparent:true, opacity:0.6 });
      var edge = new THREE.LineSegments(edgeGeo, edgeMat);
      panel.add(edge);

      // Label sprite
      var canvas = document.createElement('canvas'); canvas.width=256; canvas.height=128;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(8,9,10,0.92)'; ctx.beginPath(); ctx.roundRect(8,8,240,112,10); ctx.fill();
      ctx.strokeStyle = cfg.color; ctx.lineWidth=2; ctx.beginPath(); ctx.roundRect(8,8,240,112,10); ctx.stroke();
      ctx.fillStyle = cfg.color; ctx.font='bold 16px "JetBrains Mono",monospace'; ctx.textAlign='center'; ctx.fillText(cfg.title, 128, 42);
      ctx.fillStyle = '#d4d4d8'; ctx.font='12px "JetBrains Mono",monospace'; ctx.fillText(cfg.subtitle, 128, 68);
      ctx.fillStyle = '#4a505c'; ctx.font='10px "JetBrains Mono",monospace'; ctx.fillText('Depth: ' + cfg.depth, 128, 92);
      var tex = new THREE.CanvasTexture(canvas); tex.minFilter=THREE.LinearFilter;
      var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false }));
      sprite.scale.set(2, 1, 1); sprite.position.z = 0.01;
      panel.add(sprite);

      // Depth connector line to next panel
      if (i < panelConfigs.length - 1) {
        var next = panelConfigs[i+1];
        var lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cfg.pos[0], cfg.pos[1], cfg.pos[2]),
          new THREE.Vector3(next.pos[0], next.pos[1], next.pos[2])
        ]);
        var line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color:cfg.color, transparent:true, opacity:0.3 }));
        window.scene.add(line);
        ACADEMY.demoLabels.push(line);
      }
    });

    // Central "UI = 3D" text
    var bigCanvas = document.createElement('canvas'); bigCanvas.width=512; bigCanvas.height=128;
    var bctx = bigCanvas.getContext('2d');
    bctx.fillStyle = '#7170ff'; bctx.font='bold 32px "JetBrains Mono",monospace'; bctx.textAlign='center';
    bctx.fillText('2D UI = 3D SPACE', 256, 50);
    bctx.fillStyle = '#6b7280'; bctx.font='14px "JetBrains Mono",monospace';
    bctx.fillText('Every panel is a plane · Z-index is Z-position · Opacity is distance', 256, 80);
    var btex = new THREE.CanvasTexture(bigCanvas); btex.minFilter=THREE.LinearFilter;
    var bigSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:btex, transparent:true, depthTest:false }));
    bigSprite.scale.set(8, 2, 1); bigSprite.position.set(0, 6, -8);
    window.scene.add(bigSprite);
    ACADEMY.demoLabels.push(bigSprite);

    ACADEMY.active = true;
    console.log('[🎓 UI Academy] 6 panel layers + depth connectors spawned in 3D space');
  }

  // ═══ LESSON PANEL (bottom-left overlay) ═══
  function showLessonPanel() {
    if (document.getElementById('ui-lesson-panel')) return;
    var lesson = ACADEMY.lessons[ACADEMY.currentLesson];

    var panel = document.createElement('div');
    panel.id = 'ui-lesson-panel';
    panel.style.cssText = [
      'position:fixed;bottom:50px;left:170px;z-index:55;',
      'background:rgba(8,9,10,0.95);border:1px solid rgba(113,112,255,0.2);border-radius:10px;',
      'padding:14px;max-width:340px;font-family:"JetBrains Mono",monospace;font-size:9px;color:#d4d4d8;',
      'box-shadow:0 0 30px rgba(113,112,255,0.06);'
    ].join('');

    panel.innerHTML = [
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">',
      '<span style="color:#7170ff;font-size:11px;font-weight:bold;">🎓 ' + lesson.id + ': ' + lesson.title + '</span>',
      '<span style="color:#4a505c;font-size:7px;">' + (ACADEMY.currentLesson+1) + '/' + ACADEMY.lessons.length + '</span>',
      '</div>',
      '<div style="color:#6b7280;line-height:1.5;margin-bottom:10px;">' + lesson.desc + '</div>',
      '<div style="display:flex;gap:4px;">',
      '<button id="lesson-prev" style="flex:1;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:6px;padding:5px;cursor:pointer;font-family:monospace;font-size:8px;" ' + (ACADEMY.currentLesson===0?'disabled':'') + '>◀ Prev</button>',
      '<button id="lesson-next" style="flex:1;background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.15);border-radius:6px;padding:5px;cursor:pointer;font-family:monospace;font-size:8px;">Next ▶</button>',
      '</div>',
      '<div style="margin-top:6px;height:2px;background:rgba(255,255,255,0.03);border-radius:1px;overflow:hidden;">',
      '<div style="height:100%;background:#7170ff;width:' + ((ACADEMY.currentLesson+1)/ACADEMY.lessons.length*100) + '%;border-radius:1px;transition:width .3s;"></div>',
      '</div>',
    ].join('');
    document.body.appendChild(panel);

    document.getElementById('lesson-next').addEventListener('click', function() {
      ACADEMY.currentLesson = Math.min(ACADEMY.lessons.length-1, ACADEMY.currentLesson+1);
      panel.remove(); showLessonPanel();
    });
    document.getElementById('lesson-prev').addEventListener('click', function() {
      ACADEMY.currentLesson = Math.max(0, ACADEMY.currentLesson-1);
      panel.remove(); showLessonPanel();
    });
  }

  // ═══ CORNERSTONE REFERENCE — floating architectural diagram ═══
  function showCornerstone() {
    if (document.getElementById('cornerstone')) return;
    var panel = document.createElement('div');
    panel.id = 'cornerstone';
    panel.style.cssText = [
      'position:fixed;top:50%;right:20px;transform:translateY(-50%);z-index:55;',
      'background:rgba(8,9,10,0.97);border:1px solid rgba(113,112,255,0.2);border-radius:10px;',
      'padding:14px;min-width:220px;font-family:"JetBrains Mono",monospace;font-size:9px;color:#d4d4d8;',
    ].join('');

    panel.innerHTML = [
      '<div style="color:#7170ff;font-size:10px;font-weight:bold;margin-bottom:8px;">🏛 CORNERSTONE</div>',
      '<div style="color:#6b7280;font-size:8px;line-height:1.8;">',
      '<div style="color:#3fb950;">Z:0</div><div style="margin-left:12px;">Canvas Layer</div>',
      '<div style="color:#ffaa00;">Z:20</div><div style="margin-left:12px;">Floating Panels</div>',
      '<div style="color:#7170ff;">Z:30</div><div style="margin-left:12px;">HUDL Bar</div>',
      '<div style="color:#60d0ff;">Z:50</div><div style="margin-left:12px;">Mini Displays</div>',
      '<div style="color:#ff66cc;">Z:100</div><div style="margin-left:12px;">Speech Bubbles</div>',
      '<div style="color:#ffaa00;">Z:200</div><div style="margin-left:12px;">Modals</div>',
      '<div style="color:#ff4444;">Z:999</div><div style="margin-left:12px;">Alerts</div>',
      '</div>',
      '<div style="margin-top:8px;padding:6px;background:rgba(113,112,255,0.05);border-radius:4px;color:#6b7280;font-size:7px;">',
      'Rule: Z-index in CSS = Z-position in 3D space. Every panel is a plane with depth. Opacity is fog distance. Scale is visual hierarchy.',
      '</div>',
    ].join('');
    document.body.appendChild(panel);
    setTimeout(function() { panel.style.opacity='0';panel.style.transition='opacity 2s';setTimeout(function(){if(panel.parentNode)panel.remove();},2000); }, 15000);
  }

  // ═══ INIT ═══
  setTimeout(function() {
    spawnUILab();
    setTimeout(showLessonPanel, 2000);
    setTimeout(showCornerstone, 4000);
  }, 4000);

  // ═══ PERIODIC ANIMATION ═══
  function animatePanels() {
    if (!ACADEMY.active) { requestAnimationFrame(animatePanels); return; }
    var t = performance.now() * 0.001;
    ACADEMY.demoPanels.forEach(function(panel, i) {
      panel.position.y = panel.userData.baseY + Math.sin(t * 0.5 + i) * 0.3;
      panel.rotation.z = Math.sin(t * 0.3 + i * 0.5) * 0.05;
    });
    requestAnimationFrame(animatePanels);
  }
  setTimeout(animatePanels, 5000);

  // ═══ CONSOLE ACADEMY ═══
  window.UI_ACADEMY = {
    lab: spawnUILab,
    lessons: ACADEMY.lessons,
    lesson: function(n) { ACADEMY.currentLesson = Math.min(ACADEMY.lessons.length-1, Math.max(0, n||0)); showLessonPanel(); },
    cornerstone: showCornerstone,
  };

  console.log('[🎓 UI Masterclass Academy] 6 lessons on UI as 3D space. Type UI_ACADEMY.lab() to see the demo.');
})();
