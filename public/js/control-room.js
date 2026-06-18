// ═══ WORLD-TREE CONTROL ROOM — meta-scape for all tools & systems ═══
// 3D node graph of every module, tool, and system in the World-Tree OS.
// Dreamball-connected. MyScape accessible. Properties on hover.

(function() {
  'use strict';

  if (typeof THREE === 'undefined') { console.log('[CtrlRoom] THREE required'); return; }

  // ═══════════════════════════════════════════
  //  TOOL CLASSIFICATION SYSTEM
  // ═══════════════════════════════════════════
  var CATEGORIES = {
    DREAMFIELD: { color: '#b388ff', label: 'Dreamfield', icon: '🌌' },
    SCAPE_CORE: { color: '#00bcd4', label: 'Scape Core', icon: '🏗️' },
    BOTS_AI: { color: '#55bb77', label: 'Bots & AI', icon: '🤖' },
    UI_SYSTEMS: { color: '#ffaa44', label: 'UI Systems', icon: '🎨' },
    TOOLS: { color: '#7170ff', label: 'Tools', icon: '🔧' },
    EXPORT: { color: '#d4af37', label: 'Export', icon: '📤' },
    CAMERA: { color: '#ff5577', label: 'Camera', icon: '📷' },
    DATA: { color: '#44ddff', label: 'Data & Sync', icon: '💾' },
  };

  var TOOLS = [
    // DREAMFIELD
    { id:'morton', name:'Morton Index', cat:'DREAMFIELD', desc:'O(1) spatial queries', fn:function(){if(window.MortonIndex)window.MortonIndex.show();} },
    { id:'tau', name:'Tau Timeline', cat:'DREAMFIELD', desc:'Continuous time scrub [0,1)', fn:function(){if(window.TauTimeline)window.TauTimeline.show();} },
    { id:'gaussian', name:'Gaussian Renderer', cat:'DREAMFIELD', desc:'WebGPU splat overlay', fn:function(){if(window.GaussianRenderer)window.GaussianRenderer.toggle();} },
    { id:'splat', name:'Splat Importer', cat:'DREAMFIELD', desc:'.ply/.splat loader', fn:function(){if(window.SplatLoader)console.log('SplatLoader ready');} },
    { id:'portal', name:'Portal System', cat:'DREAMFIELD', desc:'Cross-scape Morton links', fn:function(){if(window.PortalSystem)window.PortalSystem.show();} },

    // SCAPE CORE
    { id:'mode', name:'Mode System', cat:'SCAPE_CORE', desc:'User/Lucid/Edit modes', fn:function(){if(window.ModeController)window.ModeController.toggleMode();} },
    { id:'floor', name:'Floor System', cat:'SCAPE_CORE', desc:'Unified ground plane', fn:function(){if(window.FloorSystem)window.FloorSystem.toggle();} },
    { id:'grid', name:'Grid Overlay', cat:'SCAPE_CORE', desc:'Toggle grid', fn:function(){if(window.FloorSystem)window.FloorSystem.toggleGrid();} },
    { id:'timeline', name:'Timeline', cat:'SCAPE_CORE', desc:'Undo/redo history', fn:function(){if(window.Timeline)window.Timeline.show();} },
    { id:'inspector', name:'Scene Inspector', cat:'SCAPE_CORE', desc:'Object tree + slop', fn:function(){if(window._showInspector)window._showInspector();} },
    { id:'wireframe', name:'Wireframe Select', cat:'SCAPE_CORE', desc:'Click→highlight', fn:function(){if(window.WireframeSelect)window.WireframeSelect.toggle();} },

    // BOTS & AI
    { id:'percy', name:'Percy', cat:'BOTS_AI', desc:'QA bot 🐝', fn:function(){if(window._showBotProps)window._showBotProps('percy');} },
    { id:'drxr', name:'Dr XR', cat:'BOTS_AI', desc:'Diagnostic bot ⚙️', fn:function(){if(window._showBotProps)window._showBotProps('drxr');} },
    { id:'alethia', name:'Alethia', cat:'BOTS_AI', desc:'Wisdom bot 🔥', fn:function(){if(window._showBotProps)window._showBotProps('alethia');} },
    { id:'merlin', name:'MERLIN', cat:'BOTS_AI', desc:'Sovereign AI 👑', fn:function(){if(window._showChat)window._showChat();} },
    { id:'wishingtree', name:'Wishing Tree', cat:'BOTS_AI', desc:'Features as seeds', fn:function(){if(window.WishingTree)window.WishingTree.show();} },
    { id:'deepai', name:'Deep AI', cat:'BOTS_AI', desc:'LLM + RAG + agents', fn:function(){if(window.DeepAI)window.DeepAI.toggle();} },

    // UI SYSTEMS
    { id:'panel', name:'Panel Factory', cat:'UI_SYSTEMS', desc:'Unified panel system', fn:function(){if(window.Panel)window.Panel.show();} },
    { id:'menu', name:'Menu Bar', cat:'UI_SYSTEMS', desc:'File·Edit·View...', fn:function(){if(window.MenuBar)window.MenuBar.show();} },
    { id:'focus', name:'Focus Mode', cat:'UI_SYSTEMS', desc:'Dim everything else', fn:function(){if(window.FocusMode)window.FocusMode.toggle();} },
    { id:'spring', name:'Spring Engine', cat:'UI_SYSTEMS', desc:'Physics animations', fn:function(){if(window.SpringEngine)window.SpringEngine.jiggle();} },
    { id:'organizer', name:'Field Organizer', cat:'UI_SYSTEMS', desc:'Anti-overlap', fn:function(){if(window.UIField)window.UIField.organize();} },

    // TOOLS
    { id:'terminal', name:'Agent Terminal', cat:'TOOLS', desc:'Bash in scape', fn:function(){if(window.Terminal)window.Terminal.toggle();} },
    { id:'builder', name:'AI Builder', cat:'TOOLS', desc:'Natural language→3D', fn:function(){if(window.AIBuilder)window.AIBuilder.show();} },
    { id:'templates', name:'Scene Templates', cat:'TOOLS', desc:'Forest/City/Void...', fn:function(){if(window.SceneTemplates)window.SceneTemplates.show();} },
    { id:'radial', name:'Radial Menu', cat:'TOOLS', desc:'Hold right-click', fn:function(){if(window.RadialMenu)window.RadialMenu.show();} },
    { id:'command', name:'Command Bar', cat:'TOOLS', desc:'Press / for commands', fn:function(){if(window.CommandBar)window.CommandBar.focus();} },

    // EXPORT
    { id:'scapeexport', name:'.scape Export', cat:'EXPORT', desc:'ZIP scene manifest', fn:function(){if(window.ExportScape)window.ExportScape();} },
    { id:'dreamball', name:'Dreamball', cat:'EXPORT', desc:'Orbit sphere view', fn:function(){if(window.DreamballView)window.DreamballView.activate();} },
    { id:'share', name:'Share Link', cat:'EXPORT', desc:'One-click share', fn:function(){if(window.Share)window.Share.copy();} },
    { id:'docs', name:'Auto Docs', cat:'EXPORT', desc:'.md generation', fn:function(){if(window.AutoDocs)window.AutoDocs.generate();} },

    // CAMERA
    { id:'visual', name:'Visual Settings', cat:'CAMERA', desc:'FOV + effects', fn:function(){if(window._showCameraPanel)window._showCameraPanel();} },
    { id:'bookmark', name:'Camera Bookmarks', cat:'CAMERA', desc:'Save views', fn:function(){if(window._showBookmarks)window._showBookmarks();} },

    // DATA
    { id:'crdt', name:'CRDT Sync', cat:'DATA', desc:'Conflict-free sync', fn:function(){if(window.CRDT)window.CRDT.show();} },
    { id:'backup', name:'Auto Backup', cat:'DATA', desc:'Periodic save', fn:function(){if(window.Backup)window.Backup.save();} },
    { id:'heven', name:'HEVEN Monitor', cat:'DATA', desc:'Auto-optimizer', fn:function(){if(window.HEVEN)window.HEVEN.show();} },
    { id:'memory', name:'Bot Memory', cat:'DATA', desc:'Conversation history', fn:function(){if(window.BotMemory)window.BotMemory.show();} },
    { id:'notes', name:'Player Notes', cat:'DATA', desc:'Personal notepad', fn:function(){if(window._showNotes)window._showNotes();} },
  ];

  // ═══════════════════════════════════════════
  //  3D NODE GRAPH
  // ═══════════════════════════════════════════
  var _scene = null, _nodes = [], _container = null, _renderer = null, _camera = null;

  function createScene() {
    if (_scene) return _scene;

    // Find mount point
    _container = document.getElementById('worldtree-hub');
    if (!_container) {
      _container = document.createElement('div');
      _container.id = 'worldtree-hub';
      _container.style.cssText = 'position:fixed;inset:0;z-index:1;display:none;';
      document.body.appendChild(_container);
    }

    _scene = new THREE.Scene();
    _scene.background = new THREE.Color(0x050510);

    _camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 200);
    _camera.position.set(0, 8, 20);
    _camera.lookAt(0, 0, 0);

    _renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    _renderer.setSize(window.innerWidth, window.innerHeight);
    _renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    _container.appendChild(_renderer.domElement);

    // Grid floor
    var grid = new THREE.GridHelper(30, 30, 0x222244, 0x111122);
    _scene.add(grid);

    // Ambient + directional light
    _scene.add(new THREE.AmbientLight(0x222244, 0.6));
    var dir = new THREE.DirectionalLight(0xffffff, 0.8);
    dir.position.set(10, 20, 10);
    _scene.add(dir);

    // Orbit controls
    var controlsScript = document.createElement('script');
    controlsScript.src = 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/controls/OrbitControls.js';
    controlsScript.onload = function() {
      var controls = new THREE.OrbitControls(_camera, _renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.target.set(0, 1, 0);
    };
    document.head.appendChild(controlsScript);

    // Create tool nodes
    createToolNodes();

    // Render loop
    function render() {
      requestAnimationFrame(render);
      if (window.OrbitControls && window.OrbitControls.prototype) {
        // Controls updated by OrbitControls internally
      }
      _renderer.render(_scene, _camera);
    }
    render();

    // Resize
    window.addEventListener('resize', function() {
      if (!_renderer) return;
      _renderer.setSize(window.innerWidth, window.innerHeight);
      _camera.aspect = window.innerWidth / window.innerHeight;
      _camera.updateProjectionMatrix();
    });

    return _scene;
  }

  function createToolNodes() {
    // Layout: radial by category
    var catKeys = Object.keys(CATEGORIES);
    var catRadius = 8;
    var nodeRadius = 0.3;

    catKeys.forEach(function(catKey, catIdx) {
      var cat = CATEGORIES[catKey];
      var angle = (catIdx / catKeys.length) * Math.PI * 2;
      var cx = Math.cos(angle) * catRadius;
      var cz = Math.sin(angle) * catRadius;

      // Category sphere
      var catGeo = new THREE.SphereGeometry(0.5, 16, 16);
      var catMat = new THREE.MeshStandardMaterial({ color: cat.color, emissive: cat.color, emissiveIntensity: 0.4, roughness: 0.3 });
      var catMesh = new THREE.Mesh(catGeo, catMat);
      catMesh.position.set(cx, 0.5, cz);
      catMesh.userData = { type: 'category', catKey: catKey, label: cat.label };
      _scene.add(catMesh);

      // Category label (sprite)
      var labelCanvas = document.createElement('canvas');
      labelCanvas.width = 256; labelCanvas.height = 64;
      var ctx = labelCanvas.getContext('2d');
      ctx.fillStyle = cat.color; ctx.font = 'bold 24px monospace';
      ctx.fillText(cat.icon + ' ' + cat.label, 10, 38);
      var labelTex = new THREE.CanvasTexture(labelCanvas);
      var labelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: labelTex, transparent: true }));
      labelSprite.position.set(cx, 1.3, cz);
      labelSprite.scale.set(4, 1, 1);
      _scene.add(labelSprite);

      // Tool nodes in orbit around category
      var tools = TOOLS.filter(function(t) { return t.cat === catKey; });
      tools.forEach(function(tool, toolIdx) {
        var tAngle = (toolIdx / tools.length) * Math.PI * 2;
        var tRadius = 1.5 + Math.random() * 0.5;
        var tx = cx + Math.cos(tAngle) * tRadius;
        var tz = cz + Math.sin(tAngle) * tRadius;

        var nodeGeo = new THREE.BoxGeometry(0.25, 0.25, 0.25);
        var nodeMat = new THREE.MeshStandardMaterial({ color: cat.color, emissive: cat.color, emissiveIntensity: 0.2, roughness: 0.4 });
        var node = new THREE.Mesh(nodeGeo, nodeMat);
        node.position.set(tx, 0.3, tz);
        node.userData = { type: 'tool', tool: tool, catKey: catKey };

        // Hover glow
        node.onHover = function(hover) {
          node.material.emissiveIntensity = hover ? 1.0 : 0.2;
          node.scale.setScalar(hover ? 1.5 : 1.0);
        };

        _scene.add(node);
        _nodes.push(node);

        // Tool label
        var tLabelCanvas = document.createElement('canvas');
        tLabelCanvas.width = 128; tLabelCanvas.height = 32;
        var tCtx = tLabelCanvas.getContext('2d');
        tCtx.fillStyle = '#ffffff'; tCtx.font = '10px monospace';
        tCtx.fillText(tool.name, 4, 18);
        var tLabelTex = new THREE.CanvasTexture(tLabelCanvas);
        var tLabelSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tLabelTex, transparent: true }));
        tLabelSprite.position.set(tx, 0.6, tz);
        tLabelSprite.scale.set(1.5, 0.375, 1);
        _scene.add(tLabelSprite);

        // Connecting line to category
        var lineGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(cx, 0.3, cz),
          new THREE.Vector3(tx, 0.3, tz)
        ]);
        var lineMat = new THREE.LineBasicMaterial({ color: cat.color, transparent: true, opacity: 0.3 });
        _scene.add(new THREE.Line(lineGeo, lineMat));
      });
    });

    // Center: Dreamball
    var centerGeo = new THREE.SphereGeometry(0.8, 32, 32);
    var centerMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, emissive: 0xd4af37, emissiveIntensity: 0.6, roughness: 0.1, metalness: 0.5 });
    var center = new THREE.Mesh(centerGeo, centerMat);
    center.position.set(0, 1, 0);
    center.userData = { type: 'dreamball', label: 'DREAMBALL' };
    _scene.add(center);

    // Center ring
    var ringGeo = new THREE.TorusGeometry(1.2, 0.03, 16, 64);
    var ringMat = new THREE.MeshBasicMaterial({ color: 0xd4af37, transparent: true, opacity: 0.5 });
    var ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(0, 1, 0);
    ring.rotation.x = Math.PI / 2;
    _scene.add(ring);

    // Raycaster for click detection
    var raycaster = new THREE.Raycaster();
    var mouse = new THREE.Vector2();

    _renderer.domElement.addEventListener('click', function(e) {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(mouse, _camera);

      var intersects = raycaster.intersectObjects(_nodes.concat([center]));
      if (intersects.length > 0) {
        var obj = intersects[0].object;
        if (obj.userData.type === 'tool' && obj.userData.tool && obj.userData.tool.fn) {
          obj.userData.tool.fn();
          console.log('[CtrlRoom] Activated:', obj.userData.tool.name);
        } else if (obj.userData.type === 'dreamball') {
          if (window._showCameraPanel) window._showCameraPanel();
        }
      }
    });

    // Hover effect
    _renderer.domElement.addEventListener('mousemove', function(e) {
      mouse.x = (e.clientX / window.innerWidth) * 2 - 1;
      mouse.y = -(e.clientY / window.innerHeight) * 2 + 1;
      raycaster.setFromCamera(mouse, _camera);

      var intersects = raycaster.intersectObjects(_nodes);
      _nodes.forEach(function(n) { if (n.onHover) n.onHover(false); });
      if (intersects.length > 0) {
        var n = intersects[0].object;
        if (n.onHover) n.onHover(true);
        _renderer.domElement.style.cursor = n.userData.type === 'tool' ? 'pointer' : 'default';
      } else {
        _renderer.domElement.style.cursor = 'grab';
      }
    });
  }

  // ═══════════════════════════════════════════
  //  TOGGLE + INIT
  // ═══════════════════════════════════════════
  function toggle() {
    if (!_scene) createScene();
    if (_container) {
      var visible = _container.style.display !== 'block';
      _container.style.display = visible ? 'block' : 'none';
      if (visible) {
        _camera.aspect = window.innerWidth / window.innerHeight;
        _camera.updateProjectionMatrix();
        _renderer.setSize(window.innerWidth, window.innerHeight);
      }
      return visible;
    }
    return false;
  }

  window._toggleControlRoom = toggle;
  window._showControlRoom = function() { toggle(); };

  // Auto-hook: add Control Room button to menu or topbar
  setTimeout(function() {
    var btn = document.createElement('button');
    btn.textContent = '🌐';
    btn.title = 'Control Room — World-Tree Hub';
    btn.style.cssText = 'position:fixed;bottom:12px;left:12px;z-index:99995;width:32px;height:32px;border-radius:50%;border:1px solid rgba(212,175,55,0.3);background:rgba(5,5,10,0.9);color:#d4af37;font-size:14px;cursor:pointer;';
    btn.onclick = toggle;
    btn.id = 'ctrl-room-btn';
    document.body.appendChild(btn);
  }, 5000);

  console.log('[CtrlRoom] World-Tree Hub ready — 🌐 button bottom-left to toggle');
  console.log('  ' + TOOLS.length + ' tools in ' + Object.keys(CATEGORIES).length + ' categories');
})();
