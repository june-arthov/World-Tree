// ═══ T2: TERMINAL PANEL — xterm.js AGENT TERMINAL in-room ═══
// Draggable Blender-style panel with real PTY terminal
// WebSocket bridge to server node-pty → real bash → AI agent
(function() {
  'use strict';
  
  var _panel = null, _term = null, _ws = null, _sessionId = null, _open = false, _agentActive = false;

  function build() {
    if (document.getElementById('agent-terminal-panel')) return;
    
    _panel = document.createElement('div');
    _panel.id = 'agent-terminal-panel';
    _panel.style.cssText = 
      'position:fixed;bottom:60px;left:50%;transform:translateX(-50%);width:720px;height:380px;' +
      'background:rgba(5,5,8,0.97);border:1px solid rgba(113,112,255,0.3);border-radius:10px;' +
      'z-index:99993;display:none;flex-direction:column;font-family:monospace;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);resize:both;overflow:hidden;';

    // Header — draggable
    var hdr = document.createElement('div');
    hdr.style.cssText = 
      'display:flex;justify-content:space-between;align-items:center;padding:8px 12px;' +
      'border-bottom:1px solid rgba(255,255,255,0.06);cursor:grab;flex-shrink:0;';
    hdr.innerHTML = 
      '<span style="color:#7170ff;font-size:12px;font-weight:600;">⚡ AGENT TERMINAL <span id="term-status" style="color:#555;font-size:9px;">offline</span></span>' +
      '<div style="display:flex;gap:6px;">' +
      '<button id="term-spawn-btn" style="background:rgba(85,187,119,0.15);border:1px solid rgba(85,187,119,0.3);color:#55bb77;border-radius:4px;padding:3px 8px;cursor:pointer;font-size:8px;font-family:monospace;">▶ SPAWN AGENT</button>' +
      '<button id="term-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div>';
    _panel.appendChild(hdr);

    // Terminal container
    var termDiv = document.createElement('div');
    termDiv.id = 'agent-terminal-container';
    termDiv.style.cssText = 'flex:1;padding:5px;overflow:hidden;';
    _panel.appendChild(termDiv);

    // Status bar
    var status = document.createElement('div');
    status.id = 'term-footer';
    status.style.cssText = 
      'display:flex;justify-content:space-between;padding:4px 10px;border-top:1px solid rgba(255,255,255,0.04);' +
      'font-size:8px;color:#555;flex-shrink:0;';
    status.innerHTML = '<span id="term-cwd">~/</span><span id="term-info">node-pty · xterm.js</span>';
    _panel.appendChild(status);

    document.body.appendChild(_panel);

    // Draggable header
    var dragging = false, dx = 0, dy = 0;
    hdr.onmousedown = function(e) {
      dragging = true; dx = e.clientX - _panel.offsetLeft; dy = e.clientY - _panel.offsetTop;
      hdr.style.cursor = 'grabbing';
    };
    document.addEventListener('mousemove', function(e) {
      if (!dragging) return;
      _panel.style.left = (e.clientX - dx) + 'px'; _panel.style.top = (e.clientY - dy) + 'px';
      _panel.style.bottom = 'auto'; _panel.style.transform = 'none';
    });
    document.addEventListener('mouseup', function() { dragging = false; hdr.style.cursor = 'grab'; });

    // Events
    document.getElementById('term-close-btn').onclick = close;
    document.getElementById('term-spawn-btn').onclick = spawnAgent;
  }

  function toggle() {
    if (!_panel) build();
    _open = !_open;
    _panel.style.display = _open ? 'flex' : 'none';
    if (_open && !_term) initTerminal();
  }

  function open() { if (!_open) toggle(); }
  function close() { 
    _open = false; 
    if (_panel) _panel.style.display = 'none';
    if (_ws) { try { _ws.close(); } catch(e) {} }
  }

  function initTerminal() {
    // Load xterm.js from CDN if needed
    if (typeof Terminal === 'undefined') {
      loadScript('https://cdn.jsdelivr.net/npm/@xterm/xterm@5.5.0/lib/xterm.min.js', function() {
        loadScript('https://cdn.jsdelivr.net/npm/@xterm/addon-fit@0.10.0/lib/addon-fit.min.js', function() {
          loadScript('https://cdn.jsdelivr.net/npm/@xterm/addon-web-links@0.11.0/lib/addon-web-links.min.js', function() {
            createTerminal();
          });
        });
      });
    } else {
      createTerminal();
    }
  }

  function loadScript(url, cb) {
    var s = document.createElement('script');
    s.src = url; s.onload = cb;
    document.head.appendChild(s);
  }

  function createTerminal() {
    var container = document.getElementById('agent-terminal-container');
    if (!container || typeof Terminal === 'undefined') return;
    
    _term = new Terminal({
      cursorBlink: true, cursorStyle: 'bar',
      fontSize: 12, fontFamily: '\'JetBrains Mono\', \'Fira Code\', monospace',
      theme: { background: '#050508', foreground: '#e0e0e0', cursor: '#7170ff',
               selectionBackground: 'rgba(113,112,255,0.3)', black: '#1a1a2e', red: '#cc5555',
               green: '#55bb77', yellow: '#d4af37', blue: '#7170ff', magenta: '#b388ff',
               cyan: '#00bcd4', white: '#e0e0e0', brightBlack: '#555', brightWhite: '#fff' },
      allowProposedApi: true, scrollback: 2000
    });
    
    if (typeof FitAddon !== 'undefined') {
      var fit = new FitAddon.FitAddon();
      _term.loadAddon(fit);
      _term.open(container);
      fit.fit();
      window.addEventListener('resize', function() { try { fit.fit(); } catch(e) {} });
    } else {
      _term.open(container);
    }

    if (typeof WebLinksAddon !== 'undefined') {
      _term.loadAddon(new WebLinksAddon.WebLinksAddon());
    }

    _term.writeln('\x1b[1;35m╔══════════════════════════════════╗\x1b[0m');
    _term.writeln('\x1b[1;35m║   ⚡ AGENT TERMINAL — sovrians  ║\x1b[0m');
    _term.writeln('\x1b[1;35m╚══════════════════════════════════╝\x1b[0m');
    _term.writeln('');
    _term.writeln('\x1b[90mClick ▶ SPAWN AGENT to launch the AI agent.\x1b[0m');
    _term.writeln('\x1b[90mThe agent can write code, modify the scene, and build.\x1b[0m');
    _term.writeln('');

    // Enable input when PTY connects
    _term.onData(function(data) {
      if (_ws && _ws.readyState === WebSocket.OPEN) {
        _ws.send(JSON.stringify({ type: 'input', data: data }));
      }
    });

    _term.onResize(function(size) {
      if (_ws && _ws.readyState === WebSocket.OPEN) {
        _ws.send(JSON.stringify({ type: 'resize', cols: size.cols, rows: size.rows }));
      }
    });
  }

  function spawnAgent() {
    if (_agentActive) return;
    var btn = document.getElementById('term-spawn-btn');
    btn.textContent = '⏳ SPAWNING...'; btn.style.color = '#d4af37';
    
    // Create PTY session via API
    var xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/terminal/spawn', true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(JSON.stringify({ 
      cols: _term ? _term.cols : 80, 
      rows: _term ? _term.rows : 24,
      cwd: '/root/dashboard_v3',
      agent: true  // auto-spawn AI agent inside
    }));
    
    xhr.onload = function() {
      if (xhr.status !== 200) { 
        _term.writeln('\x1b[31mFailed to spawn agent.\x1b[0m');
        btn.textContent = '▶ SPAWN AGENT'; btn.style.color = '#55bb77';
        return;
      }
      var data = JSON.parse(xhr.responseText);
      _sessionId = data.sessionId;
      
      // Connect WebSocket for PTY I/O
      var protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      var wsUrl = protocol + '//' + window.location.host + '/api/terminal/' + _sessionId;
      _ws = new WebSocket(wsUrl);
      
      _ws.onopen = function() {
        _agentActive = true;
        btn.textContent = '🟢 AGENT LIVE'; btn.style.color = '#55bb77';
        document.getElementById('term-status').textContent = 'connected';
        document.getElementById('term-status').style.color = '#55bb77';
        document.getElementById('term-cwd').textContent = '/root/dashboard_v3';
        
        // Resize PTY to match terminal
        if (_term) {
          _ws.send(JSON.stringify({ type: 'resize', cols: _term.cols, rows: _term.rows }));
        }
      };
      
      _ws.onmessage = function(event) {
        if (_term) _term.write(event.data);
      };
      
      _ws.onclose = function() {
        _agentActive = false;
        btn.textContent = '▶ SPAWN AGENT'; btn.style.color = '#55bb77';
        document.getElementById('term-status').textContent = 'disconnected';
        document.getElementById('term-status').style.color = '#cc5555';
        _ws = null;
      };
      
      _ws.onerror = function() {
        _term.writeln('\x1b[31mWebSocket error — agent connection lost.\x1b[0m');
      };
    };
    
    xhr.onerror = function() {
      if (_term) _term.writeln('\x1b[31mServer unreachable. Is the dashboard running?\x1b[0m');
      btn.textContent = '▶ SPAWN AGENT'; btn.style.color = '#55bb77';
    };
  }

  // Add toggle button to HUD bar
  setTimeout(function() {
    var bar = document.getElementById('room-hud-bar');
    if (bar) {
      var btn = document.createElement('button');
      btn.id = 'hud-term-btn';
      btn.innerHTML = '⚡ Agent';
      btn.style.cssText = 'background:rgba(8,9,10,0.9);border:1px solid rgba(113,112,255,0.3);color:#7170ff;border-radius:8px;padding:6px 14px;cursor:pointer;font-size:10px;font-family:monospace;margin-left:4px;';
      btn.onclick = toggle;
      bar.appendChild(btn);
    }
  }, 3000);

  window.AgentTerminal = { toggle: toggle, open: open, close: close, spawn: spawnAgent };
  
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function() { setTimeout(build, 1500); });
  else setTimeout(build, 1000);
  
  console.log('[T2] Agent Terminal panel loaded');
})();
