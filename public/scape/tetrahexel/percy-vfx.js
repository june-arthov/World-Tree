// ═══ PERCY VISUAL EFFECTS — Demonstrate each quality as she speaks ═══
// Links talk topics to real-time visual demonstrations in the matrix

(function() {
  if (window._percyVFX) return; window._percyVFX = true;

  var EFFECTS = {
    // ═══ GAUSSIAN SPLATS BASICS ═══
    0: function() { // "fuzzy blobs of light"
      if (window.Matrix && window.Matrix.diodes) {
        // Expand all diodes to show their gaussian nature
        var iv = setInterval(function() {
          var allSmall = window.Matrix.diodes.every(function(d) { return d.target < 0.2; });
          if (allSmall) clearInterval(iv);
          window.Matrix.diodes.forEach(function(d, i) {
            if (Math.random() < 0.02) d.target = 2 * Math.random(); // random blobs light up
          });
        }, 100);
        setTimeout(function() { clearInterval(iv); }, 5000);
      }
    },

    1: function() { // "drop of light, fades smoothly"
      if (window.Matrix) {
        // Smooth radial fade from center
        var r = 0;
        var iv = setInterval(function() {
          r += 0.4; if (r > 12) { clearInterval(iv); return; }
          window.Matrix.diodes.forEach(function(d) {
            var dist = Math.sqrt(d.x*d.x + d.y*d.y + d.z*d.z);
            var rd = Math.abs(dist - r);
            if (rd < 1.2) { var inf = Math.pow(1 - rd/1.2, 2); d.target = Math.max(d.target, inf * 2); d.active = true; }
          });
        }, 50);
      }
    },

    2: function() { // "thousands of fuzzy blobs"
      window.Matrix && window.Matrix.fireAll && window.Matrix.fireAll();
      setTimeout(function() { window.Matrix && window.Matrix.clearAll && window.Matrix.clearAll(); }, 3000);
    },

    // ═══ 4DGS TAU ═══
    3: function() { // "TAU timeline"
      var slider = document.getElementById('tau-slider');
      if (!slider) return;
      var t = 0, iv = setInterval(function() {
        t += 0.02; if (t > 1) t = 0;
        slider.value = t; slider.dispatchEvent(new Event('input'));
      }, 100);
      setTimeout(function() { clearInterval(iv); }, 8000);
    },

    4: function() { // "TAU phase - position in time"
      if (window.Matrix && window.Matrix.diodes) {
        window.Matrix.diodes.forEach(function(d, i) {
          d.phase = Math.random() * Math.PI * 2; d.target = 1 + Math.sin(i * 0.01) * 0.5;
        });
      }
    },

    5: function() { // "4D sculpture of light"
      window.Matrix && window.Matrix.fireSpiral && window.Matrix.fireSpiral();
    },

    // ═══ DREAMFIELD PIXEL ═══
    6: function() { // "RGBA at each vertex"
      if (window.Matrix && window.Matrix.diodes) {
        // Color each diode like its vertices
        window.Matrix.diodes.forEach(function(d, i) {
          d.target = 1.5;
          d.hue = (i % 4) / 4; // 4 distinct colors like vertices
        });
      }
    },

    7: function() { // "4 channels"
      window.Matrix && window.Matrix.fireWave && window.Matrix.fireWave();
    },

    // ═══ DIAMOND LATTICE ═══
    8: function() { // "diamond lattice"
      if (window._rootToggle) { window._rootToggle('wireframe'); setTimeout(function() { window._rootToggle('wireframe'); }, 4000); }
    },

    // ═══ DIFFERENTIABLE ═══
    9: function() { // "AI can learn"
      if (window.Matrix && window.Matrix.diodes) {
        // Simulated gradient descent — gradually brighten center
        var bright = 0;
        var iv = setInterval(function() {
          bright += 0.05; if (bright > 2) { clearInterval(iv); return; }
          window.Matrix.diodes.forEach(function(d) {
            var dist = Math.sqrt(d.x*d.x + d.y*d.y + d.z*d.z);
            if (dist < 3) d.target = bright * (1 - dist/3);
          });
        }, 100);
      }
    },

    // ═══ NO TEXTURES/SHADOWS ═══
    10: function() { window.Matrix && window.Matrix.fireAll && window.Matrix.fireAll(); },

    // ═══ 60 FPS ═══
    11: function() { window.Matrix && window.Matrix.fireRandom && window.Matrix.fireRandom(); },

    // ═══ CAVITY CONNECTIONS ═══
    12: function() {
      if (window.Matrix && window.Matrix.diodes) {
        var d = window.Matrix.diodes[Math.floor(Math.random() * window.Matrix.diodes.length)];
        d.cavs.forEach(function(t, j) {
          setTimeout(function() { if (t) { t.target = 2; t.active = true; } }, j * 200);
        });
      }
    },

    13: function() { // "vital signs"
      window.percy && window.percy.boop && window.percy.boop();
    },

    14: function() { window.Matrix && window.Matrix.fireAll && window.Matrix.fireAll(); },
  };

  // ═══ HOOK INTO PERCY TALKS ═══
  var origNextTalk = null;
  setTimeout(function() {
    // Find the percyTalks module and intercept
    if (window.percyTalks && window.percyTalks._talkIndex !== undefined) {
      // Hook into the talk display
      var origShow = window._percyShowHudTalk;
    }

    // Monitor for talk HUD element changes
    var observer = new MutationObserver(function(mutations) {
      mutations.forEach(function(m) {
        if (m.target.id === 'percy-talk-hud' && m.target.textContent) {
          triggerEffect(m.target.textContent);
        }
      });
    });

    var hud = document.getElementById('percy-talk-hud');
    if (hud) observer.observe(hud, { childList: true, characterData: true, subtree: true });

    // Also watch for new HUD element
    var bodyObserver = new MutationObserver(function() {
      var h = document.getElementById('percy-talk-hud');
      if (h && !h._observed) { h._observed = true; observer.observe(h, { childList: true, characterData: true, subtree: true }); }
    });
    bodyObserver.observe(document.body, { childList: true });
  }, 5000);

  // ═══ TRIGGER EFFECT BY TOPIC ═══
  function triggerEffect(text) {
    if (!text) return;
    var topics = [
      { keys: ['fuzzy','blob','ellipsoid'], idx: 0 },
      { keys: ['drop','fades','center'], idx: 1 },
      { keys: ['millions','triangles','thousands'], idx: 2 },
      { keys: ['TAU'], idx: 3 },
      { keys: ['phase'], idx: 4 },
      { keys: ['sculpture','flipbook'], idx: 5 },
      { keys: ['vertex','rgba','color channel'], idx: 6 },
      { keys: ['channel','emissive','receptive'], idx: 7 },
      { keys: ['diamond','crystal','fcc'], idx: 8 },
      { keys: ['differentiable','learn','gradient'], idx: 9 },
      { keys: ['render','texture','shadow'], idx: 10 },
      { keys: ['fps','browser','performance'], idx: 11 },
      { keys: ['cavity','connection','flow'], idx: 12 },
      { keys: ['vital','boop','health'], idx: 13 },
      { keys: ['brain','neuron','hive'], idx: 14 },
    ];

    var t = text.toLowerCase();
    for (var i = 0; i < topics.length; i++) {
      for (var k = 0; k < topics[i].keys.length; k++) {
        if (t.indexOf(topics[i].keys[k]) >= 0) {
          var fn = EFFECTS[topics[i].idx];
          if (fn) { setTimeout(fn, 500); console.log('[PercyVFX] Demonstrated: ' + topics[i].keys[0]); }
          return;
        }
      }
    }
  }

  // ═══ MANUAL DEMO BUTTON ═══
  var btn = document.createElement('button');
  btn.textContent = '🐝 Demo All';
  btn.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);z-index:600;background:rgba(8,9,10,0.9);color:#ff66cc;border:1px solid rgba(255,102,204,0.2);border-radius:8px;padding:6px 16px;cursor:pointer;font:9px monospace;';
  btn.addEventListener('click', function() {
    for (var i = 0; i < 10; i++) {
      setTimeout(function(idx) { var fn = EFFECTS[idx]; if (fn) fn(); }, i * 3000, i);
    }
  });
  setTimeout(function() { document.body.appendChild(btn); }, 4000);

  console.log('[PercyVFX] Visual effects linked to Percy talks — each topic triggers a matrix demo');
})();
