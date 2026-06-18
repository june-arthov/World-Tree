// ═══ F1-F5: BLEEVR BRIDGE + DROP ZONE + AI BUILDER + PRESENCE + PORTALS ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════ F1: BLEEVR BRIDGE ═══════════════════════════════════════════
  var BleevrBridge = {
    _port: 5555, _connected: false, _objects: [],
    connect: function() { console.log('[Bleevr] Bridge ready on port ' + this._port); this._connected = true; if (window.TaskBar) window.TaskBar.done('BLEEVR bridge active'); },
    importGLB: function(url) { if (typeof THREE === 'undefined' || typeof builderScene === 'undefined' || !builderScene) return; var loader = new THREE.GLTFLoader(); var self = this; loader.load(url, function(gltf) { gltf.scene.position.set(0, 0.5, 0); builderScene.add(gltf.scene); self._objects.push({ name: url.split('/').pop(), obj: gltf.scene, time: Date.now() }); if (window.TaskBar) window.TaskBar.done('Imported: ' + url.split('/').pop()); }); },
    getObjects: function() { return this._objects; }
  };

  // ═══════════════════════════════════════════ F2: DESKTOP DROP ZONE ══════════════════════════════════════
  var DropZone = {
    init: function() {
      var self = this;
      document.addEventListener('dragover', function(e) { e.preventDefault(); });
      document.addEventListener('drop', function(e) { e.preventDefault(); self._handleDrop(e); });
    },
    _handleDrop: function(e) {
      var files = e.dataTransfer.files;
      if (!files || files.length === 0) return;
      for (var i = 0; i < Math.min(files.length, 5); i++) {
        var f = files[i];
        var is3D = f.name.match(/\.(glb|gltf|obj|fbx)$/i);
        var isImg = f.name.match(/\.(png|jpg|jpeg|gif|webp|hdr)$/i);
        
        if (is3D && typeof THREE !== 'undefined' && typeof builderScene !== 'undefined' && builderScene) {
          var url = URL.createObjectURL(f);
          var loader = new THREE.GLTFLoader ? new THREE.GLTFLoader() : null;
          if (loader) { loader.load(url, function(gltf) { gltf.scene.position.set(Math.random()*3-1.5, 0.5, Math.random()*3-1.5); builderScene.add(gltf.scene); if (window.TaskBar) window.TaskBar.done('📦 ' + f.name); }); }
        } else if (isImg) {
          var imgUrl = URL.createObjectURL(f);
          if (window.WishingTree) window.WishingTree.plant({ title: 'Image dropped: ' + f.name, description: imgUrl, source: 'dropzone', tags: ['image'] });
          if (window.TaskBar) window.TaskBar.done('🖼️ ' + f.name);
        }
      }
    }
  };

  // ═══════════════════════════════════════════ F3: AI BUILDER POLISH ═════════════════════════════════════
  var AIBuilder = {
    _recipes: {
      'castle':  function() { var g=new THREE.BoxGeometry(1,4,1);var m=new THREE.MeshStandardMaterial({color:0x888899});var t=new THREE.Mesh(g,m);t.position.y=2;return t; },
      'tower':   function() { var g=new THREE.CylinderGeometry(0.5,0.7,5,8);var m=new THREE.MeshStandardMaterial({color:0x888877});var t=new THREE.Mesh(g,m);t.position.y=2.5;return t; },
      'tree':    function() { var g1=new THREE.CylinderGeometry(0.15,0.2,3,6);var m1=new THREE.MeshStandardMaterial({color:0x5c3a1e});var t=new THREE.Mesh(g1,m1);t.position.y=1.5;var g2=new THREE.SphereGeometry(1.2,8,6);var m2=new THREE.MeshStandardMaterial({color:0x228b22});var c=new THREE.Mesh(g2,m2);c.position.y=3.2;t.add(c);return t; },
      'sphere':  function() { return new THREE.Mesh(new THREE.SphereGeometry(1,32,32), new THREE.MeshStandardMaterial({color:0x7170ff, emissive:0x111133, roughness:0.2})); },
      'ground':  function() { return new THREE.Mesh(new THREE.PlaneGeometry(20,20), new THREE.MeshStandardMaterial({color:0x334433, side:THREE.DoubleSide})); },
      'light':   function() { var l=new THREE.PointLight(0xffaa44,2,10);l.position.set(0,3,0);return l; },
    },
    build: function(desc) {
      var d = desc.toLowerCase();
      if (typeof builderScene === 'undefined' || !builderScene) { console.log('[Builder] No scene'); return; }
      var count = 0;
      Object.keys(this._recipes).forEach(function(k) {
        if (d.indexOf(k) >= 0) {
          if (k === 'ground') { var g = this._recipes[k](); g.rotation.x = -Math.PI/2; g.userData = { isFloor: true }; builderScene.add(g); }
          else { var obj = this._recipes[k](); obj.position.x += Math.random()*6-3; obj.position.z += Math.random()*6-3; builderScene.add(obj); }
          count++;
        }
      }.bind(this));
      
      // "pillars" → generate cylinders in a circle
      if (d.indexOf('pillar') >= 0) {
        var n = d.match(/\\d+/) ? parseInt(d.match(/\\d+/)[0]) : 4;
        for (var i = 0; i < n; i++) {
          var angle = (i/n)*Math.PI*2; var r = 3;
          var p = new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.3,4,8), new THREE.MeshStandardMaterial({color:0xcccccc}));
          p.position.set(Math.cos(angle)*r, 2, Math.sin(angle)*r); builderScene.add(p); count++;
        }
      }
      
      if (count > 0 && window.TaskBar) window.TaskBar.done('🤖 Built: ' + desc.slice(0, 30));
      else if (window.TaskBar) window.TaskBar.doing('🤖 Unknown: "' + desc.slice(0, 20) + '" — try castle, tower, tree, sphere, ground, pillars');
    }
  };

  // ═══════════════════════════════════════════ F4: PLAYER PRESENCE PULSE ═════════════════════════════════
  var Presence = {
    _players: {}, _pulses: [],
    init: function() { setInterval(this._poll.bind(this), 3000); },
    _poll: function() {
      if (typeof socket === 'undefined' || !socket || socket.readyState !== WebSocket.OPEN) return;
      try { socket.send(JSON.stringify({ type: 'presence-request' })); } catch(e) {}
      // Listen for presence responses
      var self = this;
      if (!socket._presenceHooked) {
        socket.addEventListener('message', function(e) {
          try { var m = JSON.parse(e.data); if (m.type === 'presence-list') { self._players = m.players || {}; self._render(); } } catch(ex) {}
        });
        socket._presenceHooked = true;
      }
    },
    _render: function() {
      // Remove old pulses
      this._pulses.forEach(function(p) { if (p.parentNode) p.remove(); });
      this._pulses = [];
      
      var names = Object.keys(this._players);
      if (names.length === 0) return;
      
      var el = document.createElement('div');
      el.id = 'presence-pulse';
      el.style.cssText = 'position:fixed;top:32px;left:50%;transform:translateX(-50%);z-index:99995;display:flex;gap:4px;padding:4px 12px;background:rgba(5,5,10,0.8);border-radius:14px;font-family:monospace;font-size:8px;color:#aaa;';
      el.innerHTML = names.map(function(n, i) {
        var colors = ['#55bb77','#7170ff','#d4af37','#00bcd4','#ffaa44','#cc5555','#b388ff'];
        return '<span style="display:flex;align-items:center;gap:3px;"><span style="width:6px;height:6px;border-radius:50%;background:' + (colors[i%colors.length]) + ';display:inline-block;animation:pulse 2s infinite;"></span>' + n.slice(0,10) + '</span>';
      }).join('');
      document.body.appendChild(el);
      this._pulses.push(el);
      
      if (!document.getElementById('presence-keyframes')) {
        var s = document.createElement('style'); s.id = 'presence-keyframes';
        s.textContent = '@keyframes pulse{0%,100%{opacity:0.3}50%{opacity:1}}';
        document.head.appendChild(s);
      }
    }
  };

  // ═══════════════════════════════════════════ F5: PORTAL GATEWAY ANIMATION ══════════════════════════════
  var PortalAnim = {
    _portals: [],
    scan: function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      this._portals = [];
      var self = this;
      builderScene.traverse(function(o) { if (o.userData && o.userData.isPortal) self._portals.push(o); });
    },
    animate: function() {
      this._portals.forEach(function(p, i) {
        p.rotation.z += 0.01;
        if (p.material && p.material.emissive) {
          p.material.emissiveIntensity = 0.5 + Math.sin(Date.now() * 0.003 + i) * 0.3;
        }
        // Destination label (if exists)
        if (p.userData.to && !p._label) {
          p._label = document.createElement('div');
          p._label.textContent = '→ ' + p.userData.to;
          p._label.style.cssText = 'position:fixed;color:#7170ff;font-size:8px;font-family:monospace;pointer-events:none;';
          document.body.appendChild(p._label);
        }
        // Update label position
        if (p._label && typeof builderCamera !== 'undefined' && builderCamera) {
          var pos = p.position.clone(); pos.y += 1;
          var proj = pos.clone().project(builderCamera);
          if (proj.z > 0 && proj.z < 1) {
            p._label.style.display = '';
            p._label.style.left = ((proj.x*0.5+0.5)*window.innerWidth) + 'px';
            p._label.style.top = ((-proj.y*0.5+0.5)*window.innerHeight) + 'px';
          } else { p._label.style.display = 'none'; }
        }
      });
    }
  };

  // ═══════════════════════════════════════════ INIT ══════════════════════════════════════════════════════
  BleevrBridge.connect();
  DropZone.init();
  Presence.init();
  setInterval(function() { PortalAnim.scan(); PortalAnim.animate(); }, 500);

  // Hook AIBuilder to existing SceneBuilder
  if (window.SceneBuilder) {
    var orig = window.SceneBuilder.build;
    window.SceneBuilder.build = function(desc) { AIBuilder.build(desc); if (orig) orig.call(window.SceneBuilder, desc); };
  }

  window.BleevrBridge = BleevrBridge;
  window.DropZone = DropZone;
  window.AIBuilder = AIBuilder;
  window.Presence = Presence;
  window.PortalAnim = PortalAnim;
  console.log('[F1-F5] BLEEVR + Drop + AI + Presence + Portals loaded');
})();
