// ═══ DINGDONG GLASS ORB — Floating launch button for dashboard ═══
// Glassy sphere icon, bottom-right corner, glows violet, pulses
// Click → launches DingDong Cabinet in new tab
// Draggable, minimizes to small dot when not needed

(function() {
  'use strict';

  var DINGDONG_URL = '/dingdong';

  var _orb = null, _tooltip = null, _dragging = false, _ox = 0, _oy = 0;
  var _pos = { x: null, y: null }; // null = default position (bottom-right)

  function findDingDongPort(cb) {
    // On production (HTTPS), skip localhost port scanning (CSP blocks it).
    // DingDong is proxied at /dingdong/ via nginx.
    if (location.protocol === 'https:') return cb(null);
    var ports = [5173, 5174, 5175, 5176, 3000];
    var idx = 0;
    function tryNext() {
      if (idx >= ports.length) return cb(null);
      var port = ports[idx++];
      var xhr = new XMLHttpRequest();
      xhr.open('GET', 'http://localhost:' + port, true);
      xhr.timeout = 2000;
      xhr.onload = function() {
        if (xhr.status === 200) { cb(port); }
        else { tryNext(); }
      };
      xhr.onerror = function() { tryNext(); };
      try { xhr.send(); } catch(e) { tryNext(); }
    }
    tryNext();
  }

  function build() {
    if (document.getElementById('dd-orb')) return;

    // Default position: bottom-right corner
    if (_pos.x === null) _pos.x = window.innerWidth - 80;
    if (_pos.y === null) _pos.y = window.innerHeight - 150;

    _orb = document.createElement('div');
    _orb.id = 'dd-orb';
    _orb.style.cssText = [
      'position:fixed;left:' + _pos.x + 'px;top:' + _pos.y + 'px;z-index:99995;',
      'width:64px;height:64px;border-radius:50%;cursor:grab;',
      'background:radial-gradient(circle at 35% 35%, rgba(255,255,255,0.4), rgba(113,112,255,0.15) 50%, rgba(8,9,10,0.9) 100%);',
      'border:2px solid rgba(113,112,255,0.3);',
      'box-shadow:0 0 20px rgba(113,112,255,0.3), 0 0 60px rgba(113,112,255,0.1), inset 0 0 30px rgba(255,255,255,0.05);',
      'transition:box-shadow 0.3s, border-color 0.3s, transform 0.15s;',
      'display:flex;align-items:center;justify-content:center;',
      'user-select:none;',
    ].join('');

    // Inner glow text
    _orb.innerHTML = '<span style="color:#7170ff;font-size:22px;text-shadow:0 0 10px rgba(113,112,255,0.5);pointer-events:none;">🏛</span>';

    _orb.onmouseenter = function() {
      _orb.style.boxShadow = '0 0 30px rgba(113,112,255,0.5), 0 0 80px rgba(113,112,255,0.2), inset 0 0 40px rgba(255,255,255,0.08)';
      _orb.style.borderColor = 'rgba(113,112,255,0.6)';
    };
    _orb.onmouseleave = function() {
      _orb.style.boxShadow = '0 0 20px rgba(113,112,255,0.3), 0 0 60px rgba(113,112,255,0.1), inset 0 0 30px rgba(255,255,255,0.05)';
      _orb.style.borderColor = 'rgba(113,112,255,0.3)';
    };
    _orb.onclick = function(e) {
      if (_dragging) return;
      window.open(DINGDONG_URL, '_blank');
    };

    // Drag
    _orb.addEventListener('mousedown', function(e) {
      if (e.button !== 0) return;
      _dragging = true;
      _ox = e.clientX - _orb.offsetLeft;
      _oy = e.clientY - _orb.offsetTop;
      _orb.style.cursor = 'grabbing';
      _orb.style.transition = 'none';
    });
    document.addEventListener('mousemove', function(e) {
      if (!_dragging) return;
      _pos.x = e.clientX - _ox;
      _pos.y = e.clientY - _oy;
      _orb.style.left = _pos.x + 'px';
      _orb.style.top = _pos.y + 'px';
    });
    document.addEventListener('mouseup', function() {
      if (!_dragging) return;
      _dragging = false;
      _orb.style.cursor = 'grab';
      _orb.style.transition = 'box-shadow 0.3s, border-color 0.3s, transform 0.15s';
    });

    // Tooltip
    _tooltip = document.createElement('div');
    _tooltip.style.cssText = [
      'position:fixed;pointer-events:none;z-index:99996;',
      'background:rgba(8,9,10,0.95);border:1px solid rgba(113,112,255,0.2);border-radius:6px;',
      'padding:6px 12px;font-family:"JetBrains Mono",monospace;font-size:10px;color:#7170ff;',
      'opacity:0;transition:opacity 0.2s;white-space:nowrap;',
      'display:none;',
    ].join('');
    _tooltip.textContent = '🏛 DingDong Cabinet';
    document.body.appendChild(_tooltip);

    _orb.addEventListener('mouseenter', function() {
      _tooltip.style.display = 'block';
      _tooltip.style.opacity = '1';
      updateTooltipPos();
    });
    _orb.addEventListener('mouseleave', function() {
      _tooltip.style.opacity = '0';
      setTimeout(function() { _tooltip.style.display = 'none'; }, 200);
    });

    document.body.appendChild(_orb);

    // Pulse animation
    function pulse() {
      if (!_orb) return;
      var s = 1 + Math.sin(Date.now()*0.003)*0.05;
      _orb.style.transform = 'scale(' + s + ')';
      requestAnimationFrame(function() { setTimeout(pulse, 50); });
    }
    pulse();

    // Health check dot
    findDingDongPort(function(port) {
      if (port) {
        DINGDONG_URL = 'http://localhost:' + port;
        _orb.style.boxShadow = '0 0 20px rgba(63,185,80,0.3), 0 0 60px rgba(63,185,80,0.1), inset 0 0 30px rgba(255,255,255,0.05)';
        _orb.style.borderColor = 'rgba(63,185,80,0.4)';
        console.log('[DingDong Orb] Found on port ' + port);
      } else {
        _orb.style.boxShadow = '0 0 20px rgba(248,81,73,0.3), 0 0 60px rgba(248,81,73,0.1), inset 0 0 30px rgba(255,255,255,0.05)';
        _orb.style.borderColor = 'rgba(248,81,73,0.3)';
        console.log('[DingDong Orb] DingDong not detected — will try to connect on click');
      }
    });
  }

  function updateTooltipPos() {
    if (!_orb || !_tooltip) return;
    _tooltip.style.left = (_orb.offsetLeft + _orb.offsetWidth/2 - _tooltip.offsetWidth/2) + 'px';
    _tooltip.style.top = (_orb.offsetTop - 30) + 'px';
  }

  setTimeout(build, 3000);
})();
