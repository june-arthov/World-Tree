// ═══ X7: ROOM SHARING — token-based access ═══
// Deployed: Ultrawork Rush, Phase X7

window.RoomSharing = {
  _currentRoom: null,

  init: function(roomId) {
    this._currentRoom = roomId;
    this._addShareButton();
    this._checkTokenOnJoin();
    console.log('[X7] RoomSharing initialized for room:', roomId);
  },

  // ── SHARE BUTTON ──
  _addShareButton: function() {
    // Add to HUD bar or room header
    var existing = document.getElementById('room-share-btn');
    if (existing) return;

    var btn = document.createElement('button');
    btn.id = 'room-share-btn';
    btn.textContent = '🔗 SHARE';
    btn.style.cssText = 
      'position:fixed;top:50px;right:16px;background:rgba(113,112,255,0.15);' +
      'border:1px solid rgba(113,112,255,0.3);color:#7170ff;border-radius:6px;' +
      'padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;' +
      'transition:all 0.2s;';
    btn.onmouseenter = function() { btn.style.background = 'rgba(113,112,255,0.25)'; };
    btn.onmouseleave = function() { btn.style.background = 'rgba(113,112,255,0.15)'; };
    btn.onclick = function() { window.RoomSharing.generateToken(); };
    document.body.appendChild(btn);
  },

  // ── GENERATE TOKEN ──
  generateToken: function(role) {
    role = role || 'spectator';
    var self = this;
    var xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/rooms/' + this._currentRoom + '/token', true);
    xhr.setRequestHeader('Content-Type', 'application/json');
    xhr.send(JSON.stringify({ role: role, createdBy: 'host' }));
    xhr.onload = function() {
      if (xhr.status === 200) {
        var data = JSON.parse(xhr.responseText);
        self._showTokenModal(data);
      }
    };
    xhr.onerror = function() {
      // Fallback: generate local token
      var localToken = Math.random().toString(36).substring(2, 10);
      self._showTokenModal({ token: localToken, url: '/room/' + self._currentRoom + '?token=' + localToken, local: true });
    };
  },

  // ── TOKEN MODAL ──
  _showTokenModal: function(data) {
    var existing = document.getElementById('token-modal');
    if (existing) existing.remove();

    var modal = document.createElement('div');
    modal.id = 'token-modal';
    modal.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);' +
      'background:rgba(8,9,10,0.97);border:1px solid rgba(113,112,255,0.3);' +
      'border-radius:12px;padding:20px;z-index:99999;font-family:monospace;' +
      'min-width:320px;box-shadow:0 8px 48px rgba(0,0,0,0.8);';

    modal.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">' +
      '<span style="color:#7170ff;font-size:14px;font-weight:600;">🔗 Share Room</span>' +
      '<button onclick="document.getElementById(\'token-modal\').remove()" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div>' +
      '<div style="color:#888;font-size:9px;margin-bottom:8px;">Share this link. Guests join as spectators.</div>' +
      '<div style="display:flex;gap:6px;margin-bottom:12px;">' +
      '<input id="token-url-input" type="text" value="' + (data.url || '') + '" readonly style="flex:1;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#f7f8f8;padding:8px;border-radius:6px;font-size:10px;font-family:monospace;">' +
      '<button id="copy-token-btn" style="background:rgba(113,112,255,0.15);border:1px solid rgba(113,112,255,0.3);color:#7170ff;border-radius:6px;padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;">COPY</button>' +
      '</div>' +
      '<div style="color:#555;font-size:8px;">Token: <b style="color:#888;">' + data.token + '</b> · ' + (data.local ? 'local only · ' : '') + 'expires in 24h</div>' +
      '<div style="margin-top:12px;display:flex;gap:6px;">' +
      '<button onclick="window.RoomSharing.generateToken(\'builder\')" style="flex:1;background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.2);color:#55bb77;border-radius:4px;padding:6px;cursor:pointer;font-size:9px;font-family:monospace;">🔨 Builder Token</button>' +
      '<button onclick="window.RoomSharing.generateToken(\'spectator\')" style="flex:1;background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:4px;padding:6px;cursor:pointer;font-size:9px;font-family:monospace;">👁 Spectator Token</button>' +
      '</div>';

    document.body.appendChild(modal);

    // Copy button
    document.getElementById('copy-token-btn').onclick = function() {
      var input = document.getElementById('token-url-input');
      input.select();
      document.execCommand('copy');
      this.textContent = '✓';
      this.style.color = '#55bb77';
      setTimeout(function() { 
        var b = document.getElementById('copy-token-btn');
        if (b) { b.textContent = 'COPY'; b.style.color = '#7170ff'; }
      }, 2000);
    };

    // Close on backdrop click
    modal.addEventListener('click', function(e) {
      if (e.target === modal) modal.remove();
    });
  },

  // ── CHECK TOKEN ON JOIN ──
  _checkTokenOnJoin: function() {
    var params = new URLSearchParams(window.location.search);
    var token = params.get('token');
    if (!token) return;

    var xhr = new XMLHttpRequest();
    xhr.open('GET', '/api/rooms/' + this._currentRoom + '/join?token=' + token, true);
    xhr.onload = function() {
      if (xhr.status === 200) {
        var data = JSON.parse(xhr.responseText);
        window._roomAccess = data.access;
        console.log('[X7] Room access:', data.access, data.reason || '');
        if (data.access === 'spectator') {
          window.RoomSharing._applySpectatorMode();
        }
      }
    };
    xhr.send();
  },

  // ── SPECTATOR MODE ──
  _applySpectatorMode: function() {
    // Hide edit tools
    var editTools = document.querySelectorAll('#jelly-panels-container, #forge-tools, .jelly-panel');
    editTools.forEach(function(el) { el.style.display = 'none'; });
    
    // Show spectator badge
    var badge = document.createElement('div');
    badge.id = 'spectator-badge';
    badge.textContent = '👁 SPECTATOR';
    badge.style.cssText = 
      'position:fixed;top:10px;left:50%;transform:translateX(-50%);' +
      'background:rgba(113,112,255,0.2);border:1px solid rgba(113,112,255,0.3);' +
      'color:#7170ff;border-radius:20px;padding:4px 16px;font-size:9px;' +
      'font-family:monospace;z-index:99999;pointer-events:none;';
    document.body.appendChild(badge);

    console.log('[X7] Spectator mode active — edit tools hidden');
  },

  getAccess: function() {
    return window._roomAccess || 'builder';
  },

  isSpectator: function() {
    return this.getAccess() === 'spectator';
  }
};

// Auto-init if room ID is in URL
setTimeout(function() {
  var roomMatch = window.location.pathname.match(/\/room\/([^/?]+)/);
  if (roomMatch) window.RoomSharing.init(roomMatch[1]);
  // Also try to detect from app state
  if (typeof currentRoom !== 'undefined' && currentRoom) window.RoomSharing.init(currentRoom);
}, 3000);

console.log('[X7] RoomSharing module loaded');
