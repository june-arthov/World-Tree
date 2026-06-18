// ═══ X14: WebRTC P2P — Peer-to-peer object streaming ═══
// Data channels between peers, transform sync, discovery via existing WebSocket
// Deployed: Phase X14

window.P2PNetwork = {
  _peers: {},          // peerId -> { pc, dc, connected }
  _localId: null,
  _signaling: null,    // WebSocket ref
  _enabled: false,
  _config: { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] },
  _syncQueue: [],
  _syncInterval: null,

  init: function(wsRef) {
    if (this._enabled) return;
    
    this._localId = 'peer-' + Math.random().toString(36).substring(2, 8);
    this._signaling = wsRef;
    this._enabled = true;

    // Listen for signaling messages on existing WebSocket
    this._hookSignaling();
    
    // Start sync loop
    this._syncInterval = setInterval(this._syncAll.bind(this), 100); // 10Hz
    
    console.log('[X14] P2P network initialized — ID:', this._localId);
  },

  // ── HOOK INTO EXISTING WEBSOCKET FOR SIGNALING ──
  _hookSignaling: function() {
    // Listen for p2p-signal messages
    var self = this;
    var origOnMessage = window._wsOnMessage;
    
    window.addEventListener('p2p-signal', function(e) {
      self._onSignal(e.detail);
    });

    // If we have direct WS access, hook it
    if (window._ws) {
      var origHandler = window._ws.onmessage;
      window._ws.onmessage = function(event) {
        try {
          var data = JSON.parse(event.data);
          if (data.type === 'p2p-signal') {
            self._onSignal(data);
          }
        } catch(e) {}
        if (origHandler) origHandler.call(window._ws, event);
      };
    }
  },

  // ── SEND SIGNAL VIA WS ──
  _sendSignal: function(targetId, signal) {
    if (window._ws && window._ws.readyState === WebSocket.OPEN) {
      window._ws.send(JSON.stringify({
        type: 'p2p-signal',
        from: this._localId,
        to: targetId,
        signal: signal
      }));
    }
  },

  // ── HANDLE INCOMING SIGNAL ──
  _onSignal: function(data) {
    if (data.to !== this._localId) return;
    
    var peerId = data.from;
    var peer = this._peers[peerId];
    
    if (!peer) {
      peer = this._createPeer(peerId);
    }

    if (data.signal.type === 'offer') {
      peer.pc.setRemoteDescription(new RTCSessionDescription(data.signal))
        .then(function() { return peer.pc.createAnswer(); })
        .then(function(answer) { peer.pc.setLocalDescription(answer); return answer; })
        .then(function(answer) {
          this._sendSignal(peerId, answer);
        }.bind(this))
        .catch(function(e) { console.warn('[X14] Signal error:', e.message); });
    } else if (data.signal.type === 'answer') {
      peer.pc.setRemoteDescription(new RTCSessionDescription(data.signal))
        .catch(function(e) { console.warn('[X14] Answer error:', e.message); });
    } else if (data.signal.candidate) {
      peer.pc.addIceCandidate(new RTCIceCandidate(data.signal))
        .catch(function(e) {});
    }
  },

  // ── CREATE PEER CONNECTION ──
  _createPeer: function(peerId) {
    var self = this;
    var pc = new RTCPeerConnection(this._config);
    var dc = pc.createDataChannel('object-sync', { ordered: false, maxRetransmits: 0 });
    
    var peer = { pc: pc, dc: dc, connected: false, id: peerId };
    this._peers[peerId] = peer;

    // Data channel open
    dc.onopen = function() {
      peer.connected = true;
      console.log('[X14] P2P connected to:', peerId);
      self._showPeerToast(peerId, 'connected');
    };

    dc.onclose = function() {
      peer.connected = false;
      console.log('[X14] P2P disconnected:', peerId);
    };

    dc.onmessage = function(event) {
      self._onDataMessage(peerId, event.data);
    };

    // ICE candidates
    pc.onicecandidate = function(event) {
      if (event.candidate) {
        self._sendSignal(peerId, { candidate: event.candidate });
      }
    };

    // Connection state
    pc.onconnectionstatechange = function() {
      if (pc.connectionState === 'connected') {
        peer.connected = true;
      }
    };

    // Create offer if we're the initiator
    pc.createOffer()
      .then(function(offer) { return pc.setLocalDescription(offer); })
      .then(function() {
        self._sendSignal(peerId, pc.localDescription);
      })
      .catch(function(e) { console.warn('[X14] Offer error:', e.message); });

    return peer;
  },

  // ── CONNECT TO PEER ──
  connect: function(peerId) {
    if (this._peers[peerId]) return;
    this._createPeer(peerId);
  },

  // ── SEND OBJECT SYNC ──
  _syncAll: function() {
    if (typeof builderScene === 'undefined' || !builderScene) return;
    var self = this;
    var connectedPeers = Object.values(this._peers).filter(function(p) { return p.connected && p.dc.readyState === 'open'; });
    if (connectedPeers.length === 0) return;

    // Only sync every 10th tick (10Hz = sync at 1Hz)
    this._syncTick = (this._syncTick || 0) + 1;
    if (this._syncTick % 10 !== 0) return;

    // Collect transforms
    var updates = [];
    builderScene.traverse(function(o) {
      if (o === builderScene || !o.userData._syncable) return;
      updates.push({
        uuid: o.uuid,
        px: Math.round(o.position.x * 100) / 100,
        py: Math.round(o.position.y * 100) / 100,
        pz: Math.round(o.position.z * 100) / 100,
        rx: Math.round(o.rotation.x * 100) / 100,
        ry: Math.round(o.rotation.y * 100) / 100,
        rz: Math.round(o.rotation.z * 100) / 100
      });
    });

    if (updates.length === 0) return;

    var msg = JSON.stringify({ type: 'sync', objects: updates, t: Date.now() });
    connectedPeers.forEach(function(peer) {
      try { peer.dc.send(msg); } catch(e) {}
    });
  },

  // ── RECEIVE DATA MESSAGE ──
  _onDataMessage: function(peerId, data) {
    try {
      var msg = JSON.parse(data);
      if (msg.type === 'sync') {
        this._applySync(msg.objects);
      }
    } catch(e) {}
  },

  // ── APPLY SYNC ──
  _applySync: function(objects) {
    if (typeof builderScene === 'undefined' || !builderScene) return;
    
    // Build lookup
    var lookup = {};
    builderScene.traverse(function(o) {
      lookup[o.uuid] = o;
    });

    objects.forEach(function(update) {
      var obj = lookup[update.uuid];
      if (!obj) return;
      // Smooth interpolation
      obj.position.x += (update.px - obj.position.x) * 0.3;
      obj.position.y += (update.py - obj.position.y) * 0.3;
      obj.position.z += (update.pz - obj.position.z) * 0.3;
      obj.rotation.x += (update.rx - obj.rotation.x) * 0.3;
      obj.rotation.y += (update.ry - obj.rotation.y) * 0.3;
      obj.rotation.z += (update.rz - obj.rotation.z) * 0.3;
    });
  },

  // ── TOAST ──
  _showPeerToast: function(peerId, status) {
    if (!window.showSaveToast) return;
    window.showSaveToast(1, 0, null, 0);
    var toast = document.getElementById('save-toast');
    if (toast) {
      toast.innerHTML = '<span style="font-size:16px;">🔗</span> P2P: <b>' + peerId + '</b> ' + status;
    }
  },

  // ── GET STATS ──
  getStats: function() {
    var connected = 0, total = Object.keys(this._peers).length;
    Object.values(this._peers).forEach(function(p) { if (p.connected) connected++; });
    return { connected: connected, total: total, localId: this._localId };
  },

  // ── CLEANUP ──
  destroy: function() {
    if (this._syncInterval) clearInterval(this._syncInterval);
    Object.values(this._peers).forEach(function(p) {
      if (p.dc) p.dc.close();
      if (p.pc) p.pc.close();
    });
    this._peers = {};
    this._enabled = false;
  }
};

// Auto-init when WS is available
var p2pCheck = setInterval(function() {
  if (window._ws || (typeof ws !== 'undefined')) {
    clearInterval(p2pCheck);
    window.P2PNetwork.init(window._ws || ws);
  }
}, 1000);

console.log('[X14] P2PNetwork module loaded');
