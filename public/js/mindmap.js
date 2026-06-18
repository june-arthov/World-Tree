// ═══ SCAPE MIND MAP — Unified floating UI as connected tree ═══
// All buttons become nodes in a single layer. Mind-map organization.
// Click any node → expand its children. Lines connect related nodes.
// Replaces scattered L2+L3 with one organized visual tree.

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  MIND MAP TREE STRUCTURE
  // ═══════════════════════════════════════════
  var TREE = {
    id: 'root', label: '🌌 Scape', icon: '',
    children: [
      {
        id: 'tools', label: 'Tools', icon: '🔧', color: '#7170ff',
        children: [
          { id:'mode', label:'Mode', icon:'👤', action:function(){if(window.ModeController)window.ModeController.toggleMode();} },
          { id:'edit-toggle', label:'Edit', icon:'✏️', action:function(){document.body.classList.toggle('edit-mode');} },
          { id:'props', label:'BOT PROPS', icon:'🔧', action:function(){if(window.BotProps)window.BotProps.toggle();} },
          { id:'coms', label:'COMS', icon:'📡', action:function(){if(window.COMS)window.COMS.toggle();} },
          { id:'organize', label:'Organize', icon:'🧲', action:function(){if(window.UIField)window.UIField.organize(3);} },
          { id:'history', label:'History', icon:'📋', action:function(){if(window.SceneTimeline)window.SceneTimeline.toggle();} },
        ]
      },
      {
        id: 'panels', label: 'Panels', icon: '📊', color: '#55bb77',
        children: [
          { id:'inspector', label:'Inspector', icon:'🔍', action:function(){if(window.SceneInspector)window.SceneInspector.toggle();} },
          { id:'tree', label:'Wishing Tree', icon:'🌳', action:function(){if(window.WishingTree)window._treeToggle();} },
          { id:'deepai', label:'Deep AI', icon:'🧠', action:function(){if(window.LLMBridge)window.LLMBridge.query(prompt('Ask:'),null,function(r){alert(r);});} },
          { id:'ralph', label:'Ralph Painter', icon:'🎨', action:function(){if(window.RalphPainter)window.RalphPainter.activate();} },
          { id:'chat', label:'Chat', icon:'💬', action:function(){if(window.RoomChat)window.RoomChat.toggle();} },
          { id:'dashboard', label:'Dashboard', icon:'📊', action:function(){if(window.Analytics)alert(window.Analytics.getReport());} },
        ]
      },
      {
        id: 'world', label: 'World', icon: '🌍', color: '#d4af37',
        children: [
          { id:'floor', label:'Floor', icon:'⬜', action:function(){if(window.FloorSystem)window.FloorSystem.showPanel();} },
          { id:'sky', label:'Sky', icon:'🌤️', action:function(){if(window.SkySystem)window.SkySystem.setWeather('rain');} },
          { id:'terrain', label:'Terra', icon:'⛰️', action:function(){if(window.TerrainGen)window.TerrainGen.generate({});} },
          { id:'build', label:'AI Build', icon:'🤖', action:function(){var d=prompt('Build:');if(d&&window.SceneBuilder)window.SceneBuilder.build(d);} },
          { id:'portal', label:'Portal', icon:'🚪', action:function(){if(window.SpawnPortal&&typeof builderCamera!=='undefined')window.SpawnPortal(builderCamera.position.clone(),'new-scape',0x7170ff);} },
        ]
      },
      {
        id: 'dreamfield', label: 'Dreamfield', icon: '🌌', color: '#b388ff',
        children: [
          { id:'morton', label:'Morton', icon:'🔢', action:function(){if(window.MortonIndex){var s=window.MortonIndex.getStats();alert(s.total+' nodes');}} },
          { id:'tau', label:'Tau', icon:'🌀', action:function(){if(window.TauTimeline)window.TauTimeline.play();} },
          { id:'cloud', label:'Cloud', icon:'☁️', action:function(){if(window.CloudAwareness){var h=window.CloudAwareness.getHotMortons(1);alert(h.length+' hot Mortons');}} },
          { id:'webgpu', label:'WebGPU', icon:'⚡', action:function(){if(window.WebGPUPipeline)window.WebGPUPipeline.toggle();} },
          { id:'crdt', label:'Sync', icon:'🔄', action:function(){if(window.CRDTSync){var s=window.CRDTSync.getStats();alert(s.peers+' peers');}} },
        ]
      },
      {
        id: 'inventory', label: 'Items', icon: '📦', color: '#00bcd4',
        children: [
          { id:'achieve', label:'Achieve', icon:'🏆', action:function(){if(window.Achievements){var a=window.Achievements.getAll();alert(a.length+' achievements');}} },
          { id:'inv', label:'Inventory', icon:'📦', action:function(){if(window.Inventory){var i=window.Inventory.getItems();alert(i.length+' items');}} },
          { id:'social', label:'Social', icon:'👥', action:function(){if(window.Social){var p=window.Social.getProfile();alert(p.name+' | '+p.title);}} },
          { id:'grants', label:'Grants', icon:'📜', action:function(){if(window.GrantGenerator){var g=window.GrantGenerator.getGrants();alert(g.length+' grants');}} },
          { id:'library', label:'Library', icon:'📚', action:function(){if(window.Library){var l=window.Library.getItems();alert(l.length+' items');}} },
          { id:'market', label:'Market', icon:'🏪', action:function(){if(window.Marketplace){var m=window.Marketplace.getListings();alert(m.length+' listings');}} },
        ]
      },
      {
        id: 'export', label: 'Export', icon: '📤', color: '#ff6600',
        children: [
          { id:'export-scape', label:'.scape', icon:'📦', action:function(){if(window.ExportScape)window.ExportScape();} },
          { id:'docs', label:'Docs .md', icon:'📄', action:function(){if(window.AutoDocs)window.AutoDocs.generate();} },
          { id:'wishes-export', label:'Wishes .md', icon:'📋', action:function(){if(window.WishingTree)window.WishingTree.exportMarkdown();} },
          { id:'screenshot', label:'Screenshot', icon:'📸', action:function(){var c=document.querySelector('canvas');if(c){var a=document.createElement('a');a.href=c.toDataURL();a.download='scape.png';a.click();}} },
          { id:'dreamball', label:'Dreamball', icon:'🔮', action:function(){if(window.ContextRouter)window.ContextRouter.goToDreamball();} },
        ]
      },
    ]
  };

  // ═══════════════════════════════════════════
  //  BUILD MIND MAP UI
  // ═══════════════════════════════════════════
  var _open = false;
  var _container = null;
  var _expanded = {}; // node id → bool

  function build() {
    if (document.getElementById('mindmap-container')) return;

    var c = document.createElement('div');
    c.id = 'mindmap-container';
    c.style.cssText = 
      'position:fixed;top:40px;left:50%;transform:translateX(-50%);z-index:99994;' +
      'display:none;flex-direction:column;align-items:center;gap:4px;' +
      'font-family:monospace;pointer-events:none;';
    c.innerHTML = '<div id="mindmap-root"></div>';
    document.body.appendChild(c);
    _container = c;

    // Toggle button
    var btn = document.createElement('button');
    btn.id = 'mindmap-btn';
    btn.textContent = '🧠';
    btn.title = 'Scape Mind Map — organized command center';
    btn.style.cssText = 'position:fixed;top:4px;left:50%;transform:translateX(-50%);z-index:99999;width:32px;height:32px;border-radius:50%;padding:0;font-size:16px;background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;cursor:pointer;display:flex;align-items:center;justify-content:center;pointer-events:all;';
    btn.onclick = toggle;
    document.body.appendChild(btn);
  }

  function toggle() {
    _open = !_open;
    _container.style.display = _open ? 'flex' : 'none';
    if (_open) render();
  }

  function render() {
    var root = document.getElementById('mindmap-root');
    if (!root) return;
    root.innerHTML = '';
    
    // Auto-expand all top-level nodes
    TREE.children.forEach(function(child) { if (_expanded[child.id] === undefined) _expanded[child.id] = true; });

    // Render root node
    var rootNode = makeNode(TREE, 0); rootNode.classList.add('cyber-glow');
    root.appendChild(rootNode);
  }

  function makeNode(node, depth) {
    var div = document.createElement('div');
    div.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:2px;';
    
    // Node label
    var label = document.createElement('div');
    var isRoot = depth === 0;
    var expanded = _expanded[node.id];
    var hasChildren = node.children && node.children.length > 0;

    label.style.cssText = 
      'display:flex;align-items:center;gap:4px;padding:3px 10px;border-radius:12px;cursor:pointer;pointer-events:all;' +
      'background:'linear-gradient(135deg, '+ (node.color||'#0ff') + '15, transparent 80%);border:1px solid '+ (node.color||'#0ff') + '40;box-shadow:0 0 8px '+ (node.color||'#0ff') + '20, inset 0 1px 0 '+ (node.color||'#0ff') + '08;' +
      'border:1px solid ' + (node.color ? node.color + '30' : 'rgba(255,255,255,0.06)') + ';' +
      'color:' + (node.color || '#ccc') + ';font-size:' + (isRoot ? '13px' : depth === 1 ? '10px' : '8px') + ';' +
      'font-weight:' + (isRoot||depth===1 ? '600' : '400') + ';' +
      'transition:all 0.15s;white-space:nowrap;';

    label.innerHTML = (hasChildren && depth > 0 ? (expanded ? '▼ ' : '▶ ') : '') + node.icon + ' ' + node.label;

    label.onmouseenter = function() { label.style.background = (node.color||'#7170ff') + '25'; };
    label.onmouseleave = function() { label.style.background = (node.color||'rgba(255,255,255,0.03)') + (node.color?'15':'')||''; };

    label.onclick = function(e) {
      e.stopPropagation();
      if (hasChildren) {
        _expanded[node.id] = !_expanded[node.id];
        render();
      } else if (node.action) {
        node.action();
        if (window.UISound) window.UISound.click();
      }
    };

    // Action for leaf nodes: double border on hover
    if (!hasChildren && node.action) {
      label.onmouseenter = function() { label.style.borderColor = '#7170ff'; label.style.boxShadow = '0 0 6px rgba(113,112,255,0.2)'; };
      label.onmouseleave = function() { label.style.borderColor = (node.color||'rgba(255,255,255,0.06)') + (node.color?'30':''); label.style.boxShadow = 'none'; };
    }

    div.appendChild(label);

    // Render children if expanded
    if (hasChildren && expanded) {
      var childrenContainer = document.createElement('div');
      childrenContainer.style.cssText = 'display:flex;gap:6px;margin-top:2px;flex-wrap:wrap;justify-content:center;';

      // Vertical connector line
      if (depth === 0) {
        childrenContainer.style.flexDirection = 'row';
        childrenContainer.style.gap = '8px';
      } else {
        childrenContainer.style.flexDirection = 'column';
        childrenContainer.style.alignItems = 'center';
        childrenContainer.style.gap = '1px';
      }

      node.children.forEach(function(child) {
        var childNode = makeNode(child, depth + 1);
        childrenContainer.appendChild(childNode);
      });

      div.appendChild(childrenContainer);
    }

    return div;
  }

  // ═══════════════════════════════════════════
  //  HIDE SCATTERED UI WHEN MIND MAP OPEN
  // ═══════════════════════════════════════════
  var _origToggle = toggle;
  toggle = function() {
    _origToggle();
    var l2 = document.getElementById('layered-l2');
    var l3 = document.getElementById('layered-l3');
    var l4 = document.getElementById('layered-l4');
    if (_open) {
      if (l2) l2.style.display = 'none';
      if (l3) l3.style.display = 'none';
      if (l4) l4.style.display = 'none';
    } else {
      if (l2 && document.body.classList.contains('context-scape')) l2.style.display = 'flex';
      if (l3 && document.body.classList.contains('context-scape')) l3.style.display = 'flex';
      if (l4 && document.body.classList.contains('context-scape')) l4.style.display = 'flex';
    }
  };

  // ═══════════════════════════════════════════
  //  CSS
  // ═══════════════════════════════════════════
  if (!document.getElementById('mindmap-css')) {
    var css = document.createElement('style'); css.id = 'mindmap-css';
    css.textContent = '#mindmap-container {\n  background:radial-gradient(ellipse at top, rgba(0,255,255,0.04), transparent 70%)!important;\n}\n#mindmap-container::before {\n  content:""; position:fixed; inset:0; pointer-events:none; z-index:-1;\n  background:repeating-linear-gradient(0deg, transparent, transparent 2px, rgba(0,255,255,0.015) 2px, rgba(0,255,255,0.015) 4px);\n}\n#mindmap-container > div > div > div {\n  backdrop-filter:blur(2px)!important;\n}\n@keyframes cyberPulse {\n  0%,100%{box-shadow:0 0 8px rgba(0,255,255,0.2),0 0 2px rgba(0,255,255,0.4)}\n  50%{box-shadow:0 0 16px rgba(0,255,255,0.4),0 0 4px rgba(180,130,255,0.6)}\n}\n.cyber-glow { animation: cyberPulse 2s ease infinite; }\n@keyframes scanline {\n  0%{transform:translateY(-100%)} 100%{transform:translateY(100%)}\n}\n@media(max-width:768px){#mindmap-container{left:10px;transform:none;}#mindmap-btn{left:10px;transform:none;}}\n';
    document.head.appendChild(css);
  }
    var css = document.createElement('style'); css.id = 'mindmap-css';
    css.textContent = 
      '#mindmap-container{backdrop-filter:blur(2px);}' +
      '#mindmap-container div:hover{z-index:1;}' +
      '@media(max-width:768px){#mindmap-container{left:10px;transform:none;}#mindmap-btn{left:10px;transform:none;}}';
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(build, 3000); });
  } else { setTimeout(build, 2500); }

  // Keyboard shortcut: Ctrl+M
  document.addEventListener('keydown', function(e) {
    if (e.ctrlKey && e.key === 'm' && !e.target.closest('input,textarea')) {
      e.preventDefault(); toggle();
    }
  });

  window.MindMap = { toggle: toggle, tree: TREE };
  console.log('[MindMap] Unified command center loaded — Ctrl+M to toggle');
})();
