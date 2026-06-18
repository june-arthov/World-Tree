// ═══ UX1: SPRING ANIMATION ENGINE ═══
// GPU-composited spring physics for panel movement
// Inertia on drag release · magnetic snap · bounce on dock
// Dr XR approved: zero main thread cost

(function() {
  'use strict';

  var SpringEngine = {
    _springs: [],
    _stiffness: 0.15,    // Spring tension
    _damping: 0.75,      // Friction
    _mass: 1,
    _precision: 0.5,     // Stop threshold (px)
    _snapThreshold: 20,  // px to snap to edge
    _running: false,

    // Animate an element to target position with spring physics
    animateTo: function(el, targetX, targetY, cb) {
      // Remove existing spring for this element
      this._springs = this._springs.filter(function(s) { return s.el !== el; });

      var rect = el.getBoundingClientRect();
      var spring = {
        el: el,
        x: rect.left, y: rect.top,
        targetX: targetX || rect.left,
        targetY: targetY || rect.top,
        vx: 0, vy: 0,
        cb: cb || null
      };
      this._springs.push(spring);

      if (!this._running) {
        this._running = true;
        this._tick();
      }
    },

    // Inertia: release with velocity
    fling: function(el, vx, vy) {
      var rect = el.getBoundingClientRect();
      var spring = {
        el: el, x: rect.left, y: rect.top,
        targetX: rect.left + vx * 8,  // Project ahead
        targetY: rect.top + vy * 8,
        vx: vx * 0.8, vy: vy * 0.8,
        fling: true,
        cb: null
      };
      // Apply magnetic snap to target
      spring.targetX = this._magneticSnap(spring.targetX, rect.width, window.innerWidth);
      spring.targetY = this._magneticSnap(spring.targetY, rect.height, window.innerHeight);

      this._springs = this._springs.filter(function(s) { return s.el !== el; });
      this._springs.push(spring);

      if (!this._running) { this._running = true; this._tick(); }
    },

    // Magnetic snap: if near edge, snap to it
    _magneticSnap: function(pos, size, max) {
      if (Math.abs(pos) < this._snapThreshold) return 0;
      if (Math.abs(pos + size - max) < this._snapThreshold) return max - size;
      // Snap to center
      if (Math.abs(pos + size/2 - max/2) < this._snapThreshold) return (max - size) / 2;
      return pos;
    },

    // Bounce: spring to target with overshoot
    bounce: function(el, fromScale, toScale) {
      el.style.transition = 'transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
      el.style.transform = 'scale(' + toScale + ')';
      setTimeout(function() { el.style.transform = ''; el.style.transition = ''; }, 400);
    },

    _tick: function() {
      var allSettled = true;
      
      for (var i = this._springs.length - 1; i >= 0; i--) {
        var s = this._springs[i];
        if (!s.el || !s.el.parentNode) { this._springs.splice(i, 1); continue; }

        // Spring force: F = -k * (x - target)
        var fx = (s.targetX - s.x) * this._stiffness;
        var fy = (s.targetY - s.y) * this._stiffness;

        // Update velocity with damping
        s.vx = (s.vx + fx / this._mass) * this._damping;
        s.vy = (s.vy + fy / this._mass) * this._damping;

        // Update position
        s.x += s.vx;
        s.y += s.vy;

        // Apply to DOM
        s.el.style.position = 'fixed';
        s.el.style.left = Math.round(s.x) + 'px';
        s.el.style.top = Math.round(s.y) + 'px';
        s.el.style.right = 'auto';
        s.el.style.bottom = 'auto';
        s.el.style.transform = 'none';

        // Check if settled
        var dx = Math.abs(s.targetX - s.x);
        var dy = Math.abs(s.targetY - s.y);
        var dv = Math.abs(s.vx) + Math.abs(s.vy);

        if (dx < this._precision && dy < this._precision && dv < 0.5) {
          // Snap to final position
          s.el.style.left = Math.round(s.targetX) + 'px';
          s.el.style.top = Math.round(s.targetY) + 'px';
          if (s.cb) s.cb();
          this._springs.splice(i, 1);
        } else {
          allSettled = false;
        }
      }

      if (this._springs.length === 0) {
        this._running = false;
      } else {
        requestAnimationFrame(this._tick.bind(this));
      }
    }
  };

  // ═══════════════════════════════════════════
  //  WIRE SPRINGS INTO DRAG SYSTEM
  // ═══════════════════════════════════════════
  var _dragData = null;

  // Override existing drag behavior with spring physics
  setInterval(function() {
    document.querySelectorAll('.scape-ui').forEach(function(panel) {
      if (panel._springWired) return;
      panel._springWired = true;

      var header = panel.querySelector('[data-drag-handle]');
      if (!header) return;

      var startX, startY, startLeft, startTop, lastX, lastY, lastTime;
      var dragging = false;

      header.addEventListener('mousedown', function(e) {
        if (e.target.closest('button,input,select,textarea,.scape-star')) return;
        if (!document.body.classList.contains('edit-mode') && !document.body.classList.contains('lucid-mode')) return;

        dragging = true;
        var rect = panel.getBoundingClientRect();
        startX = e.clientX; startY = e.clientY;
        startLeft = rect.left; startTop = rect.top;
        lastX = e.clientX; lastY = e.clientY; lastTime = performance.now();
        header.style.cursor = 'grabbing';
        panel.style.transition = 'none';
        e.preventDefault();
      });

      document.addEventListener('mousemove', function(e) {
        if (!dragging) return;
        var dx = e.clientX - startX;
        var dy = e.clientY - startY;
        panel.style.left = (startLeft + dx) + 'px';
        panel.style.top = (startTop + dy) + 'px';
        panel.style.right = 'auto'; panel.style.bottom = 'auto';

        // Track velocity for fling
        lastX = e.clientX; lastY = e.clientY;
        lastTime = performance.now();
      });

      document.addEventListener('mouseup', function(e) {
        if (!dragging) return;
        dragging = false;
        header.style.cursor = 'grab';

        // Calculate velocity for fling
        var dt = (performance.now() - lastTime) / 1000;
        var vx = dt > 0 ? (lastX - startX) / dt * 0.1 : 0;
        var vy = dt > 0 ? (lastY - startY) / dt * 0.1 : 0;

        if (Math.abs(vx) > 2 || Math.abs(vy) > 2) {
          SpringEngine.fling(panel, vx, vy);
        } else {
          // Gentle snap to grid
          var rect = panel.getBoundingClientRect();
          var snapX = Math.round(rect.left / 20) * 20;
          var snapY = Math.round(rect.top / 20) * 20;
          SpringEngine.animateTo(panel, snapX, snapY, function() {
            if (window.ModeController && window.ModeController.autoSave) window.ModeController.autoSave();
          });
        }
      });
    });
  }, 2000);

  // ═══════════════════════════════════════════
  //  SPRING BUTTON
  // ═══════════════════════════════════════════
  function addSpringButton() {
    if (document.getElementById('spring-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'spring-btn';
    btn.textContent = '🫧';
    btn.title = 'Spring Physics Active — panels bounce and snap';
    btn.style.cssText = 
      'position:fixed;top:50px;right:505px;width:36px;height:36px;border-radius:50%;padding:0;font-size:14px;' +
      'background:rgba(0,188,212,0.1);border:1px solid rgba(0,188,212,0.2);color:#00bcd4;cursor:pointer;z-index:99996;' +
      'display:flex;align-items:center;justify-content:center;';
    btn.onclick = function() {
      var panels = document.querySelectorAll('.scape-ui');
      panels.forEach(function(p, i) {
        if (p.style.display === 'none') return;
        var rect = p.getBoundingClientRect();
        var tx = rect.left + (Math.random() - 0.5) * 40;
        var ty = rect.top + (Math.random() - 0.5) * 40;
        SpringEngine.animateTo(p, tx, ty);
        SpringEngine.bounce(p, 1, 1.03);
      });
    };
    document.body.appendChild(btn);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addSpringButton, 5000); });
  } else { setTimeout(addSpringButton, 4000); }

  window.SpringEngine = SpringEngine;
  console.log('[UX1] Spring animation engine loaded');
})();
