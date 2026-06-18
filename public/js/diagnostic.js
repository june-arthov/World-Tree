// ═══ DIRECT DIAGNOSTIC — test builderScene + builderRenderer directly ═══
// FOV works → builderCamera IS active. But wireframe/fog/light don't.
// Why? Let's test.

(function() {
  'use strict';

  function runDiagnostic() {
    var report = ['🔬 DIRECT DIAGNOSTIC', ''];

    // 1: Check builderScene
    if (typeof builderScene === 'undefined' || !builderScene) {
      report.push('❌ builderScene is undefined');
  
    // Also test ALL scenes (including bot scenes)
    var allScenes = [];
    if (typeof builderScene !== "undefined" && builderScene) allScenes.push({name:"builderScene", scene: builderScene});
    for (var k in window) {
      try { if (window[k] && window[k].isScene && !allScenes.find(function(s){return s.scene===window[k];})) allScenes.push({name:k,scene:window[k]}); } catch(e) {}
    }
    var wireframed = 0;
    allScenes.forEach(function(s) {
      s.scene.traverse(function(o) {
        if (o.material && o.material.wireframe !== undefined) {
          o.material.wireframe = !o.material.wireframe; wireframed++;
        }
      });
    });
    report.push("🧪 Wireframe toggled on " + wireframed + " meshes across " + allScenes.length + " scenes — visible? (reverting in 3s)");
    setTimeout(function() {
      allScenes.forEach(function(s) {
        s.scene.traverse(function(o) { if (o.material && o.material.wireframe !== undefined) o.material.wireframe = !o.material.wireframe; });
      });
    }, 3000);

    showReport(report); return;
    }
    var children = 0; builderScene.traverse(function() { children++; });
    report.push('✅ builderScene has ' + children + ' objects');

    // 2: Find first mesh with material
    var mesh = null;
    builderScene.traverse(function(o) {
      if (!mesh && o.isMesh && o.material && o.material.color) mesh = o;
    });
    if (mesh) {
      report.push('✅ Found mesh: ' + (mesh.name || 'unnamed') + ' color: #' + mesh.material.color.getHexString());
      
      // TEST: change color
      var origColor = mesh.material.color.getHex();
      mesh.material.color.set(0xff0000); // RED
      report.push('🧪 Changed mesh color to RED — do you see it? (reverting in 3s)');
      setTimeout(function() {
        mesh.material.color.setHex(origColor);
      }, 3000);
    } else {
      report.push('❌ No mesh with material.color found in builderScene');
    }

    // 3: Check fog
    if (builderScene.fog) {
      report.push('✅ Scene has fog: ' + (builderScene.fog.constructor.name) + ' density:' + builderScene.fog.density);
      var origDensity = builderScene.fog.density;
      builderScene.fog.density = 0.1;
      report.push('🧪 Set fog density to 0.1 — scene should be very foggy (reverting in 3s)');
      setTimeout(function() { builderScene.fog.density = origDensity; }, 3000);
    } else {
      report.push('⚠️ No fog on builderScene — creating one');
      builderScene.fog = new THREE.FogExp2('#ff0000', 0.05);
      report.push('🧪 Created RED fog at density 0.05 — do you see red haze?');
    }

    // 4: Check ambient light 
    var ambientFound = false;
    builderScene.traverse(function(o) {
      if (o.isAmbientLight && !ambientFound) {
        ambientFound = true;
        report.push('✅ Found ambient light: intensity ' + o.intensity + ' color #' + o.color.getHexString());
        var origIntensity = o.intensity;
        o.intensity = 3;
        report.push('🧪 Set ambient to 3x — scene should be very bright (reverting in 3s)');
        setTimeout(function() { o.intensity = origIntensity; }, 3000);
      }
    });
    if (!ambientFound) {
      report.push('⚠️ No ambient light in builderScene — adding one');
      var al = new THREE.AmbientLight(0xffffff, 2);
      builderScene.add(al);
      report.push('🧪 Added bright white ambient light — scene should be very bright');
    }

    // 5: Check builderRenderer
    if (typeof builderRenderer !== 'undefined' && builderRenderer) {
      report.push('✅ builderRenderer: ' + builderRenderer.domElement.width + 'x' + builderRenderer.domElement.height);
      
      // Check if there are multiple renderers
      var rendererCount = 0;
      for (var k in window) {
        try { if (window[k] && window[k].isWebGLRenderer) rendererCount++; } catch(e) {}
      }
      report.push('   Renderers detected: ' + rendererCount);
    } else {
      report.push('❌ builderRenderer is undefined');
    }

    // 6: Check if canvas is actually being rendered by builderRenderer
    var canvas = builderRenderer ? builderRenderer.domElement : null;
    if (canvas) {
      report.push('   Canvas in DOM: ' + (document.body.contains(canvas) ? 'YES' : 'NO'));
      report.push('   Canvas visible: ' + (canvas.style.display !== 'none' ? 'YES' : 'NO (hidden)'));
    }


    // Also test ALL scenes (including bot scenes)
    var allScenes = [];
    if (typeof builderScene !== "undefined" && builderScene) allScenes.push({name:"builderScene", scene: builderScene});
    for (var k in window) {
      try { if (window[k] && window[k].isScene && !allScenes.find(function(s){return s.scene===window[k];})) allScenes.push({name:k,scene:window[k]}); } catch(e) {}
    }
    var wireframed = 0;
    allScenes.forEach(function(s) {
      s.scene.traverse(function(o) {
        if (o.material && o.material.wireframe !== undefined) {
          o.material.wireframe = !o.material.wireframe; wireframed++;
        }
      });
    });
    report.push("🧪 Wireframe toggled on " + wireframed + " meshes across " + allScenes.length + " scenes — visible? (reverting in 3s)");
    setTimeout(function() {
      allScenes.forEach(function(s) {
        s.scene.traverse(function(o) { if (o.material && o.material.wireframe !== undefined) o.material.wireframe = !o.material.wireframe; });
      });
    }, 3000);

    showReport(report);
  }

  function showReport(report) {
    var text = report.join('\n');
    console.log(text);
    
    if (window.Panel && window.Panel.create) {
      window.Panel.create('diagnostic', { icon:'🔬', title:'DIRECT DIAGNOSTIC', accent:'#cc5555', width:450, height:400 });
      window.Panel.setContent('diagnostic', '<pre style="color:#ccc;font-size:9px;font-family:monospace;white-space:pre-wrap;">' + text + '</pre>');
      window.Panel.toggle('diagnostic');
    } else {
      alert(text);
    }
  }

  // Auto-run after scene load
  setTimeout(function() {
    if (typeof builderScene !== 'undefined' && builderScene) {
      runDiagnostic();
    } else {
      console.log('[Diagnostic] builderScene not ready — waiting...');
      var iv = setInterval(function() {
        if (typeof builderScene !== 'undefined' && builderScene) { clearInterval(iv); runDiagnostic(); }
      }, 2000);
    }
  }, 8000);

  window._runDiagnostic = runDiagnostic;
  console.log('[Diagnostic] Loaded — tests builderScene/builderRenderer directly');
})();
