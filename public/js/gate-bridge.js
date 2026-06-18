// ═══ D: ELDARIS GATE BRIDGE — scape ↔ desktop portal ═══
// Minimal scaffold. Gate sends messages via WebSocket.
// Scape receives: open room, spawn object, trigger export.
// Future: full Tauri + Blender MCP integration.

(function() {
  'use strict';

  var GateBridge = {
    _connected: false,
    _handlers: {},

    init: function() {
      this._wireSocket();
      console.log('[GateBridge] Listening for Eldaris Gate messages');
    },

    // Handle incoming Gate commands
    on: function(cmd, handler) {
      this._handlers[cmd] = handler;
    },

    _wireSocket: function() {
      var self = this;
      setInterval(function() {
        if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return;
        if (socket._gateHooked) return;
        
        var origHandler = socket.onmessage;
        socket.addEventListener('message', function(e) {
          try {
            var msg = JSON.parse(e.data);
            if (msg.type !== 'gate-command') return;
            
            self._connected = true;
            console.log('[GateBridge] Received:', msg.cmd, msg.data);

            switch (msg.cmd) {
              case 'open-room':
                if (typeof currentRoomSlug !== 'undefined' && currentRoomSlug === msg.data.slug) return;
                if (typeof router !== 'undefined') router.navigate('room/' + msg.data.slug);
                break;
              case 'spawn-object':
                if (typeof SceneBuilder !== 'undefined') SceneBuilder.build(msg.data.desc || 'a glowing sphere');
                break;
              case 'export-scape':
                if (typeof ExportScape !== 'undefined') ExportScape();
                break;
              case 'screenshot':
                var c = document.querySelector('canvas');
                if (c) { var a = document.createElement('a'); a.href = c.toDataURL(); a.download = 'gate-capture.png'; a.click(); }
                break;
              case 'set-mode':
                if (typeof ModeController !== 'undefined') ModeController.setMode(msg.data.mode || 'user');
                break;
              case 'ping':
                if (socket.readyState === WebSocket.OPEN) {
                  socket.send(JSON.stringify({ type: 'gate-pong', modules: document.querySelectorAll('script[src*="/js/"]').length, fps: window.HADES ? window.HADES._lastMetrics().fps : '?' }));
                }
                break;
              default:
                if (self._handlers[msg.cmd]) self._handlers[msg.cmd](msg.data);
            }
          } catch(ex) {}
        });
        socket._gateHooked = true;
        console.log('[GateBridge] Connected to Eldaris Gate');
        if (window.TaskBar) window.TaskBar.done('Eldaris Gate linked');
      }, 3000);
    },

    // Send status to Gate
    notify: function(event, data) {
      if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return;
      try { socket.send(JSON.stringify({ type: 'gate-event', event: event, data: data })); } catch(e) {}
    }
  };

  GateBridge.init();
  if (window.TaskBar) window.TaskBar.doing('Gate bridge: listening');

  window.GateBridge = GateBridge;
  console.log('[D] Eldaris Gate bridge active — 7 commands');
})();
