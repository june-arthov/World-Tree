// ═══ MYSCAPE — Personal 3D Space per user ═══
// MS1: Profile page · MS2: MyScape scene · MS3: Asset library
// Each user gets a private 3D workspace with tools and BLEEVR bridge

(function() {
  'use strict';

  var MyScape = {
    _username: null, _scene: null, _camera: null, _renderer: null,
    _assets: [], _projects: [], _wishes: [], _init: false,

    // ═══════════════════════════════════════════ MS1: PROFILE ═══════════════════════
    setUser: function(username) {
      this._username = username || (typeof window.currentUser !== 'undefined' ? window.currentUser.name : 'guest');
      console.log('[MyScape] User:', this._username);
    },

    loadProfile: function() {
      var user = this._username;
      this._loadAssets();
      this._loadProjects();
      this._loadWishes();
      console.log('[MyScape] Profile loaded:', user, this._assets.length + ' assets, ' + this._projects.length + ' projects');
    },

    _loadAssets: function() {
      try { this._assets = JSON.parse(localStorage.getItem('myscape-' + this._username + '-assets') || '[]'); } catch(e) { this._assets = []; }
    },
    _loadProjects: function() {
      try { this._projects = JSON.parse(localStorage.getItem('myscape-' + this._username + '-projects') || '[]'); } catch(e) { this._projects = []; }
    },
    _loadWishes: function() {
      try { this._wishes = JSON.parse(localStorage.getItem('myscape-' + this._username + '-wishes') || '[]'); } catch(e) { this._wishes = []; }
    },

    _saveAssets: function() { try { localStorage.setItem('myscape-' + this._username + '-assets', JSON.stringify(this._assets)); } catch(e) {} },
    _saveProjects: function() { try { localStorage.setItem('myscape-' + this._username + '-projects', JSON.stringify(this._projects)); } catch(e) {} },
    _saveWishes: function() { try { localStorage.setItem('myscape-' + this._username + '-wishes', JSON.stringify(this._wishes)); } catch(e) {} },

    // ═══════════════════════════════════════════ MS2: MYSCAPE SCENE ═════════════════
    enter: function() {
      if (this._init) { this._showScene(); return; }
      if (typeof THREE === 'undefined') { console.log('[MyScape] THREE required'); return; }

      var container = document.getElementById('myscape-container');
      if (!container) {
        container = document.createElement('div');
        container.id = 'myscape-container';
        container.style.cssText = 'position:fixed;inset:0;z-index:5;display:none;background:#050510;';
        document.body.appendChild(container);
      }

      this._scene = new THREE.Scene();
      this._scene.background = new THREE.Color('#0a0a1e');

      this._camera = new THREE.PerspectiveCamera(60, window.innerWidth/window.innerHeight, 0.1, 200);
      this._camera.position.set(0, 3, 8);
      this._camera.lookAt(0, 1, 0);

      this._renderer = new THREE.WebGLRenderer({ antialias: true });
      this._renderer.setSize(window.innerWidth, window.innerHeight);
      this._renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this._renderer.shadowMap.enabled = true;
      container.appendChild(this._renderer.domElement);

      // Lighting
      this._scene.add(new THREE.AmbientLight('#ffffff', 0.5));
      var dl = new THREE.DirectionalLight('#ffffff', 0.8); dl.position.set(5, 10, 5); dl.castShadow = true; this._scene.add(dl);

      // Ground platform
      var platform = new THREE.Mesh(
        new THREE.CylinderGeometry(3, 3, 0.2, 32),
        new THREE.MeshStandardMaterial({ color: '#1a1a2e', roughness: 0.3, metalness: 0.7 })
      );
      platform.position.y = -0.1; platform.receiveShadow = true; this._scene.add(platform);

      // Ring border
      var ring = new THREE.Mesh(
        new THREE.TorusGeometry(3.2, 0.05, 16, 64),
        new THREE.MeshBasicMaterial({ color: '#d4af37', transparent: true, opacity: 0.5 })
      );
      ring.rotation.x = -Math.PI/2; ring.position.y = 0.05; this._scene.add(ring);

      // Welcome billboard
      var canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
      var ctx = canvas.getContext('2d');
      ctx.fillStyle = '#d4af37'; ctx.font = 'bold 32px monospace'; ctx.fillText('🌌 MY SCAPE', 60, 50);
      ctx.fillStyle = '#888'; ctx.font = '16px monospace'; ctx.fillText(this._username || 'guest', 80, 80);
      ctx.fillStyle = '#555'; ctx.font = '12px monospace'; ctx.fillText('Personal 3D Workspace', 70, 100);
      var tex = new THREE.CanvasTexture(canvas);
      var billboard = new THREE.Mesh(new THREE.PlaneGeometry(4, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      billboard.position.set(0, 2.5, -2); billboard.name = 'welcome-billboard'; this._scene.add(billboard);

      // Asset pedestals (spawn saved assets as mini models)
      this._assets.forEach(function(a, i) {
        var angle = (i / Math.max(this._assets.length, 1)) * Math.PI * 2;
        var geo = new THREE.BoxGeometry(0.3, 0.3, 0.3);
        var mat = new THREE.MeshStandardMaterial({ color: a.color || '#7170ff', roughness: 0.3 });
        var m = new THREE.Mesh(geo, mat);
        m.position.set(Math.cos(angle) * 2.5, 0.3, Math.sin(angle) * 2.5);
        m.name = 'asset-' + a.name; m.userData = a; this._scene.add(m);
      }.bind(this));

      // OrbitControls
      var self = this;
      var controlsScript = document.createElement('script');
      controlsScript.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js';
      controlsScript.onload = function() {
        var controls = new THREE.OrbitControls(self._camera, self._renderer.domElement);
        controls.enableDamping = true; controls.target.set(0, 1, 0); controls.update();
      };
      document.head.appendChild(controlsScript);

      // Animation loop
      function animate() {
        requestAnimationFrame(animate);
        if (self._renderer && self._scene && self._camera) {
          self._renderer.render(self._scene, self._camera);
          // Rotate ring
          ring.rotation.z += 0.003;
        }
      }
      animate();

      // Resize
      window.addEventListener('resize', function() {
        if (!self._renderer) return;
        self._renderer.setSize(window.innerWidth, window.innerHeight);
        self._camera.aspect = window.innerWidth / window.innerHeight;
        self._camera.updateProjectionMatrix();
      });

      this._init = true;
      this._showScene();
      console.log('[MyScape] Personal space entered');
    },

    _showScene: function() {
      var container = document.getElementById('myscape-container');
      if (container) container.style.display = 'block';
    },

    leave: function() {
      var container = document.getElementById('myscape-container');
      if (container) container.style.display = 'none';
    },

    // ═══════════════════════════════════════════ MS3: ASSET LIBRARY ═════════════════
    addAsset: function(name, url, type, color) {
      this._assets.push({ name: name, url: url, type: type || 'model', color: color || '#7170ff', added: Date.now() });
      this._saveAssets();
      if (window.TaskBar) window.TaskBar.done('Asset added: ' + name);
    },

    removeAsset: function(idx) {
      if (idx >= 0 && idx < this._assets.length) { this._assets.splice(idx, 1); this._saveAssets(); }
    },

    addProject: function(name, desc) {
      this._projects.push({ name: name, desc: desc || '', created: Date.now(), snapshots: [] });
      this._saveProjects();
    },

    addWish: function(text, priority) {
      this._wishes.push({ text: text, priority: priority || 3, created: Date.now(), status: 'seed' });
      this._saveWishes();
    },

    // ═══════════════════════════════════════════ BLEEVR BRIDGE ══════════════════════
    importFromBLEEVR: function(url) {
      if (!url) { console.log('[MyScape] No BLEEVR URL'); return; }
      if (typeof THREE === 'undefined' || !this._scene) return;

      if (THREE.GLTFLoader) {
        new THREE.GLTFLoader().load(url, function(gltf) {
          var obj = gltf.scene || gltf.scenes[0];
          obj.position.set(0, 1, 0);
          obj.scale.setScalar(1);
          MyScape._scene.add(obj);
          MyScape.addAsset(obj.name || 'BLEEVR_' + Date.now(), url, 'model');
          if (window.TaskBar) window.TaskBar.done('BLEEVR import: ' + (obj.name || 'model'));
        });
      } else {
        console.log('[MyScape] GLTFLoader not available');
      }
    },

    // ═══════════════════════════════════════════ PANEL ═════════════════════════════
    showPanel: function() {
      var username = this._username || 'guest';
      if (!window.Panel || !window.Panel.create) return;
      window.Panel.create('myscape', { icon:'🌌', title:'MY SCAPE', accent:'#d4af37', width:380, height:440 });

      var h = '<div style=color:#d4af37;font-size:12px;font-weight:600;margin-bottom:4px;>🌌 MY SCAPE</div>';
      h += '<div style=color:#888;font-size:8px;margin-bottom:8px;>Personal space: ' + username + '</div>';

      // Actions
      h += '<div style=display:flex;gap:4px;margin-bottom:6px;>';
      h += '<button class=scape-btn green style=font-size:8px;flex:1; onclick="MyScape.enter()">🏠 Enter</button>';
      h += '<button class=scape-btn style=font-size:8px;flex:1; onclick="MyScape.leave()">🚪 Leave</button>';
      h += '<button class=scape-btn style=font-size:8px;flex:1; onclick="MyScape.saveSnapshot()">💾 Save</button>';
      h += '</div>';

      // Assets
      h += '<div style=color:#888;font-size:9px;margin:8px 0 4px;>📦 Assets (' + this._assets.length + ')</div>';
      this._assets.slice(-5).forEach(function(a, i) {
        h += '<div style=display:flex;justify-content:space-between;padding:2px 0;font-size:8px;border-bottom:1px solid rgba(255,255,255,0.01);><span style=color:#ccc;>' + a.name + '</span><span style=color:#555;>' + a.type + '</span></div>';
      });
      h += '<button class=scape-btn style=font-size:8px;margin-top:4px; onclick="MyScape.addAsset(prompt(\"Name:\"),prompt(\"URL:\"),prompt(\"Type:\"));MyScape.showPanel();">➕ Add Asset</button>';

      // Projects
      h += '<div style=color:#888;font-size:9px;margin:8px 0 4px;>📁 Projects (' + this._projects.length + ')</div>';
      this._projects.slice(-3).forEach(function(p) {
        h += '<div style=padding:2px 0;font-size:8px;><span style=color:#ccc;>' + p.name + '</span> <span style=color:#555;>' + new Date(p.created).toLocaleDateString() + '</span></div>';
      });

      // Wishes
      h += '<div style=color:#888;font-size:9px;margin:8px 0 4px;>🌳 Wishes (' + this._wishes.length + ')</div>';
      this._wishes.slice(-3).forEach(function(w) {
        h += '<div style=padding:1px 0;font-size:8px;><span style=color:#d4af37;>' + '⭐'.repeat(w.priority) + '</span> <span style=color:#888;>' + w.text.slice(0,40) + '</span></div>';
      });
      h += '<button class=scape-btn style=font-size:8px;margin-top:4px; onclick="MyScape.addWish(prompt(\"Wish:\"),parseInt(prompt(\"Priority 1-5:\",\"3\")));MyScape.showPanel();">🌱 Plant Wish</button>';

      window.Panel.setContent('myscape', h);
      window.Panel.toggle('myscape');
    },

    saveSnapshot: function() {
      if (!this._scene) return;
      var data = { time: Date.now(), objects: [] };
      this._scene.traverse(function(o) { if (o.isMesh && o.name && !o.name.startsWith('_')) data.objects.push({ n: o.name, p: [o.position.x, o.position.y, o.position.z], r: [o.rotation.x, o.rotation.y, o.rotation.z], s: [o.scale.x, o.scale.y, o.scale.z] }); });
      this._projects.push({ name: 'Snapshot_' + new Date().toLocaleTimeString(), desc: data.objects.length + ' objects', created: Date.now(), data: data });
      this._saveProjects();
      if (window.TaskBar) window.TaskBar.done('Snapshot saved');
    }
  };

  // ═══════════════════════════════════════════ INIT ════════════════════════════════
  MyScape.setUser();
  MyScape.loadProfile();

  // MyScape button top-right
  setTimeout(function() {
    if (document.getElementById('myscape-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'myscape-btn';
    btn.textContent = '🌌';
    btn.title = 'MyScape — Personal 3D Space';
    btn.style.cssText = 'position:fixed;top:10px;right:10px;z-index:99995;width:32px;height:32px;border-radius:50%;border:1px solid rgba(212,175,55,0.3);background:rgba(5,5,10,0.9);color:#d4af37;font-size:14px;cursor:pointer;';
    btn.onclick = function() { MyScape.showPanel(); };
    document.body.appendChild(btn);
    console.log('[MyScape] Button added — click 🌌 top-right');
  }, 4000);

  window.MyScape = MyScape;
  console.log('[MyScape] Personal 3D space system loaded');
})();
