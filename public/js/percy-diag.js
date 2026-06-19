// ═══ PERCY DIAGNOSTIC — Screencapture + Analyze + Fix Plan ═══
// Captures canvas state, checks every module, reports what works
(function() {
  'use strict';

  var results = { passed:[], failed:[], warnings:[], scenes:0, cameras:0, renderers:0, modules:0, globals:[],
    canvas:null, canvasSize:null, pixelSample:null };

  function addPass(test) { results.passed.push(test); }
  function addFail(test) { results.failed.push(test); }
  function addWarn(test) { results.warnings.push(test); }

  // ═══════════════════════════════════════════ PHASE 1: SCENE DISCOVERY ══════════════════════════════════
  function discoverScenes() {
    var keys = Object.keys(window);
    for (var i = 0; i < keys.length; i++) {
      try {
        var v = window[keys[i]];
        if (!v || typeof v !== 'object') continue;
        if (v.isScene && v.children) { results.scenes++; results.globals.push({name:keys[i],type:'Scene',children:v.children.length}); }
        else if (v.isPerspectiveCamera || v.isOrthographicCamera) { results.cameras++; results.globals.push({name:keys[i],type:'Camera',fov:v.fov||0,pos:[v.position.x,v.position.y,v.position.z]}); }
        else if (v.isWebGLRenderer && v.domElement) { results.renderers++; results.globals.push({name:keys[i],type:'Renderer',canvas:v.domElement.tagName}); }
      } catch(e) {}
    }
    results.modules = document.querySelectorAll('script[src*="js/"]').length;
    if (results.scenes >= 1) addPass('Scenes: '+results.scenes); else addFail('No scene found!');
    if (results.cameras >= 1) addPass('Cameras: '+results.cameras); else addFail('No camera found!');
    if (results.renderers >= 1) addPass('Renderers: '+results.renderers); else addFail('No renderer found!');
  }

  // ═══════════════════════════════════════════ PHASE 2: CANVAS CAPTURE ═══════════════════════════════════
  function captureCanvas() {
    var canvas = document.querySelector('canvas:not([id*=gaussian]):not([id*=navigator])');
    if (!canvas) { addFail('No canvas element found'); return; }
    results.canvas = canvas.tagName;
    results.canvasSize = canvas.width + 'x' + canvas.height;
    
    try {
      var ctx = canvas.getContext('2d') || canvas.getContext('webgl') || canvas.getContext('webgl2');
      if (ctx && ctx.isContextLost && ctx.isContextLost()) { addFail('WebGL context LOST!'); return; }
      addPass('Canvas: '+results.canvasSize+' ('+(ctx?'WebGL':'?')+')');
    } catch(e) { addFail('Canvas access error: '+e.message); }

    // Pixel sample from center
    try {
      var tempCanvas = document.createElement('canvas'); tempCanvas.width = 1; tempCanvas.height = 1;
      var tctx = tempCanvas.getContext('2d'); tctx.drawImage(canvas, canvas.width/2, canvas.height/2, 1, 1, 0, 0, 1, 1);
      var pixel = tctx.getImageData(0, 0, 1, 1).data;
      results.pixelSample = [pixel[0], pixel[1], pixel[2], pixel[3]];
      addPass('Pixel center: rgba('+results.pixelSample.join(',')+')');
    } catch(e) {
      results.pixelSample = null;
      addWarn('Could not sample pixel (cross-origin or WebGL)');
    }
  }

  // ═══════════════════════════════════════════ PHASE 3: MODULE HEALTH ════════════════════════════════════
  function checkModules() {
    var checks = [
      ['activeScene', 'Active scene exposed'],
      ['activeCamera', 'Active camera exposed'],
      ['builderScene', 'Builder scene'],
      ['builderCamera', 'Builder camera'],
      ['builderRenderer', 'Builder renderer'],
      ['MyScape', 'MyScape personal space'],
      ['PirateRadio', 'Pirate Radio'],
      ['SplatLoader', 'Gaussian splat loader'],
      ['HEVEN', 'HEVEN optimizer'],
      ['CameraX10', 'Camera X10'],
      ['BotsX10', 'Bots X10'],
      ['ExportX10', 'Export X10'],
      ['UIX10', 'UI X10'],
      ['PerfX10', 'Perf X10'],
      ['HealthScore', 'Health Score'],
      ['QuickBar', 'Quick action bar'],
      ['TemplateCards', 'Template cards'],
      ['Guide', 'Guide overlay'],
      ['Validate', 'Validation'],
      ['WishingTree', 'Wishing Tree'],
      ['Flock', 'Flock swarm'],
      ['CamPath', 'Camera path'],
      ['UndoStack', 'Undo/Redo'],
      ['BackupSlots', 'Backup slots'],
      ['SceneFade', 'Scene transitions'],
      ['Weather', 'Weather system'],
      ['DayCycle', 'Day/Night cycle'],
      ['TeleGates', 'Teleport gates'],
      ['Grove', 'Dreamseed grove'],
      ['MirrorRoom', 'Mirror room'],
      ['PortalAnim', 'Portal animations'],
      ['HoverGlow', 'Hover glow'],
    ];
    var pass = 0, fail = 0, partial = 0;
    checks.forEach(function(c) {
      var v = window[c[0]];
      if (v !== undefined && v !== null) { pass++; addPass('✅ ' + c[1]); }
      else if (typeof c[0] === 'string' && window[c[0]] === undefined) { fail++; addFail('❌ ' + c[1]); }
      else { partial++; addWarn('⚠️ ' + c[1] + ' (partial)'); }
    });
    results.moduleChecks = { pass: pass, fail: fail, partial: partial, total: checks.length };
  }

  // ═══════════════════════════════════════════ PHASE 4: FUNCTIONALITY TEST ═══════════════════════════════
  function testFunctions() {
    var S = window.activeScene || (typeof builderScene !== 'undefined' && builderScene ? builderScene : null);
    var C = window.activeCamera || (typeof builderCamera !== 'undefined' && builderCamera ? builderCamera : null);

    // Test: can we modify scene?
    if (S) {
      try {
        var bg = S.background;
        S.background = new THREE.Color(0xff0000);
        setTimeout(function() { S.background = bg; }, 100);
        addPass('Scene background modifiable');
      } catch(e) { addFail('Scene background: ' + e.message); }

      try {
        var mat = new THREE.MeshBasicMaterial({ wireframe: true, color: 0x00ff88 });
        S.overrideMaterial = mat;
        setTimeout(function() { S.overrideMaterial = null; }, 100);
        addPass('Wireframe overrideMaterial applied');
      } catch(e) { addFail('Wireframe: ' + e.message); }

      addPass('Scene children: ' + S.children.length);
    }

    if (C) {
      try {
        var origFov = C.fov;
        C.fov = 100;
        C.updateProjectionMatrix();
        setTimeout(function() { C.fov = origFov; C.updateProjectionMatrix(); }, 100);
        addPass('Camera FOV modifiable');
      } catch(e) { addFail('Camera FOV: ' + e.message); }
    }
  }

  // ═══════════════════════════════════════════ PHASE 5: FIX PLAN ══════════════════════════════════════════
  function generatePlan() {
    var plan = [];
    if (results.failed.length > 0) {
      plan.push('🔴 CRITICAL FIXES:');
      results.failed.forEach(function(f) { plan.push('  → ' + f); });
    }
    if (results.warnings.length > 0) {
      plan.push('🟡 WARNINGS:');
      results.warnings.forEach(function(w) { plan.push('  → ' + w); });
    }
    if (results.scenes > 1) plan.push('⚙️ Multiple scenes detected — need to identify active one');
    if (results.cameras > 1) plan.push('⚙️ Multiple cameras — need camera switcher');
    if (!results.canvasSize || results.canvasSize === '0x0') plan.push('🔴 Canvas is 0x0 — renderer not rendering');
    if (results.moduleChecks && results.moduleChecks.fail > 10) plan.push('🔴 Many modules missing — module loader needed');
    return plan;
  }

  // ═══════════════════════════════════════════ RUN + REPORT ════════════════════════════════════════════════
  function run() {
    console.log('🐝 PERCY DIAGNOSTIC — Starting...');
    console.log('═══════════════════════════════════');
    
    discoverScenes();
    console.log('Scenes:', results.scenes, '| Cameras:', results.cameras, '| Renderers:', results.renderers);
    
    setTimeout(function() {
      captureCanvas();
      console.log('Canvas:', results.canvasSize || 'NOT FOUND');
    }, 500);

    setTimeout(function() {
      checkModules();
      console.log('Modules:', results.moduleChecks.pass + ' pass, ' + results.moduleChecks.fail + ' fail');
    }, 1000);

    setTimeout(function() {
      testFunctions();
      var plan = generatePlan();
      
      console.log('═══════════════════════════════════');
      console.log('🐝 PERCY REPORT');
      console.log('═══════════════════════════════════');
      results.passed.forEach(function(p) { console.log('✅ ' + p); });
      results.failed.forEach(function(f) { console.error('❌ ' + f); });
      results.warnings.forEach(function(w) { console.warn('⚠️ ' + w); });
      console.log('---');
      console.log('📋 FIX PLAN:');
      plan.forEach(function(p) { console.log(p); });
      console.log('---');
      console.log('📊 Score:', results.passed.length, '/', results.passed.length + results.failed.length + results.warnings.length);
      console.log('═══════════════════════════════════');

      results.plan = plan;
      results.timestamp = Date.now();
      
      // Show panel if available
      if (window.Panel && window.Panel.create) {
        window.Panel.create('percy-diag', { icon:'🐝', title:'PERCY DIAGNOSTIC', accent:'#55bb77', width: 400, height: 500 });
        var h = '<div style=color:#55bb77;font-size:12px;font-weight:600;>🐝 PERCY DIAGNOSTIC</div>';
        h += '<div style=color:#888;font-size:9px;margin:4px 0;>Scenes:'+results.scenes+' Cameras:'+results.cameras+' Renderers:'+results.renderers+'</div>';
        h += '<div style=color:#888;font-size:9px;>Canvas:'+(results.canvasSize||'?')+' Module checks:'+(results.moduleChecks?results.moduleChecks.pass+'/'+results.moduleChecks.total:'?')+'</div>';
        h += '<div style=margin:8px 0;>';
        results.passed.slice(0,10).forEach(function(p) { h += '<div style=color:#5f7;font-size:8px;>✅ '+p+'</div>'; });
        results.failed.forEach(function(f) { h += '<div style=color:#f55;font-size:8px;>❌ '+f+'</div>'; });
        h += '</div>';
        h += '<div style=color:#d4af37;font-size:9px;margin-top:8px;>📋 FIX PLAN:</div>';
        var plan = results.plan || [];
        plan.forEach(function(p) { h += '<div style=color:#ccc;font-size:8px;padding:2px 0;>'+p+'</div>'; });
        h += '<div style=margin-top:8px;display:flex;gap:4px;><button class=scape-btn green style=font-size:8px;flex:1; onclick="window._percyRun()">🔄 Re-run</button><button class=scape-btn style=font-size:8px;flex:1; onclick="if(window.moduleHealthReport)moduleHealthReport()">📊 Health</button></div>';
        window.Panel.setContent('percy-diag', h);
        window.Panel.toggle('percy-diag');
      }

      if (window.TaskBar) window.TaskBar.done('Percy: ' + results.passed.length + '/' + (results.passed.length + results.failed.length));
    }, 2000);

    return results;
  }

  window._percyResults = results;
  window._percyRun = run;
  window._percyReport = function() { return results; };

  console.log('🐝 Percy Diagnostic loaded. Run window._percyRun()');
})();
