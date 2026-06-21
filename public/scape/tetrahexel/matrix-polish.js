// ═══ MATRIX POLISH — Wireframe fix + Stats + Keyboard + Particles + Sound ═══
(function() {
  if (window._matrixPolish) return; window._matrixPolish = true;

  var P = {
    // ═══ WIREFRAME ON INSTANCED MESH ═══
    wireframeOn: false,
    toggleWireframe: function() {
      P.wireframeOn = !P.wireframeOn;
      if (window.Matrix && window.Matrix.mesh) {
        window.Matrix.mesh.material.wireframe = P.wireframeOn;
        window.Matrix.mesh.material.needsUpdate = true;
        // Also toggle bloom visibility
        if (window.Matrix.bloom) {
          window.Matrix.bloom.visible = !P.wireframeOn;
        }
      }
      console.log('[Polish] Wireframe: ' + (P.wireframeOn ? 'ON' : 'OFF'));
    },

    // ═══ LIVE STATS DISPLAY ═══
    statsEl: null,
    initStats: function() {
      if (P.statsEl) return;
      P.statsEl = document.createElement('div');
      P.statsEl.id = 'live-stats';
      P.statsEl.style.cssText = 'position:fixed;top:10px;left:10px;z-index:100;color:#4a505c;font:7px monospace;line-height:1.8;pointer-events:none;';
      P.statsEl.innerHTML = '<div id="st-grid">GRID: 16³</div><div id="st-total">4096 diodes</div><div id="st-live">0 active</div><div id="st-fps2">60 FPS</div><div id="st-nanite">Nanite: OFF</div>';
      document.body.appendChild(P.statsEl);
      setInterval(function() {
        if (!window.Matrix) return;
        var M = window.Matrix;
        document.getElementById('st-grid').textContent = 'GRID: '+M.G+'³';
        document.getElementById('st-total').textContent = M.diodes.length+' diodes';
        document.getElementById('st-live').textContent = M.diodes.filter(function(d){return d.active;}).length+' active';
        document.getElementById('st-fps2').textContent = M.fps+' FPS';
        document.getElementById('st-nanite').textContent = 'Nanite: '+(window._naniteOn?'ON':'OFF');
      }, 500);
    },

    // ═══ KEYBOARD SHORTCUTS ═══
    shortcuts: {
      '1': function() { window.Matrix && Matrix.setGrid(8); },
      '2': function() { window.Matrix && Matrix.setGrid(16); },
      '3': function() { window.Matrix && Matrix.setGrid(20); },
      'r': function() { window.Matrix && Matrix.fireRandom(); },
      'a': function() { window.Matrix && Matrix.fireAll(); },
      'w': function() { window.Matrix && Matrix.fireWave(); },
      's': function() { window.Matrix && Matrix.fireSpiral(); },
      'c': function() { window.Matrix && Matrix.clearAll(); },
      'f': function() { var c=document.querySelector('canvas');if(c)c.requestFullscreen(); },
      'p': function() { window.percy && percy.boop(); },
      't': function() { window._mcTauModeLive && _mcTauModeLive('Cycle'); },
      'n': function() { window._mcNaniteToggle && _mcNaniteToggle(); },
      'h': function() { window._mcHarmonicApply && _mcHarmonicApply(); },
      'w': function() { P.toggleWireframe(); if(window._mcToggle)_mcToggle('wireframe'); },
      'e': function() { window._mcExport && _mcExport(); },
      'i': function() { window._mcImport && _mcImport(); },
    },
    initKeyboard: function() {
      window.addEventListener('keydown', function(e) {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
        var fn = P.shortcuts[e.key.toLowerCase()];
        if (fn) { fn(); e.preventDefault(); }
      });
    },

    // ═══ PARTICLE BURSTS ON SIGNAL ═══
    burstPool: [],
    initBursts: function() {
      // Hook into fireAt
      setTimeout(function() {
        if (!window.Matrix) return;
        var origFire = window.Matrix.fireAt;
        window.Matrix.fireAt = function(ix, iy, iz, color) {
          origFire.apply(this, arguments);
          P.spawnBurst(ix, iy, iz);
        };
      }, 2000);
    },
    spawnBurst: function(ix, iy, iz) {
      if (!window.scene || typeof THREE === 'undefined' || !window.Matrix) return;
      var M = window.Matrix;
      var d = M.diodes[iz * M.G * M.G + iy * M.G + ix];
      if (!d) return;

      var count = 8;
      for (var i = 0; i < count; i++) {
        var geo = new THREE.SphereGeometry(0.03, 4, 4);
        var mat = new THREE.MeshBasicMaterial({ color: new THREE.Color().setHSL(d.hue, 0.9, 0.7), transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
        var particle = new THREE.Mesh(geo, mat);
        particle.position.set(d.x, d.y, d.z);
        var angle = (i/count) * Math.PI * 2;
        particle.userData = { vel: [Math.cos(angle)*0.03, (Math.random()-0.5)*0.04, Math.sin(angle)*0.03], life: 1 };
        window.scene.add(particle);
        P.burstPool.push(particle);
        if (P.burstPool.length > 200) { var old = P.burstPool.shift(); if (old.parent) old.parent.remove(old); }
      }
    },
    updateBursts: function() {
      for (var i = P.burstPool.length-1; i >= 0; i--) {
        var bp = P.burstPool[i];
        bp.userData.life -= 0.03;
        if (bp.userData.life <= 0) { if (bp.parent) bp.parent.remove(bp); P.burstPool.splice(i,1); continue; }
        bp.position.x += bp.userData.vel[0];
        bp.position.y += bp.userData.vel[1];
        bp.position.z += bp.userData.vel[2];
        bp.material.opacity = bp.userData.life;
        bp.scale.setScalar(bp.userData.life * 1.5);
      }
    },

    // ═══ SOUND REACTIVE MODE (Web Audio) ═══
    audioCtx: null, audioAnalyser: null, audioData: null, audioOn: false,
    initAudio: function() {
      // Add button to HUD
      var btn = document.createElement('button');
      btn.textContent = '🎵 Audio';
      btn.style.cssText = 'margin-left:8px;background:transparent;color:#4a505c;border:1px solid transparent;border-radius:5px;padding:4px 10px;cursor:pointer;font:8px monospace;';
      btn.addEventListener('click', function() {
        if (P.audioOn) { P.audioOn = false; btn.style.color = '#4a505c'; console.log('[Audio] Off'); return; }
        try {
          P.audioCtx = new (window.AudioContext || window.webkitAudioContext)();
          P.audioAnalyser = P.audioCtx.createAnalyser();
          P.audioAnalyser.fftSize = 256;
          navigator.mediaDevices.getUserMedia({ audio: true }).then(function(stream) {
            var src = P.audioCtx.createMediaStreamSource(stream);
            src.connect(P.audioAnalyser);
            P.audioOn = true;
            P.audioData = new Uint8Array(P.audioAnalyser.frequencyBinCount);
            btn.style.color = '#3fb950';
            btn.textContent = '🎵 Live';
            console.log('[Audio] Microphone active — matrix reacts to sound!');
          }).catch(function() { console.log('[Audio] No mic access'); });
        } catch(e) { console.log('[Audio] Web Audio not supported'); }
      });
      setTimeout(function() {
        var hud = document.getElementById('hud');
        if (hud) hud.appendChild(btn);
      }, 3000);
    },
    updateAudio: function() {
      if (!P.audioOn || !P.audioAnalyser || !P.audioData || !window.Matrix) return;
      P.audioAnalyser.getByteFrequencyData(P.audioData);
      var M = window.Matrix;
      M.diodes.forEach(function(d, i) {
        var bin = Math.floor((i / M.diodes.length) * P.audioData.length);
        var val = P.audioData[bin] / 255;
        if (val > 0.1) {
          d.target = Math.max(d.target, val * 2);
          d.active = true;
        }
      });
    },

    // ═══ PERCY BUBBLE IN 3D ═══
    updatePercyBubble: function() {
      if (!window.percy || !window.percy.speechBubble || !window.camera) return;
      var cam = window.camera;
      var pos = cam.position.clone();
      var dir = new THREE.Vector3(); cam.getWorldDirection(dir);
      window.percy.speechBubble.position.copy(pos.add(dir.multiplyScalar(2)));
      window.percy.speechBubble.position.y -= 1;
    },

    // ═══ MAIN TICK ═══
    tick: function() {
      P.updateBursts();
      P.updateAudio();
      if (window.percy && window.percy.speechBubble) P.updatePercyBubble();
      requestAnimationFrame(P.tick);
    },
  };

  // ═══ FIX VERTEX COLOR PICKERS ═══
  function fixColorPickers() {
    setInterval(function() {
      var panel = document.getElementById('master-control');
      if (!panel) return;
      panel.querySelectorAll('input[type=color]').forEach(function(cp) {
        if (cp._fixed) return; cp._fixed = true;
        cp.addEventListener('input', function() {
          var idx = 0;
          if (this.title === 'V1') idx = 0;
          else if (this.title === 'V2') idx = 1;
          else if (this.title === 'V3') idx = 2;
          else if (this.title === 'V4') idx = 3;
          else if (this.title === '⊙') idx = 4;
          window._mcVertColorLive && _mcVertColorLive(idx, this.value);
        });
      });
    }, 2000);
  }

  // ═══ FIX TAU MODE BUTTONS ═══
  function fixTauButtons() {
    setInterval(function() {
      var panel = document.getElementById('master-control');
      if (!panel) return;
      panel.querySelectorAll('.mc-btn').forEach(function(btn) {
        if (btn._fixed) return;
        var t = btn.textContent.trim();
        if (['Freeze','Cycle','Wave','Random'].indexOf(t) >= 0) {
          btn._fixed = true;
          btn.addEventListener('click', function() {
            window._mcTauModeLive && _mcTauModeLive(t);
          });
        }
      });
    }, 2000);
  }

  // ═══ INIT ═══
  P.initStats();
  P.initKeyboard();
  P.initBursts();
  P.initAudio();
  P.tick();
  fixColorPickers();
  fixTauButtons();

  console.log('[Matrix Polish] Wireframe fix · Live stats · Keyboard shortcuts · Particle bursts · Sound reactive · Color pickers fixed');
  console.log('[Keyboard] 1/2/3=grid R=random A=all W=wave S=spiral C=clear F=fullscreen P=BOOP T=tau N=nanite E=export I=import');
})();
