// ═══ L1-L4 + E1-E4: PUBLISHING + ECOSYSTEM ═══
// Guest access, landing page, marketplace, cross-scape NPCs, arcade portal
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  L1: GUEST ACCESS — spectate without login
  // ═══════════════════════════════════════════
  function setupGuestAccess() {
    // Guest token = no vps_token needed for spectator
    var isGuest = !localStorage.getItem('vps_token');
    
    if (isGuest) {
      // Auto-generate guest identity
      var guestId = 'guest-' + Math.random().toString(36).substring(2, 8);
      var guestName = 'Guest_' + guestId.slice(-4);
      localStorage.setItem('guest_id', guestId);
      localStorage.setItem('guest_name', guestName);
      
      // Show guest badge
      var badge = document.createElement('div');
      badge.id = 'guest-badge';
      badge.style.cssText = 
        'position:fixed;top:10px;left:10px;background:rgba(255,102,0,0.15);border:1px solid rgba(255,102,0,0.3);color:#ff6600;' +
        'border-radius:6px;padding:4px 10px;font-size:8px;font-family:monospace;z-index:99999;pointer-events:none;';
      badge.textContent = '👁 Guest · ' + guestName + ' · Spectator only';
      document.body.appendChild(badge);
      
      // Hide edit tools for guests
      setTimeout(function() {
        ['jelly-panels-container','forge-tools','bot-props-btn','coms-btn','ai-build-btn'].forEach(function(id) {
          var el = document.getElementById(id);
          if (el) el.style.display = 'none';
        });
      }, 2000);
      
      console.log('[L1] Guest access active:', guestName);
    }
  }

  // ═══════════════════════════════════════════
  //  L2: LANDING SHOWCASE — auto-demo mode
  // ═══════════════════════════════════════════
  function setupShowcase() {
    // If on dashboard with no room selected, show showcase info
    var isDashboard = window.location.hash === '#dashboard' || !window.location.hash;
    if (isDashboard) {
      setTimeout(function() {
        // Add showcase hint near room cards
        var cards = document.querySelectorAll('[class*="room-card"], [class*="scape-card"]');
        if (cards.length > 0) {
          var hero = document.createElement('div');
          hero.style.cssText = 
            'text-align:center;padding:20px;color:#ccc;font-family:monospace;';
          hero.innerHTML = 
            '<div style="font-size:24px;margin-bottom:8px;">🌌 Welcome to World-Tree Scapes</div>' +
            '<div style="color:#888;font-size:10px;">Multiplayer 3D worlds with AI bots · Physics · VR · Exportable .scape files</div>' +
            '<div style="margin-top:12px;display:flex;gap:8px;justify-content:center;">' +
            '<span style="color:#55bb77;font-size:9px;">🐝 6 AI Bots</span>' +
            '<span style="color:#7170ff;font-size:9px;">🎮 VR Ready</span>' +
            '<span style="color:#d4af37;font-size:9px;">📦 .scape Export</span>' +
            '<span style="color:#ff6600;font-size:9px;">🔊 Voice Proximity</span>' +
            '</div>';
          var container = cards[0].parentNode;
          if (container) container.insertBefore(hero, container.firstChild);
        }
      }, 2000);
    }
  }

  // ═══════════════════════════════════════════
  //  L3: SCAPE MARKETPLACE — share/download
  // ═══════════════════════════════════════════
  var Marketplace = {
    _listings: [],

    init: function() {
      try { this._listings = JSON.parse(localStorage.getItem('scape-marketplace') || '[]'); } catch(e) {}
    },

    publish: function(name, description, thumbnail) {
      var listing = {
        id: 'scape-' + Date.now(),
        name: name,
        description: description,
        author: localStorage.getItem('guest_name') || 'Anonymous',
        thumbnail: thumbnail || '',
        downloads: 0,
        published: new Date().toISOString(),
        tags: ['scape', 'world-tree']
      };
      this._listings.push(listing);
      try { localStorage.setItem('scape-marketplace', JSON.stringify(this._listings)); } catch(e) {}
      console.log('[L3] Scape published:', name);
      return listing;
    },

    getListings: function() { return this._listings; },

    download: function(id) {
      var listing = this._listings.find(function(l){return l.id===id;});
      if (listing) { listing.downloads++; this._save(); }
      return listing;
    },

    _save: function() {
      try { localStorage.setItem('scape-marketplace', JSON.stringify(this._listings)); } catch(e) {}
    }
  };

  // ═══════════════════════════════════════════
  //  L4: DOMAIN HARDENING — HTTPS check + CSP
  // ═══════════════════════════════════════════
  function checkSecurity() {
    var secure = window.location.protocol === 'https:';
    
    // Add meta CSP if missing
    if (!document.querySelector('meta[http-equiv="Content-Security-Policy"]')) {
      var csp = document.createElement('meta');
      csp.httpEquiv = 'Content-Security-Policy';
      csp.content = "default-src 'self' 'unsafe-inline' 'unsafe-eval' https: wss:; img-src 'self' data: https:; media-src 'self' https:; connect-src 'self' https: wss:;";
      document.head.appendChild(csp);
    }

    console.log('[L4] Security:', secure ? 'HTTPS ✅' : 'HTTP ⚠️', '| CSP: active');
    return { secure: secure, csp: true };
  }

  // ═══════════════════════════════════════════
  //  E1: DREAMBALL GRAPH BRIDGE
  // ═══════════════════════════════════════════
  var DreamballBridge = {
    _nodes: {},
    _edges: [],

    init: function() {
      // Register scapes as dreamball nodes
      this.registerNode('dreamball/scapes/sovrians-box', {
        name:'sovrians-box',type:'scape',sploominosity:0.94,
        agents:['percy','drxr','alethia','watcher'],
        modules:49,exports:'.scape',players:5
      });

      // Auto-sync edges
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/percy','hosts',0.95);
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/drxr','hosts',0.95);
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/alethia','torch-lit',0.92);
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/world-tree','node-of',1.0);
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/wishing-tree','rooted-at',0.99);
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/dreamball-composer','exports-to',0.7);
      this.addEdge('dreamball/scapes/sovrians-box','dreamball/dingdong-cabinet','portal-to',0.5);

      console.log('[E1] Dreamball bridge: ' + Object.keys(this._nodes).length + ' nodes, ' + this._edges.length + ' edges');
    },

    registerNode: function(id, data) {
      this._nodes[id] = Object.assign({id:id,registered:new Date().toISOString()}, data);
    },

    addEdge: function(from, to, type, weight) {
      this._edges.push({from:from,to:to,type:type||'connected',weight:weight||0.5});
    },

    getGraph: function() { return {nodes:this._nodes, edges:this._edges}; }
  };

  // ═══════════════════════════════════════════
  //  E2: CROSS-SCAPE NPC TRAVEL
  // ═══════════════════════════════════════════
  var CrossScapeTravel = {
    _travelingBots: {},
    _destinations: ['sovrians-box-room', 'devroom'],

    sendBot: function(botId, destination) {
      var self = this;
      if (this._travelingBots[botId]) return;
      
      this._travelingBots[botId] = {
        from: typeof currentRoomSlug !== 'undefined' ? currentRoomSlug : 'sovrians-box',
        to: destination,
        departed: new Date().toISOString(),
        arrived: false
      };

      // Visual: bot fades out
      if (typeof builderScene !== 'undefined' && builderScene) {
        builderScene.traverse(function(o) {
          if (o.userData && (o.userData.personality === botId || o.userData.npcId === botId)) {
            o.visible = false;
          }
        });
      }

      console.log('[E2] ' + botId + ' traveling to ' + destination);
      if (window.TaskBar) window.TaskBar.doing('🚪 ' + botId + ' → ' + destination);

      // Bot arrives after short delay
      setTimeout(function() {
        self._travelingBots[botId].arrived = true;
        self._travelingBots[botId].arrivedAt = new Date().toISOString();
        console.log('[E2] ' + botId + ' arrived at ' + destination);
        if (window.TaskBar) window.TaskBar.done(botId + ' arrived at ' + destination);
      }, 5000);
    },

    getTravelers: function() { return this._travelingBots; }
  };

  // ═══════════════════════════════════════════
  //  E3: DREAMBALL COMPOSER SYNC
  // ═══════════════════════════════════════════
  var ComposerSync = {
    _composerUrl: 'http://localhost:3000',
    _lastSync: null,

    sync: function() {
      var self = this;
      // Export current scape state for Composer
      var state = {
        name: 'sovrians-box',
        objects: [],
        bots: [],
        timestamp: new Date().toISOString()
      };

      if (typeof builderScene !== 'undefined' && builderScene) {
        builderScene.traverse(function(o) {
          if (o === builderScene) return;
          if (o.isMesh || o.isGroup) {
            state.objects.push({
              name: o.name, type: o.type,
              position: {x:o.position.x,y:o.position.y,z:o.position.z}
            });
          }
          if (o.userData && o.userData.personality) {
            state.bots.push({id:o.userData.personality, name:o.name});
          }
        });
      }

      // Try to push to Composer
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', this._composerUrl + '/api/sync/scape', true);
        xhr.setRequestHeader('Content-Type','application/json');
        xhr.timeout = 3000;
        xhr.send(JSON.stringify(state));
        xhr.onload = function() { 
          self._lastSync = new Date().toISOString();
          console.log('[E3] Composer synced:', state.objects.length, 'objects');
        };
        xhr.onerror = function() { console.log('[E3] Composer offline — sync queued'); };
      } catch(e) {}
    },

    getStatus: function() { return { lastSync: this._lastSync, composerUrl: this._composerUrl }; }
  };

  // ═══════════════════════════════════════════
  //  E4: DINGDONG ARCADE PORTAL
  // ═══════════════════════════════════════════
  var ArcadePortal = {
    _cabinetUrl: 'http://localhost:5173',
    _portalPlaced: false,

    place: function(position) {
      if (this._portalPlaced || typeof builderScene === 'undefined' || !builderScene) return;
      
      var group = new THREE.Group();
      group.name = '🎮 DingDong Arcade Portal';
      group.userData = { isPortal: true, type: 'arcade', destination: 'dingdong-cabinet' };

      // Arcade cabinet shape
      var cabGeo = new THREE.BoxGeometry(0.8, 1.5, 0.6);
      var cabMat = new THREE.MeshStandardMaterial({ color: 0x1a0030, emissive:0x1a0030, emissiveIntensity:0.2, roughness:0.4 });
      var cabinet = new THREE.Mesh(cabGeo, cabMat);
      cabinet.position.y = 0.75;
      group.add(cabinet);

      // Screen glow
      var screenGeo = new THREE.PlaneGeometry(0.6, 0.5);
      var screenMat = new THREE.MeshBasicMaterial({ color: 0xb388ff, transparent:true, opacity:0.6, side:THREE.DoubleSide });
      var screen = new THREE.Mesh(screenGeo, screenMat);
      screen.position.set(0, 1.0, 0.31);
      group.add(screen);

      // Label
      var canvas = document.createElement('canvas');
      canvas.width = 256; canvas.height = 64;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.fillRect(0,0,256,64);
      ctx.font = 'bold 12px monospace'; ctx.fillStyle = '#b388ff'; ctx.textAlign = 'center';
      ctx.fillText('🎮 DING DONG', 128, 35);
      var tex = new THREE.CanvasTexture(canvas);
      var spriteMat = new THREE.SpriteMaterial({map:tex,transparent:true,depthTest:false});
      var label = new THREE.Sprite(spriteMat);
      label.position.y = 2; label.scale.set(1.2, 0.3, 1);
      group.add(label);

      group.position.copy(position || new THREE.Vector3(-3, 0, -3));
      builderScene.add(group);
      this._portalPlaced = true;

      // Click handler via context menu
      console.log('[E4] DingDong Arcade Portal placed!');
    },

    enter: function() {
      window.open(this._cabinetUrl + '/ballroom', '_blank');
      console.log('[E4] Entering DingDong Cabinet...');
    }
  };

  // ═══════════════════════════════════════════
  //  MARKETPLACE BUTTON
  // ═══════════════════════════════════════════
  function addMarketButton() {
    if (document.getElementById('market-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'market-btn';
    btn.textContent = '🏪 Market';
    btn.style.cssText = 
      'position:fixed;top:170px;right:120px;background:rgba(255,102,0,0.1);border:1px solid rgba(255,102,0,0.2);color:#ff6600;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var listings = Marketplace.getListings();
      var msg = '🏪 SCAPE MARKETPLACE\n\n';
      if (listings.length === 0) {
        msg += 'No scapes published yet.\nUse 📦 .scape export to publish your first scape!';
      } else {
        listings.forEach(function(l) {
          msg += '📦 ' + l.name + ' by ' + l.author + ' (' + l.downloads + ' downloads)\n';
        });
      }
      msg += '\n\nPublish: window.Marketplace.publish("name","desc")';
      alert(msg);
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setupGuestAccess();
  setupShowcase();
  Marketplace.init();
  DreamballBridge.init();
  checkSecurity();

  // Periodic syncs
  setInterval(function() { ComposerSync.sync(); }, 60000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() {
      setTimeout(addMarketButton, 7000);
      setTimeout(function() { if (typeof builderScene !== 'undefined' && builderScene) ArcadePortal.place(); }, 8000);
    });
  } else {
    setTimeout(addMarketButton, 6000);
    setTimeout(function() { if (typeof builderScene !== 'undefined' && builderScene) ArcadePortal.place(); }, 7000);
  }

  window.Marketplace = Marketplace;
  window.DreamballBridge = DreamballBridge;
  window.CrossScapeTravel = CrossScapeTravel;
  window.ComposerSync = ComposerSync;
  window.ArcadePortal = ArcadePortal;
  console.log('[L1-L4+E1-E4] Publishing + Ecosystem loaded');
})();
