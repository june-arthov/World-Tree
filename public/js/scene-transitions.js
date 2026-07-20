// === SCENE TRANSITIONS — Glitchy Welcome + Golden Outro ===
// 4-second animated overlay on room enter/exit
// Attaches to window.SceneTransitions
(function() {
  "use strict";

  var _overlay = null;
  var _particles = [];
  var _animFrame = null;
  var _audioCtx = null;

  function playChime(notes, durations) {
    try {
      if (!_audioCtx) _audioCtx = (window.Audiobus && window.Audiobus.ctx()) || new (window.AudioContext || window.webkitAudioContext)();
      var ctx = _audioCtx;
      var t = ctx.currentTime;
      notes.forEach(function(freq, i) {
        var osc = ctx.createOscillator();
        var gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.06, t + i * 0.08);
        gain.gain.linearRampToValueAtTime(0, t + i * 0.08 + (durations[i] || 0.15));
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(t + i * 0.08);
        osc.stop(t + i * 0.08 + (durations[i] || 0.15));
      });
    } catch(e) {}
  }

  function create() {
    if (_overlay) return _overlay;

    _overlay = document.createElement('div');
    _overlay.id = 'scene-transition-overlay';
    _overlay.style.cssText = [
      'position:fixed; inset:0; z-index:9999;',
      'background:#000; display:none;',
      'flex-direction:column; align-items:center; justify-content:center;',
      'font-family:"JetBrains Mono",monospace;',
      'pointer-events:none; overflow:hidden;'
    ].join('');

    // Text container
    var textEl = document.createElement('div');
    textEl.id = 'transition-text';
    textEl.style.cssText = 'font-size:28px; font-weight:900; letter-spacing:4px; text-align:center; position:relative; z-index:2;';
    _overlay.appendChild(textEl);

    // Sparkle canvas
    var canvas = document.createElement('canvas');
    canvas.id = 'transition-canvas';
    canvas.style.cssText = 'position:absolute; inset:0; z-index:1;';
    _overlay.appendChild(canvas);

    // Top-right properties indicator
    var props = document.createElement('div');
    props.id = 'transition-props-indicator';
    props.style.cssText = 'position:absolute; top:12px; right:12px; color:rgba(212,175,55,0.5); font-size:8px; z-index:3; opacity:0; transition:opacity 1s;';
    props.textContent = '● EDIT';
    _overlay.appendChild(props);

    document.body.appendChild(_overlay);
    return _overlay;
  }

  function spawnSparkles(count, color) {
    var canvas = document.getElementById('transition-canvas');
    if (!canvas) return;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    var ctx = canvas.getContext('2d');
    _particles = [];

    for (var i = 0; i < count; i++) {
      _particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 2,
        vy: (Math.random() - 0.5) * 2 - 1,
        life: 1,
        decay: 0.005 + Math.random() * 0.02,
        size: 1 + Math.random() * 3,
        color: color
      });
    }

    function animate() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      var alive = false;
      _particles.forEach(function(p) {
        if (p.life <= 0) return;
        alive = true;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;

        var alpha = p.life * 0.8;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + p.color + ',' + alpha + ')';
        ctx.fill();

        // Glow
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(' + p.color + ',' + alpha * 0.2 + ')';
        ctx.fill();
      });

      if (alive) {
        _animFrame = requestAnimationFrame(animate);
      }
    }
    animate();
  }

  function glitchText(el, text, isEnter) {
    var chars = '!@#$%^&*()_+-=[]{}|;:,.<>?/~`';
    var iterations = 0;
    var maxIter = 12;
    var finalText = text;
    var interval = setInterval(function() {
      iterations++;
      var display = '';
      for (var i = 0; i < finalText.length; i++) {
        if (iterations >= maxIter) {
          display += finalText[i];
        } else if (iterations > maxIter - 3 && i < iterations * 2) {
          display += finalText[i];
        } else {
          display += chars[Math.floor(Math.random() * chars.length)];
        }
      }
      el.textContent = display;

      // Color shift
      var progress = iterations / maxIter;
      if (isEnter) {
        el.style.color = progress > 0.7 ? '#d4af37' : progress > 0.4 ? '#fff' : '#888';
        el.style.textShadow = progress > 0.5 ?
          '0 0 20px rgba(212,175,55,0.6), 0 0 40px rgba(212,175,55,0.3), 0 0 80px rgba(255,200,50,0.15)' :
          '2px 2px 0 #333, -2px -2px 0 #111';
      } else {
        el.style.color = progress > 0.7 ? '#ff8866' : progress > 0.4 ? '#ccc' : '#666';
        el.style.textShadow = progress > 0.5 ?
          '0 0 20px rgba(255,136,102,0.5), 0 0 40px rgba(255,100,50,0.2)' :
          '2px 2px 0 #222, -2px -2px 0 #000';
      }

      if (iterations >= maxIter) {
        clearInterval(interval);
        // Final golden settle for enter
        if (isEnter) {
          el.style.color = '#d4af37';
          el.style.textShadow = '0 0 30px rgba(212,175,55,0.5), 0 0 60px rgba(255,200,50,0.2)';
        }
      }
    }, 80);
  }

  // ── PUBLIC API ──────────────────────────────────────────
  window.SceneTransitions = {
    enter: function(callback) {
      var overlay = create();
      overlay.style.display = 'flex';
      overlay.style.opacity = '1';
      overlay.style.background = '#000';

      var textEl = document.getElementById('transition-text');
      var props = document.getElementById('transition-props-indicator');

      // Glitch text animation
      glitchText(textEl, 'WELCOME TO YOUR CREATION', true);

      // Golden sparkles
      spawnSparkles(80, '212,175,55');

      // Chime
      playChime([523, 659, 784, 1047], [0.15, 0.15, 0.15, 0.4]);

      // Show properties indicator
      if (props) {
        setTimeout(function() { props.style.opacity = '1'; }, 2000);
      }

      // Fade out after 3.5s
      setTimeout(function() {
        overlay.style.transition = 'opacity 0.6s ease';
        overlay.style.opacity = '0';
        if (props) props.style.opacity = '0';
        setTimeout(function() {
          overlay.style.display = 'none';
          overlay.style.transition = '';
          if (callback) callback();
        }, 600);
      }, 3400);
    },

    exit: function(callback) {
      var overlay = create();
      overlay.style.display = 'flex';
      overlay.style.opacity = '1';
      overlay.style.background = '#000';

      var textEl = document.getElementById('transition-text');
      var props = document.getElementById('transition-props-indicator');
      if (props) props.style.opacity = '0';

      // Glitch text animation
      glitchText(textEl, 'SEE YOU NEXT TIME', false);

      // White/silver sparkles
      spawnSparkles(60, '180,180,200');

      // Exit chime (descending)
      playChime([1047, 784, 659, 523], [0.15, 0.15, 0.15, 0.4]);

      // Fade out after 3.5s
      setTimeout(function() {
        overlay.style.transition = 'opacity 0.6s ease';
        overlay.style.opacity = '0';
        setTimeout(function() {
          overlay.style.display = 'none';
          overlay.style.transition = '';
          if (callback) callback();
        }, 600);
      }, 3400);
    },

    // Alpha image/video fade transition
    crossfade: function(duration) {
      var overlay = create();
      overlay.style.display = 'flex';
      overlay.style.background = 'rgba(0,0,0,0.95)';
      overlay.style.opacity = '1';
      overlay.style.transition = 'opacity ' + (duration || 0.5) + 's ease';
      setTimeout(function() { overlay.style.opacity = '0'; }, 50);
      setTimeout(function() { overlay.style.display = 'none'; }, (duration || 0.5) * 1000 + 50);
    }
  };

  console.log('[SceneTransitions] Glitchy welcome + golden outro ready.');
})();
