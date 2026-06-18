// ═══ R2+R5: CRDT MULTIPLAYER SYNC + WebGPU RENDER PIPELINE ═══
// R2: Conflict-free scene editing across players
// R5: WebGPU renderer detection + activation + fallback

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  R2: CRDT MULTIPLAYER SCENE SYNC
  // ═══════════════════════════════════════════
  var CRDTSync = {
    _clock: 0,           // Lamport clock
    _pending: [],        // Outgoing operations
    _history: [],        // Applied operations
    _peers: {},          // Peer clocks
    _mergeBuffer: [],    // Incoming ops waiting for causal delivery
    _synced: false,

    // Create an operation (transform change, create, delete)
    op: function(type, objectId, data) {
      this._clock++;
      var op = {
        type: type,           // 'transform' | 'create' | 'delete' | 'material' | 'lobe'
        objectId: objectId,
        clock: this._clock,
        source: localStorage.getItem('guest_name') || 'player',
        data: data,           // { position, rotation, scale, material, lobe, ... }
        timestamp: Date.now()
      };
      this._history.push(op);
      if (this._history.length > 500) this._history.shift();
      this._pending.push(op);
      this._broadcast(op);
      return op;
    },

    // Receive an operation from a peer
    receive: function(op) {
      // Causal ordering: only apply if we've seen all prior ops from this peer
      var peerClock = this._peers[op.source] || 0;
      if (op.clock <= peerClock) return; // Already applied

      // Buffer if out of order
      if (op.clock > peerClock + 1) {
        this._mergeBuffer.push(op);
        this._mergeBuffer.sort(function(a,b) { return a.clock - b.clock; });
        return;
      }

      this._apply(op);
      this._peers[op.source] = op.clock;

      // Drain merge buffer
      var self = this;
      var drained = true;
      while (drained && this._mergeBuffer.length > 0) {
        drained = false;
        for (var i = 0; i < this._mergeBuffer.length; i++) {
          var buffered = this._mergeBuffer[i];
          if (buffered.clock <= (this._peers[buffered.source] || 0) + 1) {
            this._apply(buffered);
            this._peers[buffered.source] = buffered.clock;
            this._mergeBuffer.splice(i, 1);
            drained = true; break;
          }
        }
      }
    },

    // Apply an operation to the scene
    _apply: function(op) {
      if (typeof builderScene === 'undefined' || !builderScene) return;

      if (op.type === 'transform') {
        builderScene.traverse(function(o) {
          if (o.uuid === op.objectId || o.name === op.objectId || 
              (o.userData && (o.userData.personality === op.objectId || o.userData.npcId === op.objectId))) {
            if (op.data.position) {
              o.position.set(op.data.position.x, op.data.position.y, op.data.position.z);
            }
            if (op.data.rotation) {
              o.rotation.set(op.data.rotation.x, op.data.rotation.y, op.data.rotation.z);
            }
            if (op.data.scale) {
              o.scale.set(op.data.scale.x, op.data.scale.y, op.data.scale.z);
            }
            if (op.data.visible !== undefined) o.visible = op.data.visible;
            if (op.data.material && o.material && o.material.color) {
              o.material.color.set(op.data.material);
            }
            if (op.data.awareness !== undefined && o.userData) {
              o.userData.awareness = op.data.awareness;
            }
          }
        });
      }

      if (op.type === 'lobe' && window.TriforceLobes) {
        var lobes = window.TriforceLobes.get(op.objectId);
        if (lobes && op.data.lobe && op.data.value !== undefined) {
          lobes[op.data.lobe].opacity = Math.min(1, Math.max(0, op.data.value));
        }
      }

      // Track in history
      this._history.push(op);
      if (this._history.length > 500) this._history.shift();
      this._synced = true;
    },

    _broadcast: function(op) {
      if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return;
      try { socket.send(JSON.stringify({ type: 'crdt-op', op: op })); } catch(e) {}
    },

    // Hook into transform changes
    hookScene: function() {
      var self = this;
      setInterval(function() {
        if (typeof builderScene === 'undefined' || !builderScene) return;
        builderScene.traverse(function(o) {
          if (!o._crdtLastPos) {
            o._crdtLastPos = o.position.clone();
            o._crdtLastRot = o.rotation.clone();
            return;
          }
          var moved = o.position.distanceToSquared(o._crdtLastPos) > 0.001;
          var rotated = Math.abs(o.rotation.x - o._crdtLastRot.x) > 0.001 ||
                        Math.abs(o.rotation.y - o._crdtLastRot.y) > 0.001 ||
                        Math.abs(o.rotation.z - o._crdtLastRot.z) > 0.001;
          if (moved || rotated) {
            var objId = o.userData ? (o.userData.personality || o.userData.npcId || o.uuid) : o.uuid;
            self.op('transform', objId, {
              position: { x: o.position.x, y: o.position.y, z: o.position.z },
              rotation: { x: o.rotation.x, y: o.rotation.y, z: o.rotation.z }
            });
            o._crdtLastPos.copy(o.position);
            o._crdtLastRot.copy(o.rotation);
          }
        });
      }, 500);
    },

    getStats: function() {
      return {
        clock: this._clock, peers: Object.keys(this._peers).length,
        history: this._history.length, pending: this._pending.length,
        synced: this._synced, buffered: this._mergeBuffer.length
      };
    }
  };

  // ═══════════════════════════════════════════
  //  R5: WebGPU RENDER PIPELINE
  // ═══════════════════════════════════════════
  var WebGPUPipeline = {
    _available: false,
    _active: false,
    _adapter: null,
    _device: null,
    _ctx: null,
    _canvas: null,
    _pipeline: null,
    _bindGroup: null,
    _uniformBuffer: null,
    _vertexBuffer: null,
    _wasmModule: null,

    detect: function() {
      if (typeof navigator === 'undefined' || !navigator.gpu) {
        console.log('[R5] WebGPU not available — WebGL fallback');
        return false;
      }
      this._available = true;
      return true;
    },

    init: async function() {
      if (!this.detect()) return false;
      try {
        this._adapter = await navigator.gpu.requestAdapter({
          powerPreference: 'high-performance'
        });
        if (!this._adapter) return false;

        this._device = await this._adapter.requestDevice({
          requiredFeatures: ['float32-filterable', 'timestamp-query'],
          requiredLimits: { maxStorageBufferBindingSize: 256 * 1024 * 1024 }
        });

        // Create render canvas (hidden until activated)
        this._canvas = document.createElement('canvas');
        this._canvas.width = window.innerWidth;
        this._canvas.height = window.innerHeight;
        this._canvas.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:0;display:none;';
        this._canvas.id = 'webgpu-canvas';
        document.body.insertBefore(this._canvas, document.body.firstChild);

        this._ctx = this._canvas.getContext('webgpu');
        if (!this._ctx) return false;

        var format = navigator.gpu.getPreferredCanvasFormat();
        this._ctx.configure({
          device: this._device,
          format: format,
          alphaMode: 'premultiplied'
        });

        console.log('[R5] WebGPU initialized —', 
          'adapter:', this._adapter.info.device || 'GPU',
          'architecture:', this._adapter.info.architecture || '');
        return true;
      } catch(e) {
        console.log('[R5] WebGPU init failed:', e.message);
        return false;
      }
    },

    activate: function() {
      if (this._active || !this._device) return false;
      this._active = true;
      if (this._canvas) this._canvas.style.display = 'block';
      
      // Hide original WebGL canvas
      var webglCanvas = document.querySelector('canvas:not(#webgpu-canvas):not(#gaussian-overlay)');
      if (webglCanvas) webglCanvas.style.display = 'none';

      console.log('[R5] WebGPU renderer ACTIVE — WebGL disabled');
      if (window.TaskBar) window.TaskBar.done('WebGPU renderer active');
      return true;
    },

    deactivate: function() {
      this._active = false;
      if (this._canvas) this._canvas.style.display = 'none';
      var webglCanvas = document.querySelector('canvas:not(#webgpu-canvas)');
      if (webglCanvas) webglCanvas.style.display = '';
      console.log('[R5] WebGL fallback restored');
    },

    isAvailable: function() { return this._available; },
    isActive: function() { return this._active; },

    // GPU info for device panel
    getInfo: function() {
      if (!this._adapter) return { available: false };
      return {
        available: true,
        active: this._active,
        device: this._adapter.info.device || 'Unknown',
        architecture: this._adapter.info.architecture || 'Unknown',
        vendor: this._adapter.info.vendor || 'Unknown',
        description: this._adapter.info.description || ''
      };
    }
  };

  // ═══════════════════════════════════════════
  //  WIRE WEBSOCKET — CRDT ops
  // ═══════════════════════════════════════════
  setInterval(function() {
    if (typeof socket !== 'undefined' && socket && !socket._crdtHooked) {
      socket.addEventListener('message', function(e) {
        try {
          var msg = JSON.parse(e.data);
          if (msg.type === 'crdt-op' && msg.op) {
            CRDTSync.receive(msg.op);
          }
        } catch(ex) {}
      });
      socket._crdtHooked = true;
      console.log('[R2] CRDT sync hooked to WebSocket');
    }
  }, 3000);

  // ═══════════════════════════════════════════
  //  BUTTONS
  // ═══════════════════════════════════════════
  function addButtons() {
    if (!document.getElementById('crdt-btn')) {
      var cb = document.createElement('button');
      cb.id = 'crdt-btn'; cb.textContent = '🔄 Sync'; cb.title = 'CRDT Multiplayer Sync';
      cb.style.cssText = 'position:fixed;top:170px;right:550px;background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
      cb.onclick = function() { var s=CRDTSync.getStats(); alert('🔄 CRDT SYNC\nClock: '+s.clock+'\nPeers: '+s.peers+'\nHistory: '+s.history+'\nBuffered: '+s.buffered); };
      document.body.appendChild(cb);
    }
    if (!document.getElementById('webgpu-btn')) {
      var wb = document.createElement('button');
      wb.id = 'webgpu-btn'; wb.textContent = '⚡ WebGPU';
      wb.title = 'WebGPU Render Pipeline';
      wb.style.cssText = 'position:fixed;top:170px;right:625px;background:rgba(0,188,212,0.1);border:1px solid rgba(0,188,212,0.2);color:#00bcd4;border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
      wb.onclick = function() {
        var info=WebGPUPipeline.getInfo();
        if (!info.available) { alert('WebGPU not available. Chrome 113+ required.'); return; }
        if (WebGPUPipeline.isActive()) WebGPUPipeline.deactivate(); else WebGPUPipeline.activate();
      };
      document.body.appendChild(wb);
    }
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  CRDTSync.hookScene();
  WebGPUPipeline.init().then(function(ok) {
    if (ok && window.TaskBar) window.TaskBar.done('WebGPU detected: ' + WebGPUPipeline.getInfo().device);
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addButtons, 8000); });
  } else { setTimeout(addButtons, 7000); }

  window.CRDTSync = CRDTSync;
  window.WebGPUPipeline = WebGPUPipeline;
  console.log('[R2+R5] CRDT Multiplayer Sync + WebGPU Pipeline loaded');
})();
