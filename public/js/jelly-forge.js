// === JELLY FORGE Tool Belt v1 ===
// Tool modes, properties panel, media upload, node spawning
// Attaches to window.JellyForge
(function() {
  "use strict";

  var _container = null;
  var _scene = null;
  var _currentTool = 'select';
  var _tools = {};

  var toolDefs = {
    select:    { icon: '☝', label: 'Select', color: '#d4af37' },
    move:      { icon: '↕', label: 'Move', color: '#88ccff' },
    rotate:    { icon: '↻', label: 'Rotate', color: '#88ff88' },
    scale:     { icon: '◱', label: 'Scale', color: '#ff8888' },
    spawn:     { icon: '✦', label: 'Spawn', color: '#ffcc88' },
    media:     { icon: '⬆', label: 'Media', color: '#ff88ff' },
    script:    { icon: '⚡', label: 'Script', color: '#44ddff' },
    splat:     { icon: '◈', label: 'Splat', color: '#44ffcc' }
  };

  function create() {
    if (_container) return _container;

    _container = document.createElement('div');
    _container.id = 'jelly-forge-belt';
    _container.style.cssText = [
      'position:fixed; bottom:0; left:50%; transform:translateX(-50%);',
      'height:48px; background:rgba(5,7,12,0.9); backdrop-filter:blur(16px);',
      'border:1px solid rgba(212,175,55,0.15); border-bottom:none;',
      'border-radius:8px 8px 0 0;',
      'display:flex; align-items:center; gap:2px; padding:0 16px;',
      'z-index:8010; font-family:"JetBrains Mono",monospace;',
      'pointer-events:auto;'
    ].join('');

    // Tool belt label
    var label = document.createElement('span');
    label.style.cssText = 'color:#d4af37; font-size:8px; letter-spacing:1px; margin-right:8px; opacity:0.7;';
    label.textContent = '★ TOOLS'; label.style.cursor = 'pointer'; label.onclick = function() { JellyPanel.showWishlistModal(); };
    _container.appendChild(label);

    // Tool buttons
    Object.entries(toolDefs).forEach(function(entry) {
      var id = entry[0];
      var def = entry[1];
      var btn = document.createElement('button');
      btn.id = 'tool-' + id;
      btn.title = def.label;
      btn.style.cssText = [
        'background:' + (_currentTool === id ? 'rgba(212,175,55,0.12)' : 'transparent') + ';',
        'border:1px solid ' + (_currentTool === id ? 'rgba(212,175,55,0.3)' : 'rgba(255,255,255,0.04)') + ';',
        'color:' + (_currentTool === id ? def.color : '#666') + ';',
        'border-radius:4px; width:32px; height:32px; cursor:pointer;',
        'font-size:14px; display:flex; align-items:center; justify-content:center;',
        'transition:all 0.15s; font-family:inherit; padding:0;'
      ].join('');
      btn.innerHTML = def.icon;
      btn.onclick = function() { window.JellyForge.selectTool(id); };
      btn.onmouseenter = function() { if (_currentTool !== id) btn.style.background = 'rgba(255,255,255,0.03)'; };
      btn.onmouseleave = function() { if (_currentTool !== id) btn.style.background = 'transparent'; };
      _container.appendChild(btn);
      _tools[id] = btn;
    });

    // Separator
    var sep = document.createElement('div');
    sep.style.cssText = 'width:1px; height:24px; background:rgba(255,255,255,0.06); margin:0 8px;';
    _container.appendChild(sep);

    // Action buttons
    var actions = [
      { id: 'save', icon: '💾', title: 'Save Scene', onclick: function() { if (window.JellyForge.onSave) window.JellyForge.onSave(); } },
      { id: 'undo', icon: '↩', title: 'Undo', onclick: function() {} },
      { id: 'redo', icon: '↪', title: 'Redo', onclick: function() {} },
      { id: 'props', icon: '⚙', title: 'Properties', onclick: function() { window.JellyForge.toggleProperties(); } },
      { id: 'cam', icon: '◎', title: 'Camera', onclick: function() { if (window.JellyForge.onCameraPanel) window.JellyForge.onCameraPanel(); } }
    ];

    actions.forEach(function(a) {
      var btn = document.createElement('button');
      btn.title = a.title;
      btn.style.cssText = 'background:transparent; border:1px solid rgba(255,255,255,0.04); color:#666; border-radius:4px; width:32px; height:32px; cursor:pointer; font-size:14px; display:flex; align-items:center; justify-content:center; font-family:inherit; padding:0; transition:all 0.15s;';
      btn.innerHTML = a.icon;
      btn.onclick = a.onclick;
      btn.onmouseenter = function() { btn.style.color = '#aaa'; btn.style.borderColor = 'rgba(255,255,255,0.1)'; };
      btn.onmouseleave = function() { btn.style.color = '#666'; btn.style.borderColor = 'rgba(255,255,255,0.04)'; };
      _container.appendChild(btn);
    });

    document.body.appendChild(_container);

    // Media upload input (hidden)
    var fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.id = 'jelly-media-input';
    fileInput.multiple = true;
    fileInput.accept = '.glb,.gltf,.ply,.splat,.ksplat,.hdr,.exr,.png,.jpg,.mp3,.wav,.js,.json';
    fileInput.style.display = 'none';
    fileInput.onchange = function(e) {
      if (window.JellyForge.onMediaUpload) window.JellyForge.onMediaUpload(e.target.files);
    };
    document.body.appendChild(fileInput);

    return _container;
  }

  // ── Properties Panel ─────────────────────────────────────
  var _propsPanel = null;

  function createPropsPanel() {
    if (_propsPanel) return _propsPanel;
    _propsPanel = document.createElement('div');
    _propsPanel.id = 'jelly-props-panel';
    _propsPanel.style.cssText = [
      'position:fixed; top:48px; right:0; bottom:48px; width:280px;',
      'background:rgba(5,7,12,0.92); backdrop-filter:blur(16px);',
      'border-left:1px solid rgba(255,255,255,0.06);',
      'z-index:7995; padding:12px; overflow-y:auto;',
      'font-family:"JetBrains Mono",monospace; color:#c8ccd0; font-size:9px;',
      'display:none; pointer-events:auto;'
    ].join('');
    document.body.appendChild(_propsPanel);
    return _propsPanel;
  }

  // ── Public API ──────────────────────────────────────────
  window.JellyForge = {
    show: function(scene) {
      _scene = scene;
      create();
    },

    hide: function() {
      if (_container) _container.style.display = 'none';
      if (_propsPanel) _propsPanel.style.display = 'none';
    },

    selectTool: function(toolId) {
      _currentTool = toolId;
      // Update button styles
      Object.entries(_tools).forEach(function(entry) {
        var id = entry[0];
        var btn = entry[1];
        var def = toolDefs[id];
        var active = id === toolId;
        btn.style.background = active ? 'rgba(212,175,55,0.12)' : 'transparent';
        btn.style.borderColor = active ? 'rgba(212,175,55,0.3)' : 'rgba(255,255,255,0.04)';
        btn.style.color = active ? def.color : '#666';
      });

      if (toolId === 'media') {
        document.getElementById('jelly-media-input').click();
      }

      if (window.JellyForge.onToolChange) window.JellyForge.onToolChange(toolId);
    },

    getCurrentTool: function() { return _currentTool; },

    toggleProperties: function(obj) {
      var panel = createPropsPanel();
      if (panel.style.display === 'block') {
        panel.style.display = 'none';
        return;
      }
      panel.style.display = 'block';
      if (!obj) return;
      renderProperties(obj);
    },

    renderPropertiesFor: function(obj) {
      createPropsPanel();
      _propsPanel.style.display = 'block';
      renderProperties(obj);
    },

    // Callbacks (set by app.js)
    onToolChange: null,
    onMediaUpload: null,
    onSave: null,
    onCameraPanel: null
  };

  // ── Property Renderer ───────────────────────────────────
  function renderProperties(obj) {
    if (!_propsPanel) return;
    var h = '<div style="color:#d4af37; font-size:11px; font-weight:600; margin-bottom:12px; letter-spacing:1px;">⬡ PROPERTIES</div>';
    h += '<div style="color:#888; font-size:9px; margin-bottom:8px;">' + (obj.name || obj.type) + ' <span style="color:#555">[' + obj.type + ']</span></div>';

    // Transform
    h += '<div style="color:#d4af37; font-size:9px; margin:8px 0 4px; border-top:1px solid rgba(255,255,255,0.04); padding-top:6px;">TRANSFORM</div>';
    h += propRow('Position', 'pos', obj.position);
    h += propRow('Rotation', 'rot', obj.rotation);
    h += propRow('Scale', 'scl', obj.scale);

    // Material (for meshes)
    if (obj.isMesh && obj.material) {
      h += '<div style="color:#d4af37; font-size:9px; margin:8px 0 4px; border-top:1px solid rgba(255,255,255,0.04); padding-top:6px;">MATERIAL</div>';
      var m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (m.color) h += colorRow('Color', m.color);
      if (m.roughness !== undefined) h += sliderRow('Roughness', m.roughness, 0, 1);
      if (m.metalness !== undefined) h += sliderRow('Metalness', m.metalness, 0, 1);
    }

    // Light
    if (obj.isLight) {
      h += '<div style="color:#d4af37; font-size:9px; margin:8px 0 4px; border-top:1px solid rgba(255,255,255,0.04); padding-top:6px;">LIGHT</div>';
      if (obj.intensity !== undefined) h += sliderRow('Intensity', obj.intensity, 0, 10);
      if (obj.color) h += colorRow('Color', obj.color);
    }

    _propsPanel.innerHTML = h;
  }

  function propRow(label, prefix, vec) {
    return '<div style="margin:3px 0; display:flex; align-items:center; gap:4px;">' +
      '<span style="color:#888; width:60px; font-size:8px;">' + label + '</span>' +
      '<input value="' + vec.x.toFixed(2) + '" style="width:45px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); color:#c8ccd0; font-size:8px; padding:2px 4px; border-radius:2px; font-family:inherit;">' +
      '<input value="' + vec.y.toFixed(2) + '" style="width:45px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); color:#c8ccd0; font-size:8px; padding:2px 4px; border-radius:2px; font-family:inherit;">' +
      '<input value="' + vec.z.toFixed(2) + '" style="width:45px; background:rgba(0,0,0,0.3); border:1px solid rgba(255,255,255,0.06); color:#c8ccd0; font-size:8px; padding:2px 4px; border-radius:2px; font-family:inherit;">' +
      '</div>';
  }

  function colorRow(label, color) {
    return '<div style="margin:3px 0; display:flex; align-items:center; gap:6px;">' +
      '<span style="color:#888; width:60px; font-size:8px;">' + label + '</span>' +
      '<input type="color" value="#' + color.getHexString() + '" style="width:28px; height:18px; border:none; border-radius:2px; cursor:pointer; background:transparent;">' +
      '<span style="color:#888; font-size:8px;">#' + color.getHexString() + '</span>' +
      '</div>';
  }

  function sliderRow(label, val, min, max) {
    return '<div style="margin:3px 0; display:flex; align-items:center; gap:4px;">' +
      '<span style="color:#888; width:60px; font-size:8px;">' + label + '</span>' +
      '<input type="range" min="' + min + '" max="' + max + '" step="0.01" value="' + val + '" style="flex:1; height:4px;">' +
      '<span style="color:#888; font-size:8px; width:28px; text-align:right;">' + val.toFixed(2) + '</span>' +
      '</div>';
  }

  console.log('[Jelly Forge] Tool belt online. Select | Move | Rotate | Scale | Spawn | Media | Script | Splat');
})();
