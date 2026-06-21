// ═══ MATRIX PRO — Minimap · Trail Mode · Batch Ops · Performance ═══
(function() {
  if (window._matrixPro) return; window._matrixPro = true;

  var PR = {
    trailOn: false, trailPoints: [], trailMax: 80,
    minimapOn: false, minimapCanvas: null, minimapCtx: null,
    batchMode: false, batchSelection: new Set(),
  };

  // ═══ SIGNAL TRAIL MODE ═══
  PR.toggleTrails = function() {
    PR.trailOn = !PR.trailOn;
    if (!PR.trailOn) {
      // Clear trail visuals
      PR.trailPoints.forEach(function(tp) { if (tp.mesh && tp.mesh.parent) tp.mesh.parent.remove(tp.mesh); });
      PR.trailPoints = [];
    }
    console.log('[Pro] Trails: ' + (PR.trailOn ? 'ON' : 'OFF'));
  };

  function addTrailPoint(x, y, z, hue) {
    if (!PR.trailOn || !window.scene || typeof THREE === 'undefined') return;
    var geo = new THREE.SphereGeometry(0.06, 4, 4);
    var mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(hue, 0.9, 0.6), transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending });
    var mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.userData = { life: 1, decay: 0.005 + Math.random() * 0.015 };
    window.scene.add(mesh);
    PR.trailPoints.push({ mesh: mesh, life: 1 });
    if (PR.trailPoints.length > PR.trailMax) {
      var old = PR.trailPoints.shift();
      if (old.mesh && old.mesh.parent) old.mesh.parent.remove(old.mesh);
    }
  }

  // Hook trail into fireAt
  setTimeout(function() {
    if (!window.Matrix) return;
    var origFire = window.Matrix.fireAt;
    window.Matrix.fireAt = function(ix, iy, iz, color) {
      origFire.apply(this, arguments);
      if (PR.trailOn) {
        var d = window.Matrix.diodes[iz * window.Matrix.G * window.Matrix.G + iy * window.Matrix.G + ix];
        if (d) { addTrailPoint(d.x, d.y, d.z, d.hue);
          // Also trail cavity connections
          d.cavs.forEach(function(c, j) {
            setTimeout(function() { if (c) addTrailPoint(c.x, c.y, c.z, c.hue); }, j * 200);
          });
        }
      }
    };
  }, 2000);

  // ═══ MINIMAP ═══
  PR.initMinimap = function() {
    PR.minimapCanvas = document.createElement('canvas');
    PR.minimapCanvas.width = 120; PR.minimapCanvas.height = 120;
    PR.minimapCanvas.style.cssText = 'position:fixed;bottom:50px;left:10px;z-index:100;border:1px solid rgba(113,112,255,0.15);border-radius:60px;cursor:pointer;';
    PR.minimapCanvas.title = 'Minimap — click to teleport camera';
    PR.minimapCtx = PR.minimapCanvas.getContext('2d');
    document.body.appendChild(PR.minimapCanvas);
    PR.minimapOn = true;

    PR.minimapCanvas.addEventListener('click', function(e) {
      if (!window.Matrix || !window.camera || !window.controls) return;
      var rect = PR.minimapCanvas.getBoundingClientRect();
      var cx = (e.clientX - rect.left) / 120 * 2 - 1; // -1 to 1
      var cy = -(e.clientY - rect.top) / 120 * 2 + 1;
      var hg = window.Matrix.G * window.Matrix.C / 2;
      window.controls.target.set(cx * hg, 0, cy * hg);
      window.camera.position.set(cx * hg + 5, 8, cy * hg + 5);
      window.controls.update();
    });

    setInterval(function() {
      if (!PR.minimapOn || !PR.minimapCtx || !window.Matrix) return;
      var ctx = PR.minimapCtx, M = window.Matrix;
      ctx.fillStyle = 'rgba(8,9,10,0.9)'; ctx.beginPath(); ctx.arc(60,60,58,0,Math.PI*2); ctx.fill();
      
      M.diodes.forEach(function(d) {
        var hg = M.G * M.C / 2;
        var mx = 60 + (d.x / hg) * 55;
        var my = 60 + (d.z / hg) * 55;
        var a = Math.min(1, d.emission * 0.8 + 0.1);
        ctx.fillStyle = 'hsla(' + (d.hue*360) + ',90%,' + (30+d.emission*60) + '%,' + a + ')';
        ctx.fillRect(mx, my, 2, 2);
      });

      // Camera position indicator
      if (window.camera) {
        var hg = M.G * M.C / 2;
        var cx = 60 + (window.camera.position.x / hg) * 55;
        var cy = 60 + (window.camera.position.z / hg) * 55;
        ctx.strokeStyle = '#7170ff'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI*2); ctx.stroke();
      }
    }, 500);
  };

  // ═══ BATCH SELECT MODE ═══
  PR.toggleBatch = function() {
    PR.batchMode = !PR.batchMode;
    console.log('[Pro] Batch mode: ' + (PR.batchMode ? 'ON — shift+click to select multiple' : 'OFF'));
  };

  // ═══ PERFORMANCE MODE ═══
  window._perfMode = false;
  window._togglePerf = function() {
    window._perfMode = !window._perfMode;
    if (window.Matrix) {
      if (!window._perfMode) {
        // Restore full detail
        window.Matrix.setGrid(window.Matrix.G);
      } else {
        // Reduce to smaller grid for performance
        window.Matrix.setGrid(8);
      }
    }
    console.log('[Pro] Performance mode: ' + (window._perfMode ? 'ON (8³ grid)' : 'OFF'));
  };

  // ═══ TRAIL DECAY TICK ═══
  function trailTick() {
    for (var i = PR.trailPoints.length-1; i >= 0; i--) {
      var tp = PR.trailPoints[i];
      tp.life -= tp.mesh.userData.decay;
      if (tp.life <= 0) { if (tp.mesh.parent) tp.mesh.parent.remove(tp.mesh); PR.trailPoints.splice(i,1); continue; }
      tp.mesh.material.opacity = tp.life * 0.6;
      tp.mesh.scale.setScalar(tp.life);
    }
    requestAnimationFrame(trailTick);
  }

  // ═══ ADD BUTTONS TO HUD ═══
  function addHudButtons() {
    var btns = [
      { label:'✨ Trail', fn:function(){PR.toggleTrails();this.style.color=PR.trailOn?'#3fb950':'#4a505c';} },
      { label:'🔲 Batch', fn:PR.toggleBatch },
      { label:'⚡ Perf', fn:window._togglePerf },
    ];
    var hud = document.getElementById('hud');
    if (!hud) { setTimeout(addHudButtons, 1000); return; }
    btns.forEach(function(b) {
      var btn = document.createElement('button'); btn.textContent = b.label;
      btn.style.cssText = 'margin-left:4px;background:transparent;color:#4a505c;border:1px solid transparent;border-radius:5px;padding:4px 10px;cursor:pointer;font:8px monospace;';
      btn.addEventListener('click', function() { b.fn.call(btn); });
      hud.appendChild(btn);
    });
  }

  // ═══ UI POLISH: STATUS INDICATORS ═══
  function addStatusBar() {
    var bar = document.createElement('div');
    bar.id = 'status-indicators';
    bar.style.cssText = 'position:fixed;bottom:50px;right:16px;z-index:100;display:flex;gap:6px;font-size:7px;color:#4a505c;';
    bar.innerHTML = '<span id="si-trail" style="opacity:0.3;">✨</span><span id="si-batch" style="opacity:0.3;">🔲</span><span id="si-audio" style="opacity:0.3;">🎵</span><span id="si-perf" style="opacity:0.3;">⚡</span>';
    document.body.appendChild(bar);
    setInterval(function() {
      document.getElementById('si-trail').style.opacity = PR.trailOn ? '1' : '0.3';
      document.getElementById('si-batch').style.opacity = PR.batchMode ? '1' : '0.3';
      document.getElementById('si-perf').style.opacity = window._perfMode ? '1' : '0.3';
    }, 1000);
  }

  // ═══ INIT ═══
  setTimeout(function() {
    PR.initMinimap(); addHudButtons(); addStatusBar(); trailTick();
  }, 3000);

  console.log('[Matrix Pro] Signal trails · Minimap · Batch mode · Perf mode');
})();
