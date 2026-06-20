// ═══ PERCY BOT — Perception checks for Tetrahexel Dreamfield ═══
// 🐝 Appears in the field · Runs BOOP diagnostics · Speech bubbles
// Checks: node count, color spread, awareness heatmap, lattice health

(function augment() {
  if (window._percyDeployed) return;
  window._percyDeployed = true;

  var percy = {
    mesh: null, billboard: null, ring: null,
    position: [0, 2, 4],
    active: false,
    boopResults: [],
    lastBoop: 0,
    wandering: false,
    wanderTarget: null,
    wanderSpeed: 0.03,
    speechBubble: null,
    speechTimeout: null,
  };

  // ═══ SPAWN PERCY IN THE FIELD ═══
  function spawnPercy() {
    if (typeof THREE === 'undefined' || !window.scene) { setTimeout(spawnPercy, 1000); return; }

    // Glass sphere body
    var geo = new THREE.SphereGeometry(0.2, 16, 16);
    var mat = new THREE.MeshStandardMaterial({ color: '#ff66cc', roughness: 0.1, metalness: 0, transparent: true, opacity: 0.85 });
    percy.mesh = new THREE.Mesh(geo, mat);
    percy.mesh.position.set(percy.position[0], percy.position[1], percy.position[2]);
    percy.mesh.name = 'percy-bot';
    window.scene.add(percy.mesh);

    // Glow ring
    var ringGeo = new THREE.TorusGeometry(0.22, 0.02, 8, 24);
    var ringMat = new THREE.MeshBasicMaterial({ color: '#ff66cc', transparent: true, opacity: 0.6 });
    percy.ring = new THREE.Mesh(ringGeo, ringMat);
    percy.mesh.add(percy.ring);

    // Billboard
    percy._updateBillboard('🐝 Percy', '#ff66cc', 'BOOP ready');

    // Particles
    var pGeo = new THREE.BufferGeometry();
    var pCount = 12;
    var pPos = new Float32Array(pCount * 3);
    for (var i = 0; i < pCount; i++) { pPos[i*3] = (Math.random()-0.5)*0.4; pPos[i*3+1] = (Math.random()-0.5)*0.4; pPos[i*3+2] = (Math.random()-0.5)*0.4; }
    pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
    percy.mesh.add(new THREE.Points(pGeo, new THREE.PointsMaterial({ color:'#ffcc00', size:0.02, blending:THREE.AdditiveBlending, depthWrite:false })));

    percy.active = true;
    startWandering();
    console.log('[🐝 Percy] Deployed in Dreamfield! Type percy.boop() to run diagnostics');
  }

  // ═══ BILLBOARD UPDATE ═══
  percy._updateBillboard = function(title, color, status) {
    if (percy.billboard && percy.billboard.parent) percy.billboard.parent.remove(percy.billboard);
    var canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 72;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,9,10,0.92)'; ctx.beginPath(); ctx.roundRect(4, 4, 248, 64, 6); ctx.fill();
    ctx.strokeStyle = color; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(4, 4, 248, 64, 6); ctx.stroke();
    ctx.fillStyle = color; ctx.font = 'bold 13px "JetBrains Mono",monospace'; ctx.textAlign = 'center'; ctx.fillText(title, 128, 28);
    ctx.fillStyle = '#d4d4d8'; ctx.font = '10px "JetBrains Mono",monospace'; ctx.fillText(status, 128, 48);
    ctx.fillStyle = '#4a505c'; ctx.font = '8px "JetBrains Mono",monospace'; ctx.fillText('click me to BOOP', 128, 64);
    var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false, depthWrite:false }));
    sprite.scale.set(1.4, 0.4, 1); sprite.position.y = 0.4;
    percy.mesh.add(sprite); percy.billboard = sprite;
  };

  // ═══ WANDERING ═══
  function startWandering() { percy.wandering = true; pickWanderTarget(); }
  function pickWanderTarget() {
    var hg = (window.GRID || 12) * (window.CELL || 0.6) / 2;
    percy.wanderTarget = [ (Math.random()-0.5)*hg*1.5, 1 + Math.random()*4, (Math.random()-0.5)*hg*1.5 ];
  }
  function wanderTick() {
    if (!percy.wandering || !percy.mesh || !percy.wanderTarget) return;
    var dx = percy.wanderTarget[0] - percy.mesh.position.x;
    var dy = percy.wanderTarget[1] - percy.mesh.position.y;
    var dz = percy.wanderTarget[2] - percy.mesh.position.z;
    var dist = Math.sqrt(dx*dx + dy*dy + dz*dz);
    if (dist < 0.3) pickWanderTarget();
    percy.mesh.position.x += (dx/dist) * percy.wanderSpeed;
    percy.mesh.position.y += (dy/dist) * percy.wanderSpeed * 0.5;
    percy.mesh.position.z += (dz/dist) * percy.wanderSpeed;
    percy.ring.rotation.x += 0.05; percy.ring.rotation.z += 0.03;
    percy.position = [percy.mesh.position.x, percy.mesh.position.y, percy.mesh.position.z];
  }

  // ═══ SPEECH BUBBLE ═══
  percy.say = function(text, duration) {
    if (percy.speechBubble && percy.speechBubble.parent) percy.speechBubble.parent.remove(percy.speechBubble);
    if (percy.speechTimeout) clearTimeout(percy.speechTimeout);
    var canvas = document.createElement('canvas'); canvas.width = 300; canvas.height = 50;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,9,10,0.95)'; ctx.beginPath(); ctx.roundRect(2, 2, 296, 46, 8); ctx.fill();
    ctx.strokeStyle = '#ff66cc'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.roundRect(2, 2, 296, 46, 8); ctx.stroke();
    ctx.fillStyle = '#d4d4d8'; ctx.font = '10px "JetBrains Mono",monospace'; ctx.textAlign = 'center'; ctx.fillText(text.substring(0, 40), 150, 30);
    var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
    var sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map:tex, transparent:true, depthTest:false, depthWrite:false }));
    sprite.scale.set(1.8, 0.3, 1); sprite.position.y = 0.7;
    percy.mesh.add(sprite); percy.speechBubble = sprite;
    percy.speechTimeout = setTimeout(function() { if (sprite.parent) sprite.parent.remove(sprite); percy.speechBubble = null; }, duration || 4000);
  };

  // ═══ BOOP DIAGNOSTICS ═══
  percy.boop = function() {
    if (!window.nodes) { console.log('[🐝 Percy] No field to BOOP yet!'); return; }
    var now = Date.now();
    if (now - percy.lastBoop < 3000) { percy.say('bzzz! Too soon! Wait 3s!', 2000); return; }
    percy.lastBoop = now;

    percy.say('🔍 BOOPING the field...', 3000);
    setTimeout(function() {
      var results = [];
      var nodes = window.nodes;
      
      // Check 1: Active nodes
      var active = nodes.filter(function(n) { return n.awareness > 0.001; });
      results.push({ test:'Active Nodes', value:active.length + ' / ' + nodes.length, rating:active.length > 500 ? '✅' : active.length > 0 ? '⚠️' : '❌' });
      
      // Check 2: Color spread
      var hues = new Set();
      nodes.forEach(function(n) {
        if (n.awareness > 0.01 && n.emissive) {
          var max = Math.max(n.emissive[0], n.emissive[1], n.emissive[2]);
          if (max > 0) hues.add(Math.round(max * 10) / 10);
        }
      });
      results.push({ test:'Color Spread', value:hues.size + ' unique hues', rating:hues.size > 10 ? '✅' : hues.size > 2 ? '⚠️' : '❌' });
      
      // Check 3: Lattice density
      var occupied = 0;
      nodes.forEach(function(n) { if (n.awareness > 0.3) occupied++; });
      var density = Math.round(occupied / nodes.length * 100);
      results.push({ test:'Field Density', value:density + '%', rating:density > 20 ? '✅' : density > 5 ? '⚠️' : '❌' });
      
      // Check 4: Awareness heat
      var maxAwareness = 0;
      nodes.forEach(function(n) { if (n.awareness > maxAwareness) maxAwareness = n.awareness; });
      results.push({ test:'Peak Awareness', value:Math.round(maxAwareness * 100) + '%', rating:maxAwareness > 0.5 ? '✅' : '⚠️' });
      
      // Check 5: Media presence
      var mediaType = window.mediaType || 'none';
      results.push({ test:'Media Loaded', value:mediaType, rating:mediaType !== 'none' ? '✅' : '⚠️' });

      // Check 6: Render check
      results.push({ test:'Renderer', value:!!window.renderer ? 'active' : 'missing', rating:!!window.renderer ? '✅' : '❌' });

      percy.boopResults = results;

      // Print console report
      console.log('%c🐝 PERCY BOOP — Tetrahexel Perception Check %c', 'color:#ff66cc;font-size:14px;', '');
      results.forEach(function(r) {
        console.log('%c  ' + r.rating + ' ' + r.test + ': %c' + r.value, 'color:' + (r.rating === '✅' ? '#3fb950' : r.rating === '⚠️' ? '#ffaa00' : '#ff4444'), 'color:#6b7280');
      });
      var passCount = results.filter(function(r) { return r.rating === '✅'; }).length;
      console.log('%c  🐝 ' + passCount + '/' + results.length + ' checks passed — sploominosity: ' + ('█'.repeat(passCount) + '░'.repeat(results.length - passCount)), 'color:#ff66cc');

      // Speech bubble summary
      percy.say(passCount + '/' + results.length + ' PASSED! ' + (passCount >= 5 ? 'The field is HEALTHY!! bzzz!! ✨' : 'Needs more nectar...'), 5000);
      percy._updateBillboard('🐝 Percy', '#ff66cc', passCount + '/' + results.length + ' BOOP passed');

      // Update HUDL media info
      var el = document.getElementById('hudl-active-nodes');
      if (el) el.textContent = active.length;
      if (window.updateStats) window.updateStats();
    }, 1000);
  };

  // ═══ CLICK TO BOOP ═══
  function setupClickBoop() {
    if (!window.renderer) { setTimeout(setupClickBoop, 1000); return; }
    var raycaster = new THREE.Raycaster();
    var mouse = new THREE.Vector2();
    window.renderer.domElement.addEventListener('click', function(e) {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(mouse, window.camera);
      var intersects = raycaster.intersectObject(percy.mesh, true);
      if (intersects.length > 0) percy.boop();
    });
  }

  // ═══ ANIMATION TICK ═══
  function percyAnimate() {
    if (!percy.active) return;
    wanderTick();
    requestAnimationFrame(percyAnimate);
  }

  // ═══ INIT ═══
  setTimeout(function() {
    spawnPercy();
    setupClickBoop();
    percyAnimate();
    window.percy = percy;
    console.log('[🐝 Percy] Perception bot online — click me in the 3D field to BOOP, or type percy.boop()');
  }, 3000);

  // ═══ PERCY PRESET — fills field with pink nectar ═══
  window.TETRA_PRESETS = window.TETRA_PRESETS || {};
  window.TETRA_PRESETS['Percy Nectar'] = function(nodes) {
    nodes.forEach(function(n, i) {
      var dist = Math.sqrt(n.pos[0]*n.pos[0] + n.pos[1]*n.pos[1] + n.pos[2]*n.pos[2]);
      var wave = Math.sin(dist * 0.4 + i * 0.01) * 0.5 + 0.5;
      n.emissive = [0.95, 0.35 + wave * 0.3, 0.7 + wave * 0.2, wave * 0.9];
      n.awareness = wave; n.scale = [0.04, 0.04 + wave * 0.12, 0.04];
    });
  };

})();
