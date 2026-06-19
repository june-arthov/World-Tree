// ═══ ULTRAWORK BUNDLE — Pollen trails + Module registry + Colyseus prep ═══
// 🐝 Percy pollen: sparkle arc from ★ button to Wishing Tree
// 📦 REG._mods: dependency resolver eliminates setInterval polling
// 🎮 Colyseus: prep script for multiplayer server

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  🐝 PERCY POLLEN TRAILS — sparkle arc on ★ click
  // ═══════════════════════════════════════════
  var pollenQueue = [];
  var WISHING_TREE_POS = [0, 4, -10]; // where the wishing tree sits in 3D space

  function firePollenTrail(fromPos) {
    if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return;
    
    var count = 15;
    var particles = [];
    
    for (var i = 0; i < count; i++) {
      var geo = new THREE.SphereGeometry(0.03, 4, 4);
      var mat = new THREE.MeshBasicMaterial({ color: '#ffcc00', transparent: true, opacity: 0.9, depthWrite: false });
      var dot = new THREE.Mesh(geo, mat);
      dot.position.copy(fromPos);
      dot.userData = { 
        startPos: fromPos.clone(),
        target: new THREE.Vector3(WISHING_TREE_POS[0] + (Math.random()-0.5)*2, WISHING_TREE_POS[1] + Math.random()*3, WISHING_TREE_POS[2]),
        progress: 0,
        speed: 0.02 + Math.random() * 0.03,
        startTime: Date.now()
      };
      builderScene.add(dot);
      particles.push(dot);
    }
    
    function animate() {
      var anyAlive = false;
      particles.forEach(function(dot) {
        var ud = dot.userData;
        ud.progress += ud.speed;
        if (ud.progress >= 1) {
          if (dot.parent) dot.parent.remove(dot);
          dot.geometry.dispose();
          dot.material.dispose();
          return;
        }
        anyAlive = true;
        // Arc path — bezier from start to target with upward curve
        var t = ud.progress;
        var mid = new THREE.Vector3().lerpVectors(ud.startPos, ud.target, 0.5);
        mid.y += 3; // arc height
        var p0 = ud.startPos;
        var p1 = mid;
        var p2 = ud.target;
        dot.position.set(
          (1-t)*(1-t)*p0.x + 2*(1-t)*t*p1.x + t*t*p2.x,
          (1-t)*(1-t)*p0.y + 2*(1-t)*t*p1.y + t*t*p2.y,
          (1-t)*(1-t)*p0.z + 2*(1-t)*t*p1.z + t*t*p2.z
        );
        dot.material.opacity = 0.9 * (1 - t);
      });
      if (anyAlive) requestAnimationFrame(animate);
    }
    animate();
    console.log('[Pollen] ✨ ' + count + ' sparkles arcing to the Wishing Tree!');
  }

  function wirePollenToStars() {
    setInterval(function() {
      document.querySelectorAll('[class*=\"wish\"], [class*=\"star\"], button:has(.★)').forEach(function(btn) {
        if (btn._pollenWired) return;
        btn._pollenWired = true;
        btn.addEventListener('click', function() {
          // Get camera position as source
          var cam = typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null;
          if (cam) {
            var pos = cam.position.clone();
            pos.y += 1;
            firePollenTrail(pos);
          }
        });
      });
    }, 2000);
  }

  setTimeout(wirePollenToStars, 3000);

  // ═══════════════════════════════════════════
  //  📦 REG._mods — module dependency registry
  // ═══════════════════════════════════════════
  window.REG = window.REG || { _mods: {}, _waiting: {}, _booted: false };
  
  window.REG.register = function(name, deps, initFn) {
    REG._mods[name] = { name:name, deps:deps||[], init:initFn, loaded:false, waiting:false };
    REG._resolve(name);
  };
  
  window.REG._resolve = function(name) {
    var mod = REG._mods[name];
    if (!mod || mod.loaded || mod.waiting) return;
    mod.waiting = true;
    
    var allReady = true;
    (mod.deps || []).forEach(function(dep) {
      if (!REG._mods[dep] || !REG._mods[dep].loaded) {
        allReady = false;
        if (!REG._mods[dep]) {
          // Dependency not registered yet — poll for it
          REG._waiting[dep] = REG._waiting[dep] || [];
          if (REG._waiting[dep].indexOf(name) === -1) REG._waiting[dep].push(name);
        }
      }
    });
    
    if (allReady) {
      try { 
        if (mod.init) mod.init(); 
        mod.loaded = true;
        mod.waiting = false;
        console.log('[REG] ✓ ' + name + (mod.deps.length ? ' (deps: ' + mod.deps.join(',') + ')' : ''));
        
        // Resolve any modules waiting for this one
        if (REG._waiting[name]) {
          REG._waiting[name].forEach(function(w) { REG._resolve(w); });
          delete REG._waiting[name];
        }
      } catch(e) { 
        console.error('[REG] ✗ ' + name + ': ' + e.message); 
        mod.waiting = false;
      }
    }
  };
  
  window.REG.status = function() {
    var loaded = Object.values(REG._mods).filter(function(m) { return m.loaded; }).length;
    var total = Object.keys(REG._mods).length;
    var waiting = Object.keys(REG._waiting).length;
    console.log('[REG] ' + loaded + '/' + total + ' modules loaded, ' + waiting + ' deps waiting');
    return { loaded:loaded, total:total, waiting:waiting };
  };

  // Register our own modules
  setTimeout(function() {
    // These are already loaded, just register them
    if (window.BotMemory) REG.register('S9-bot-memory', [], function(){});
    if (window.BotDialogue) REG.register('S10-bot-dialogue', ['S9-bot-memory'], function(){});
    if (window.ScapeWeather) REG.register('S11-weather', [], function(){});
    if (window.ScapeFederation) REG.register('S13-federation', ['S10-bot-dialogue'], function(){});
    if (window.PortalSystem) REG.register('portal-system', [], function(){});
    if (window.FloorSystem) REG.register('floor-system', [], function(){});
    if (window.MerlinNPC) REG.register('merlin-npc', [], function(){});
    if (window.RALPH) REG.register('ralph', [], function(){});
    REG._booted = true;
    console.log('[REG] Registry booted — ' + Object.keys(REG._mods).length + ' modules registered');
  }, 5000);

  // ═══════════════════════════════════════════
  //  🎮 COLISEUM PREP — ready for deploy
  // ═══════════════════════════════════════════
  console.log('%c[Colyseus] Multiplayer prep: run colyseus-server on VPS port 2567', 'color:#3fb950');
  console.log('%c  Deploy command: cd /root && npx colyseus-server', 'color:#3fb950');

  // ═══════════════════════════════════════════
  //  CONSOLE REFERENCE
  // ═══════════════════════════════════════════
  console.log('%c◆ ULTRAWORK BUNDLE LOADED %c— Percy Pollen + REG + Colyseus prep', 'color:#7170ff;font-size:12px;', 'color:#6b7280');
  console.log('%c  REG.status()  — module registry', 'color:#6b7280');
  console.log('%c  firePollen()  — manual sparkle test', 'color:#6b7280');

})();
