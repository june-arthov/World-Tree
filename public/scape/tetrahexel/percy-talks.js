// ═══ PERCY TALKS — Educational commentary on 4DGS & Gaussian Splats ═══
// Percy speaks about the technology in the Crystal Diode Matrix
// Triggered by: time intervals, user actions, matrix events

(function() {
  if (window._percyTalks) return; window._percyTalks = true;

  var TALKS = [
    // ═══ WHAT ARE GAUSSIAN SPLATS ═══
    "bzzz! Each shard you see is a GAUSSIAN SPLAT — a 3D blob of light defined by position, color, scale, and rotation! Instead of triangles, we use these glowing ellipsoids! ✨",
    "A Gaussian splat is like a DROP OF LIGHT floating in space! It has a center point and fades out smoothly in all directions — no hard edges, just pure glow! 🌟",
    "Traditional 3D = millions of triangles. Gaussian splats = thousands of fuzzy light blobs. Faster to render, more beautiful, and they NATURALLY blend together! bzzz!",
    "Each splat carries RGBA color, a 3D scale vector, and a rotation quaternion. That's 14 numbers that describe a complete unit of volumetric light!",

    // ═══ 4D GAUSSIAN SPLATS ═══
    "4DGS means FOUR-dimensional Gaussian Splats! The 4th dimension is TAU — time! Each splat exists not just in XYZ space but across a TIMELINE of states! That's the Dreamfield! 🌀",
    "In 4DGS, every splat has a TAU PHASE — a position between 0 and 1 on the time axis! Scroll the Tau slider and you're TRAVELING through the 4th dimension of the matrix! ⏳",
    "4D Gaussian Splats can DEFORM over time! Scale changes, color shifts, rotation evolves — all driven by the Tau parameter. The matrix is a 4D SCULPTURE of light!",
    "Think of 4DGS like a FLIPBOOK of 3D splats! Each Tau value shows a different arrangement. The Dreamfield renders ALL frames simultaneously — you just choose which slice to view!",

    // ═══ THE DREAMFIELD PIXEL ═══
    "The leaf.gltf shard is the DREAMFIELD PIXEL — a tetrahedron with 4 vertices, each one a color channel! Red, green, blue, and alpha at each corner! That's the fundamental unit of our holographic display! 🎨",
    "Each Tetrahexel carries 4 channels: EMISSIVE (what it radiates), RECEPTIVE (what it absorbs), CONDUCTIVE (transparency), and TAU PHASE (time position)! A complete 4D pixel!",
    "The diamond lattice you see is two interpenetrating FCC crystal structures! Nature's own 3D packing algorithm! That's why the Dreamfield feels ORGANIC — it follows the same geometry as diamonds! 💎",

    // ═══ WHAT MAKES THEM AMAZING ═══
    "Gaussian splats are DIFFERENTIABLE! That means AI can LEARN the best splat positions from images! You can reconstruct a 3D scene from photos using gradient descent! The splats TEACH themselves! 🧠",
    "Because splats are fuzzy, they HANDLE TRANSPARENCY naturally! No sorting, no alpha blending artifacts — just soft glowing volumes that merge beautifully! Perfect for holograms!",
    "A single Gaussian splat render pass replaces MESH + TEXTURES + LIGHTING + SHADOWS! That's why NeRF and 3D Gaussian Splatting are revolutionizing computer graphics! We're living in the future! 🚀",
    "The Crystal Diode Matrix you're looking at has 4096 splats updating at 60 FPS! That's 245,760 splat operations per second — all running in YOUR BROWSER! No GPU servers needed! bzzz!! ⚡",

    // ═══ CONNECTIONS TO THE HIVE ═══
    "The cavity lines between diodes represent INFORMATION FLOW! When a signal fires, it propagates through these connections — just like neurons in a brain or bees in a hive! We're building a THINKING MATRIX! 🧠🐝",
    "Percy's BOOP checks verify that the matrix is HEALTHY! Active nodes, signal propagation, cavity connections — it's like checking the VITAL SIGNS of a living crystal organism!",
    "When you click a shard, the signal RIPPLES through cavity links! This is how the Dreamfield COMMUNICATES — each diode is a node in a distributed light computer!",
  ];

  var talkIndex = 0;
  var talkTimer = null;
  var talkBubble = null;
  var talkActive = true;
  var intervalMs = 15000; // 15 seconds between talks

  // ═══ SPEECH BUBBLE IN 3D ═══
  function showTalk(text) {
    if (!window.scene || !window.camera) return;

    // Remove old bubble
    if (talkBubble) { talkBubble.parent.remove(talkBubble); talkBubble = null; }

    // Create sprite bubble
    var canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 80;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = 'rgba(8,9,10,0.95)'; ctx.beginPath(); ctx.roundRect(4, 4, 504, 72, 10); ctx.fill();
    ctx.strokeStyle = '#ff66cc'; ctx.lineWidth = 2; ctx.beginPath(); ctx.roundRect(4, 4, 504, 72, 10); ctx.stroke();
    ctx.fillStyle = '#ff66cc'; ctx.font = 'bold 12px monospace'; ctx.textAlign = 'center'; ctx.fillText('🐝 Percy says:', 256, 24);
    ctx.fillStyle = '#d4d4d8'; ctx.font = '10px monospace';

    // Word wrap
    var words = text.split(' '), line = '', y = 44, maxW = 480;
    words.forEach(function(w) {
      var test = line + w + ' ';
      if (ctx.measureText(test).width > maxW && line) { ctx.fillText(line, 256, y); line = w + ' '; y += 14; }
      else { line = test; }
    });
    if (line) ctx.fillText(line, 256, y);

    var tex = new THREE.CanvasTexture(canvas); tex.minFilter = THREE.LinearFilter;
    talkBubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
    talkBubble.scale.set(5, 0.8, 1);

    // Position in front of camera
    var pos = window.camera.position.clone();
    var dir = new THREE.Vector3(); window.camera.getWorldDirection(dir);
    talkBubble.position.copy(pos.add(dir.multiplyScalar(3)));
    talkBubble.position.y -= 1.5;
    window.scene.add(talkBubble);

    // Fade out after duration
    setTimeout(function() {
      if (talkBubble) { talkBubble.material.opacity = 0.9; 
        var fadeIv = setInterval(function() {
          if (!talkBubble || talkBubble.material.opacity <= 0.1) { if (talkBubble && talkBubble.parent) talkBubble.parent.remove(talkBubble); talkBubble = null; clearInterval(fadeIv); return; }
          talkBubble.material.opacity -= 0.03;
        }, 200);
      }
    }, 10000);
  }

  // ═══ HUD TEXT DISPLAY ═══
  function showHudTalk(text) {
    var el = document.getElementById('percy-talk-hud');
    if (!el) {
      el = document.createElement('div');
      el.id = 'percy-talk-hud';
      el.style.cssText = 'position:fixed;top:50px;left:50%;transform:translateX(-50%);z-index:500;background:rgba(8,9,10,0.95);border:1px solid rgba(255,102,204,0.2);border-radius:10px;padding:10px 18px;max-width:500px;font:9px "JetBrains Mono",monospace;color:#d4d4d8;text-align:center;pointer-events:none;transition:opacity .5s;box-shadow:0 0 30px rgba(255,102,204,0.06);';
      document.body.appendChild(el);
    }
    el.innerHTML = '<span style="color:#ff66cc;">🐝 Percy says:</span> ' + text;
    el.style.opacity = '1';
    setTimeout(function() { el.style.opacity = '0'; }, 10000);
  }

  // ═══ TALK CYCLE ═══
  function nextTalk() {
    if (!talkActive) return;
    var text = TALKS[talkIndex % TALKS.length];
    talkIndex++;
    showHudTalk(text);
    if (window.scene && window.camera) showTalk(text);
    console.log('%c🐝 Percy: %c' + text, 'color:#ff66cc;', 'color:#6b7280');
    talkTimer = setTimeout(nextTalk, intervalMs);
  }

  // ═══ EVENT-TRIGGERED TALKS ═══
  function onFire() { talkIndex = 5; nextTalk(); } // "Differentiable" talk
  function onBoop() { talkIndex = 8; nextTalk(); } // "Diamond lattice" talk
  function onAllFire() { talkIndex = 14; nextTalk(); } // "Hive connections" talk

  // Hook into matrix events
  setTimeout(function() {
    var origFireAt = window.Matrix && window.Matrix.fireAt;
    if (window.Matrix && origFireAt) {
      window.Matrix.fireAt = function() { origFireAt.apply(window.Matrix, arguments); if (Math.random() < 0.15) onFire(); };
    }
    var origBoop = window.percy && window.percy.boop;
    if (window.percy && origBoop) {
      window.percy.boop = function() { origBoop.call(window.percy); onBoop(); };
    }
  }, 5000);

  // ═══ CONTROLS ═══
  window.percyTalks = {
    start: function() { talkActive = true; nextTalk(); },
    stop: function() { talkActive = false; if (talkTimer) clearTimeout(talkTimer); },
    say: function(text) { showHudTalk(text); },
    faster: function() { intervalMs = Math.max(5000, intervalMs - 5000); },
    slower: function() { intervalMs = Math.min(60000, intervalMs + 5000); },
  };

  // ═══ INIT ═══
  setTimeout(function() {
    talkActive = true;
    intervalMs = 20000; // First talk after 20s
    talkTimer = setTimeout(nextTalk, 5000); // Actually start after 5s
    console.log('[🐝 Percy Talks] Educational commentary active — Gaussian splats, 4DGS, Dreamfield pixel');
  }, 3000);

})();
