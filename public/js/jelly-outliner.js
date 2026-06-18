// === JELLY OUTLINER v3 — Blender Collections + Cinema 4D Layer System ===
// Collections, mixed media types, drag-reorder, color tags, solo/lock, GLTF structure
// Replaces jelly-outliner.js. Attaches to window.JellyOutliner
(function() {
  "use strict";

  var _container = null;
  var _scene = null;
  var _model = [];
  var _selectedUuids = [];
  var _expandedMap = {};
  var _filterText = '';
  var _scrollTop = 0;
  var _rowHeight = 24;
  var _undoStack = [];
  var _undoIndex = -1;
  var _collections = {};  // id -> {name, color, visible, locked, solo}
  var _nextColId = 1;

  // Node type registry
  var _nodeTypes = {
    Collection:  { icon: '📁', color: '#d4af37', isCollection: true },
    Mesh:        { icon: '▫', color: '#88ccff' },
    Group:       { icon: '▦', color: '#ffcc88' },
    Light:       { icon: '✦', color: '#ffdd66' },
    Camera:      { icon: '◎', color: '#ff8888' },
    Points:      { icon: '⋮', color: '#88ff88' },
    Splat:       { icon: '◈', color: '#44ddff' },
    Sound:       { icon: '♫', color: '#ff9966' },
    Note:        { icon: '📝', color: '#aaddaa' },
    IFrame:      { icon: '🌐', color: '#ddaadd' },
    Script:      { icon: '⚡', color: '#ff88ff' },
    Unknown:     { icon: '○', color: '#888888' }
  };

  // Color tag palette (C4D-style)
  var _tagColors = ['#ff4444','#ff8844','#ffdd44','#44dd44','#44ddff','#4488ff','#8844ff','#ff44ff','#888888','#d4af37'];

  // ── DATA MODEL ──────────────────────────────────────────
  function buildModel(scene) {
    _model = [];
    if (!scene) return;

    // Load collections from localStorage
    try {
      _collections = JSON.parse(localStorage.getItem('jelly-collections') || '{}');
      if (!Object.keys(_collections).length) {
        _collections['col-scene'] = { name: 'Scene Collection', color: '#d4af37', visible: true, locked: false, solo: false };
        _collections['col-lights'] = { name: 'Lights', color: '#ffdd44', visible: true, locked: false, solo: false };
        _collections['col-media'] = { name: 'Media', color: '#ff9966', visible: true, locked: false, solo: false };
      }
      // Find max id
      Object.keys(_collections).forEach(function(k) {
        var num = parseInt(k.replace('col-',''));
        if (num >= _nextColId) _nextColId = num + 1;
      });
    } catch(e) {
      _collections = {
        'col-scene': { name: 'Scene Collection', color: '#d4af37', visible: true, locked: false, solo: false },
        'col-lights': { name: 'Lights', color: '#ffdd44', visible: true, locked: false, solo: false },
        'col-media': { name: 'Media', color: '#ff9966', visible: true, locked: false, solo: false }
      };
    }

    // Walk scene graph
    function walk(obj, depth, parentColId) {
      var type = obj.isMesh ? 'Mesh' : obj.isLight ? 'Light' : obj.isCamera ? 'Camera' :
                 obj.isPoints ? 'Points' : obj.isGroup ? 'Group' : 'Unknown';

      // Determine collection
      var colId = parentColId || 'col-scene';
      if (type === 'Light') colId = 'col-lights';

      var node = {
        uuid: obj.uuid,
        name: obj.name || (type + '_' + obj.uuid.slice(0, 6)),
        type: type,
        depth: depth,
        collectionId: colId,
        parentUuid: null,
        childrenUuids: [],
        expanded: _expandedMap[obj.uuid] !== false,
        visible: obj.visible !== false,
        locked: false,
        solo: false,
        colorTag: null,
        _obj: obj,
        _isGLTFNode: !!(obj.userData && obj.userData._gltfRoot)
      };

      _model.push(node);

      if (obj.children) {
        obj.children.forEach(function(child) {
          var cid = walk(child, depth + 1, colId);
          node.childrenUuids.push(cid);
          var childNode = _model.find(function(n) { return n.uuid === cid; });
          if (childNode) childNode.parentUuid = obj.uuid;
        });
      }

      return obj.uuid;
    }

    walk(scene, 0, 'col-scene');

    // Set parent-child relationships
    _model.forEach(function(n) {
      n.childrenUuids.forEach(function(cid) {
        var c = _model.find(function(m) { return m.uuid === cid; });
        if (c) c.parentUuid = n.uuid;
      });
    });

    // Add collection root nodes (virtual folders)
    Object.entries(_collections).forEach(function(entry, idx) {
      var colId = entry[0];
      var col = entry[1];
      _model.push({
        uuid: colId,
        name: col.name,
        type: 'Collection',
        depth: 0,
        collectionId: colId,
        parentUuid: null,
        childrenUuids: [],
        expanded: col.expanded !== false,
        visible: col.visible,
        locked: col.locked || false,
        solo: col.solo || false,
        colorTag: col.color,
        _obj: null,
        _isGLTFNode: false
      });
    });

    // Assign children to collections
    var colNodes = _model.filter(function(n) { return n.type === 'Collection'; });
    _model.forEach(function(n) {
      if (n.type === 'Collection') return;
      var targetCol = colNodes.find(function(c) { return c.uuid === n.collectionId; });
      if (targetCol && n.depth === 0) {
        targetCol.childrenUuids.push(n.uuid);
        n.parentUuid = targetCol.uuid;
        n.depth = 1;
      }
    });

    // Load persisted expanded state
    try {
      var saved = JSON.parse(localStorage.getItem('jelly-expanded-v3') || '{}');
      _model.forEach(function(n) {
        if (saved.hasOwnProperty(n.uuid)) n.expanded = saved[n.uuid];
      });
    } catch(e) {}

    // Persist collections
    saveCollections();
  }

  function saveCollections() {
    try { localStorage.setItem('jelly-collections', JSON.stringify(_collections)); } catch(e) {}
  }

  function saveExpandedState() {
    var state = {};
    _model.forEach(function(n) { state[n.uuid] = n.expanded; });
    try { localStorage.setItem('jelly-expanded-v3', JSON.stringify(state)); } catch(e) {}
  }

  function getVisibleNodes() {
    var result = [];
    var colNodes = _model.filter(function(n) { return n.type === 'Collection'; });

    // Show all collections
    colNodes.forEach(function(col) {
      if (_filterText && col.name.toLowerCase().indexOf(_filterText) === -1) {
        // Check children
        var hasMatch = col.childrenUuids.some(function(cid) {
          var c = _model.find(function(n) { return n.uuid === cid; });
          return c && c.name.toLowerCase().indexOf(_filterText) >= 0;
        });
        if (!hasMatch) return;
      }
      result.push(col);
      if (col.expanded) {
        col.childrenUuids.forEach(function(cid) {
          walkVisible(cid, 1, result);
        });
      }
    });

    // Also show orphan objects not in any collection
    _model.forEach(function(n) {
      if (n.type === 'Collection') return;
      if (n.parentUuid && _model.some(function(m) { return m.uuid === n.parentUuid; })) return;
      if (_filterText && n.name.toLowerCase().indexOf(_filterText) === -1) return;
      result.push(n);
    });

    function walkVisible(uuid, depth, arr) {
      var node = _model.find(function(n) { return n.uuid === uuid; });
      if (!node) return;
      if (_filterText && node.name.toLowerCase().indexOf(_filterText) === -1) return;
      node.depth = depth;
      arr.push(node);
      if (node.expanded) {
        node.childrenUuids.forEach(function(cid) {
          walkVisible(cid, depth + 1, arr);
        });
      }
    }

    return result;
  }

  // ── CONTAINER ───────────────────────────────────────────
  function create() {
    if (_container) return _container;

    _container = document.createElement('div');
    _container.id = 'jelly-outliner';
    _container.style.cssText = 'position:fixed;top:48px;left:0;bottom:0;width:320px;background:rgba(5,7,12,0.94);backdrop-filter:blur(16px);border-right:1px solid rgba(255,255,255,0.06);z-index:7995;display:flex;flex-direction:column;font-family:"JetBrains Mono",monospace;color:#c8ccd0;font-size:9px;user-select:none;pointer-events:auto;';

    // Header bar
    var header = document.createElement('div');
    header.style.cssText = 'padding:8px 10px;border-bottom:1px solid rgba(180,150,80,0.2);display:flex;align-items:center;gap:8px;flex-shrink:0;';
    header.innerHTML = '<span style="color:#d4af37;font-weight:600;font-size:10px;letter-spacing:1px;">⬡ LAYERS</span>';

    // Wishlist star
    var wishBtn = document.createElement('span');
    wishBtn.textContent = '★';
    wishBtn.style.cssText = 'color:#555;cursor:pointer;font-size:13px;transition:all 0.2s;margin-left:auto;margin-right:4px;';
    wishBtn.onmouseenter = function(){wishBtn.style.color='#d4af37';wishBtn.style.textShadow='0 0 8px rgba(212,175,55,0.5)';};
    wishBtn.onmouseleave = function(){wishBtn.style.color='#555';wishBtn.style.textShadow='none';};
    wishBtn.onclick = function(e){e.stopPropagation();if(window.JellyPanel)JellyPanel.showWishlistModal();};
    header.appendChild(wishBtn);

    // Add Collection button
    var addCol = document.createElement('button');
    addCol.textContent = '+';
    addCol.title = 'New Collection';
    addCol.style.cssText = 'background:rgba(212,175,55,0.1);border:1px solid rgba(212,175,55,0.2);color:#d4af37;border-radius:3px;width:20px;height:20px;cursor:pointer;font-size:12px;padding:0;font-family:inherit;line-height:1;';
    addCol.onclick = function() {
      var name = prompt('Collection name:', 'New Folder');
      if (!name) return;
      var colId = 'col-' + (_nextColId++);
      _collections[colId] = { name: name, color: '#888888', visible: true, locked: false, solo: false, expanded: true };
      saveCollections();
      buildModel(_scene); render();
    };
    header.appendChild(addCol);

    _container.appendChild(header);

    // Search
    var searchBar = document.createElement('div');
    searchBar.style.cssText = 'padding:4px 10px;border-bottom:1px solid rgba(255,255,255,0.04);flex-shrink:0;';
    var si = document.createElement('input');
    si.placeholder = 'Filter layers...';
    si.style.cssText = 'width:100%;background:rgba(0,0,0,0.3);border:1px solid rgba(255,255,255,0.06);border-radius:4px;padding:4px 8px;color:#c8ccd0;font-size:8px;font-family:inherit;outline:none;';
    si.oninput = function(){_filterText=this.value.toLowerCase();render();};
    searchBar.appendChild(si);
    _container.appendChild(searchBar);

    // Type filter pills
    var typeBar = document.createElement('div');
    typeBar.style.cssText = 'padding:3px 10px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;gap:3px;flex-wrap:wrap;flex-shrink:0;';
    [{t:'All',c:'#888'},{t:'Mesh',c:'#88ccff'},{t:'Light',c:'#ffdd66'},{t:'Group',c:'#ffcc88'},{t:'Sound',c:'#ff9966'},{t:'Note',c:'#aaddaa'}].forEach(function(f){
      var pill = document.createElement('span');
      pill.textContent = f.t;
      pill.style.cssText = 'padding:1px 6px;border-radius:3px;font-size:7px;cursor:pointer;color:'+f.c+';border:1px solid '+f.c+'22;background:transparent;transition:all 0.15s;';
      pill.onclick = function(){
        if (f.t === 'All') { _filterText = ''; document.querySelector('#jelly-outliner input').value = ''; }
        else { _filterText = f.t.toLowerCase(); document.querySelector('#jelly-outliner input').value = f.t; }
        render();
      };
      pill.onmouseenter = function(){pill.style.background=f.c+'18';};
      pill.onmouseleave = function(){pill.style.background='transparent';};
      typeBar.appendChild(pill);
    });
    _container.appendChild(typeBar);

    // Virtual scroll viewport
    var vp = document.createElement('div');
    vp.id = 'jelly-outliner-viewport';
    vp.style.cssText = 'flex:1;overflow-y:auto;overflow-x:hidden;position:relative;';
    vp.onscroll = function(){_scrollTop=vp.scrollTop;render();};
    _container.appendChild(vp);

    // Footer
    var ft = document.createElement('div');
    ft.style.cssText = 'padding:4px 10px;border-top:1px solid rgba(255,255,255,0.04);display:flex;gap:4px;flex-shrink:0;font-size:8px;align-items:center;';
    ft.innerHTML = '<span style="color:#555;">⊟</span><span onclick="JellyOutliner.collapseAll()" style="color:#888;cursor:pointer;">Collapse</span><span style="color:#555;margin:0 6px;">|</span><span style="color:#555;">⊞</span><span onclick="JellyOutliner.expandAll()" style="color:#888;cursor:pointer;">Expand</span><span id="jelly-node-count" style="color:#555;margin-left:auto;">0 items</span>';
    _container.appendChild(ft);

    // Context menu
    var ctx = document.createElement('div');
    ctx.id = 'jelly-ctx-menu';
    ctx.style.cssText = 'position:fixed;display:none;background:rgba(8,10,14,0.96);border:1px solid rgba(212,175,55,0.2);border-radius:6px;padding:4px 0;z-index:9999;min-width:170px;font-size:9px;font-family:"JetBrains Mono",monospace;color:#c8ccd0;box-shadow:0 4px 20px rgba(0,0,0,0.6);';
    _container.appendChild(ctx);

    document.body.appendChild(_container);
    return _container;
  }

  function buildContextMenu(node, e) {
    var menu = document.getElementById('jelly-ctx-menu');
    if (!menu) return;
    var items = [];

    if (node.type === 'Collection') {
      items.push({l:'Rename Collection',a:function(){var n=prompt('Name:',node.name);if(n){_collections[node.uuid].name=n;node.name=n;saveCollections();render();}}});
      items.push({l:'Change Color',a:function(){showColorPicker(node);}});
      items.push({l:node.locked?'Unlock':'Lock',a:function(){node.locked=!_collections[node.uuid].locked;_collections[node.uuid].locked=node.locked;saveCollections();render();}});
      items.push({l:'Delete Collection',a:function(){if(confirm('Delete collection '+node.name+'?')){delete _collections[node.uuid];saveCollections();buildModel(_scene);render();}},danger:true});
    } else if (node._obj) {
      items.push({l:'Focus',a:function(){focusNode(node);}});
      items.push({l:'Rename',a:function(){var n=prompt('Name:',node.name);if(n){node._obj.name=n;node.name=n;render();}}});
      items.push({l:'Duplicate',a:function(){dupNode(node);}});
      items.push({l:node.visible?'Hide':'Show',a:function(){node._obj.visible=!node._obj.visible;node.visible=node._obj.visible;render();}});
      items.push({l:'Move to Collection',a:function(){showMoveToCollection(node);}});
      items.push({l:'Delete',a:function(){if(confirm('Delete '+node.name+'?')){if(node._obj.parent)node._obj.parent.remove(node._obj);if(node._obj.geometry)node._obj.geometry.dispose();if(node._obj.material){var m=node._obj.material;if(Array.isArray(m))m.forEach(function(x){x.dispose();});else m.dispose();}buildModel(_scene);render();}},danger:true});
    }

    // Tag color submenu
    items.push({l:'Tag Color ▸',a:function(){showTagPicker(node);}});

    // Add media
    items.push({sep:true});
    items.push({l:'Add Sound...',a:function(){addMediaNode(node,'Sound');}});
    items.push({l:'Add Note...',a:function(){addMediaNode(node,'Note');}});
    items.push({l:'Add IFrame...',a:function(){addMediaNode(node,'IFrame');}});

    menu.innerHTML = '';
    items.forEach(function(item){
      if(item.sep){menu.appendChild(document.createElement('hr'));return;}
      var row = document.createElement('div');
      row.textContent = item.l;
      row.style.cssText = 'padding:4px 10px;cursor:pointer;color:'+(item.danger?'#ff6666':'#c8ccd0')+';transition:background 0.1s;';
      row.onmouseenter=function(){row.style.background='rgba(212,175,55,0.1)';};
      row.onmouseleave=function(){row.style.background='transparent';};
      row.onclick=function(){menu.style.display='none';item.a();};
      menu.appendChild(row);
    });

    menu.style.display = 'block';
    menu.style.left = Math.min(e.clientX, window.innerWidth-180)+'px';
    menu.style.top = Math.min(e.clientY, window.innerHeight-300)+'px';
  }

  // ── ACTIONS ──────────────────────────────────────────────
  function focusNode(node) {
    if(!node._obj||!window.builderCamera)return;
    var p=new THREE.Vector3();node._obj.getWorldPosition(p);
    if(window.CameraTransitions)window.CameraTransitions.flyTo(window.builderCamera,null,p.clone().add(new THREE.Vector3(2,2,2)),p,0.6,'easeInOutCubic');
  }

  function dupNode(node) {
    if(!node._obj||!_scene)return;
    var c=node._obj.clone();c.name=(node.name||'clone')+'_copy';c.position.x+=0.5;
    if(node._obj.parent)node._obj.parent.add(c);else _scene.add(c);
    buildModel(_scene);render();
  }

  function addMediaNode(parentNode, mediaType) {
    var val = prompt(mediaType+' '+(mediaType==='Sound'?'URL':'content')+':','');
    if(!val||!_scene)return;

    if(mediaType==='Sound'){
      var audioObj = new THREE.Object3D();
      audioObj.name = 'Sound_'+Date.now().toString(36);
      audioObj.userData = {mediaType:'Sound',url:val,volume:1,loop:false,spatial:true};
      _scene.add(audioObj);
    }else if(mediaType==='Note'){
      var noteObj = new THREE.Object3D();
      noteObj.name = 'Note_'+Date.now().toString(36);
      noteObj.userData = {mediaType:'Note',text:val,color:'#aaddaa'};
      noteObj.position.set(0,1.5,0);
      _scene.add(noteObj);
    }else if(mediaType==='IFrame'){
      var iframeObj = new THREE.Object3D();
      iframeObj.name = 'IFrame_'+Date.now().toString(36);
      iframeObj.userData = {mediaType:'IFrame',url:val,width:1.92,height:1.08};
      iframeObj.position.set(0,1.5,2);
      _scene.add(iframeObj);
    }

    buildModel(_scene);render();
  }

  function showColorPicker(node) {
    var colors = ['#d4af37','#ff4444','#ff8844','#ffdd44','#44dd44','#44ddff','#4488ff','#8844ff','#ff44ff','#888888'];
    var picker = document.createElement('div');
    picker.style.cssText = 'position:fixed;background:rgba(8,10,14,0.96);border:1px solid rgba(212,175,55,0.2);border-radius:6px;padding:6px;z-index:99999;display:flex;gap:4px;flex-wrap:wrap;width:120px;';
    colors.forEach(function(c){
      var dot=document.createElement('div');
      dot.style.cssText='width:18px;height:18px;border-radius:3px;background:'+c+';cursor:pointer;border:1px solid rgba(255,255,255,0.1);';
      dot.onclick=function(){_collections[node.uuid].color=c;node.colorTag=c;saveCollections();render();picker.remove();};
      picker.appendChild(dot);
    });
    picker.style.left = Math.min(event.clientX,window.innerWidth-130)+'px';
    picker.style.top = Math.min(event.clientY,window.innerHeight-80)+'px';
    document.body.appendChild(picker);
    setTimeout(function(){document.addEventListener('click',function rm(){picker.remove();document.removeEventListener('click',rm);},{once:true});},100);
  }

  function showMoveToCollection(node) {
    var cols = Object.entries(_collections);
    var menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;background:rgba(8,10,14,0.96);border:1px solid rgba(212,175,55,0.2);border-radius:6px;padding:4px 0;z-index:99999;min-width:160px;font-size:9px;font-family:"JetBrains Mono",monospace;color:#c8ccd0;';
    cols.forEach(function(e){
      var row=document.createElement('div');
      row.textContent=e[1].name;
      row.style.cssText='padding:4px 10px;cursor:pointer;';
      row.onmouseenter=function(){row.style.background='rgba(212,175,55,0.1)';};
      row.onmouseleave=function(){row.style.background='transparent';};
      row.onclick=function(){node.collectionId=e[0];node.depth=1;buildModel(_scene);render();menu.remove();};
      menu.appendChild(row);
    });
    menu.style.left=Math.min(event.clientX,window.innerWidth-170)+'px';
    menu.style.top=Math.min(event.clientY,window.innerHeight-200)+'px';
    document.body.appendChild(menu);
    setTimeout(function(){document.addEventListener('click',function rm(){menu.remove();document.removeEventListener('click',rm);},{once:true});},100);
  }

  function showTagPicker(node) {
    var menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;background:rgba(8,10,14,0.96);border:1px solid rgba(212,175,55,0.2);border-radius:6px;padding:6px;z-index:99999;display:flex;gap:3px;flex-wrap:wrap;width:100px;';
    _tagColors.forEach(function(c){
      var dot=document.createElement('div');
      dot.style.cssText='width:16px;height:16px;border-radius:3px;background:'+c+';cursor:pointer;border:1px solid rgba(255,255,255,0.1);';
      dot.onclick=function(){node.colorTag=(node.colorTag===c?null:c);render();menu.remove();};
      menu.appendChild(dot);
    });
    menu.style.left=Math.min(event.clientX,window.innerWidth-110)+'px';
    menu.style.top=Math.min(event.clientY,window.innerHeight-80)+'px';
    document.body.appendChild(menu);
    setTimeout(function(){document.addEventListener('click',function rm(){menu.remove();document.removeEventListener('click',rm);},{once:true});},100);
  }

  // ── DRAG-DROP ────────────────────────────────────────────
  var _dragNode = null;
  var _dragOverIdx = -1;

  function handleDragStart(e, node) {
    _dragNode = node;
    e.dataTransfer.setData('text/plain', node.uuid);
    e.dataTransfer.effectAllowed = 'move';
  }

  function handleDragOver(e, node, idx) {
    e.preventDefault();
    _dragOverIdx = idx;
    e.dataTransfer.dropEffect = 'move';
  }

  function handleDrop(e, targetNode) {
    e.preventDefault();
    if(!_dragNode||_dragNode.uuid===targetNode.uuid)return;

    // Reparent: move dragNode under targetNode
    if(_dragNode._obj&&targetNode._obj&&targetNode.type!=='Collection'){
      if(_dragNode._obj.parent)_dragNode._obj.parent.remove(_dragNode._obj);
      targetNode._obj.add(_dragNode._obj);
    }
    // Move to collection
    if(targetNode.type==='Collection'){
      _dragNode.collectionId = targetNode.uuid;
      _dragNode.depth = 1;
      if(!targetNode.childrenUuids.includes(_dragNode.uuid)) targetNode.childrenUuids.push(_dragNode.uuid);
    }

    _dragNode = null;
    _dragOverIdx = -1;
    buildModel(_scene);render();
  }

  // ── RENDER ───────────────────────────────────────────────
  function render() {
    var vp = document.getElementById('jelly-outliner-viewport');
    var cnt = document.getElementById('jelly-node-count');
    if(!vp)return;

    var visible = getVisibleNodes();
    if(cnt)cnt.textContent = visible.length+' items';

    var totalH = visible.length * _rowHeight;
    var start = Math.max(0,Math.floor(_scrollTop/_rowHeight)-3);
    var end = Math.min(visible.length,Math.ceil((_scrollTop+vp.clientHeight)/_rowHeight)+3);

    vp.innerHTML = '';
    var spacer = document.createElement('div');
    spacer.style.cssText = 'height:'+totalH+'px;position:relative;';
    vp.appendChild(spacer);

    for(var i=start;i<end;i++){
      var node = visible[i];
      var row = renderRow(node,i);
      row.style.position = 'absolute';
      row.style.top = (i*_rowHeight)+'px';
      row.style.left = '0';
      row.style.right = '0';
      spacer.appendChild(row);
    }
  }

  function renderRow(node, idx) {
    var info = _nodeTypes[node.type]||_nodeTypes.Unknown;
    var sel = _selectedUuids.indexOf(node.uuid)>=0;
    var isCol = node.type==='Collection';

    var row = document.createElement('div');
    row.draggable = true;
    var padL = 8 + (node.depth||0)*14;
    row.style.cssText = 'display:flex;align-items:center;gap:3px;height:'+(_rowHeight-2)+'px;padding:0 6px 0 '+padL+'px;cursor:pointer;border-left:2px solid '+(sel?'#d4af37':'transparent')+';background:'+(sel?'rgba(212,175,55,0.08)':'transparent')+';font-size:8px;';

    // Color tag stripe
    if(node.colorTag){
      var stripe = document.createElement('div');
      stripe.style.cssText = 'position:absolute;left:0;top:0;bottom:0;width:3px;background:'+node.colorTag+';border-radius:0 2px 2px 0;';
      row.appendChild(stripe);
    }

    // Expand/collapse
    var hasKids = node.childrenUuids&&node.childrenUuids.length>0;
    var tog = document.createElement('span');
    tog.style.cssText = 'width:10px;text-align:center;color:#555;font-size:7px;flex-shrink:0;';
    tog.textContent = hasKids?(node.expanded?'▼':'▶'):' ';
    if(hasKids){tog.style.cursor='pointer';tog.onclick=function(e){e.stopPropagation();node.expanded=!node.expanded;saveExpandedState();render();};}
    row.appendChild(tog);

    // Icon
    var ico = document.createElement('span');
    ico.style.cssText = 'color:'+info.color+';font-size:10px;flex-shrink:0;';
    ico.textContent = info.icon;
    row.appendChild(ico);

    // Name
    var nm = document.createElement('span');
    nm.style.cssText = 'color:'+(sel?'#d4af37':(isCol?'#d4af37':'#c8ccd0'))+';overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;font-weight:'+(isCol?'600':'400')+';';
    nm.textContent = node.name;
    row.appendChild(nm);

    // GLTF badge
    if(node._isGLTFNode){
      var badge = document.createElement('span');
      badge.style.cssText = 'color:#88ccff;font-size:7px;background:rgba(136,204,255,0.1);padding:1px 4px;border-radius:3px;flex-shrink:0;';
      badge.textContent = 'GLTF';
      row.appendChild(badge);
    }

    // Media badge
    if(node._obj&&node._obj.userData&&node._obj.userData.mediaType){
      var mb = document.createElement('span');
      mb.style.cssText = 'font-size:8px;flex-shrink:0;';
      mb.textContent = node._obj.userData.mediaType==='Sound'?'♫':node._obj.userData.mediaType==='Note'?'📝':'🌐';
      row.appendChild(mb);
    }

    // Solo (C4D-style)
    if(node.solo){
      var solo = document.createElement('span');
      solo.style.cssText = 'color:#44dd44;font-size:8px;flex-shrink:0;';
      solo.textContent = 'S';
      row.appendChild(solo);
    }

    // Lock
    if(node.locked){
      var lk = document.createElement('span');
      lk.style.cssText = 'color:#ff4444;font-size:8px;flex-shrink:0;';
      lk.textContent = '🔒';
      row.appendChild(lk);
    }

    // Eye visibility
    var eye = document.createElement('span');
    eye.style.cssText = 'margin-left:auto;color:'+(node.visible?'#444':'#ff4444')+';font-size:9px;cursor:pointer;flex-shrink:0;';
    eye.textContent = node.visible?'👁':'◌';
    eye.onclick=function(e){e.stopPropagation();if(node._obj){node._obj.visible=!node._obj.visible;node.visible=node._obj.visible;}else if(isCol){_collections[node.uuid].visible=!_collections[node.uuid].visible;node.visible=_collections[node.uuid].visible;saveCollections();}render();};
    row.appendChild(eye);

    // Click: select
    row.onclick=function(e){
      if(e.ctrlKey||e.metaKey){var p=_selectedUuids.indexOf(node.uuid);if(p>=0)_selectedUuids.splice(p,1);else _selectedUuids.push(node.uuid);}
      else if(e.shiftKey&&_selectedUuids.length>0){/* range select */}
      else _selectedUuids=[node.uuid];
      render();
      if(window.onJellyNodeSelected&&node._obj)window.onJellyNodeSelected(node._obj);
    };

    // Double-click: inline rename
    row.ondblclick = function(e) {
      e.stopPropagation();
      var input = document.createElement('input');
      input.value = node.name;
      input.style.cssText = 'position:absolute;left:'+(8+node.depth*12+20)+'px;right:20px;top:0;bottom:0;background:rgba(8,10,14,0.95);border:1px solid #d4af37;color:#d4af37;font-size:8px;font-family:inherit;padding:0 4px;outline:none;z-index:10;';
      input.onblur = function(){
        var n = input.value.trim();
        if (n && n !== node.name) {
          if (node._obj) node._obj.name = n;
          else if (node.type === 'Collection') { _collections[node.uuid].name = n; saveCollections(); }
          node.name = n;
        }
        input.remove(); render();
      };
      input.onkeydown = function(ev){ if(ev.key==='Enter')input.blur(); if(ev.key==='Escape'){input.remove();render();} };
      row.appendChild(input);
      input.focus(); input.select();
    };

    // Right-click
    row.oncontextmenu=function(e){e.preventDefault();_selectedUuids=[node.uuid];render();buildContextMenu(node,e);};

    // Drag-drop
    row.ondragstart=function(e){handleDragStart(e,node);};
    row.ondragover=function(e){handleDragOver(e,node,idx);};
    row.ondrop=function(e){handleDrop(e,node);};
    row.ondragend=function(){_dragNode=null;_dragOverIdx=-1;};

    return row;
  }

  // Hide context menu on outside click
  document.addEventListener('click',function(){var m=document.getElementById('jelly-ctx-menu');if(m)m.style.display='none';});

  // Clear scene
  function clearAllSceneObjects() {
    if (!_scene) return;
    if (!confirm('Clear ALL objects from the scene? This cannot be undone.')) return;
    var toRemove = [];
    _scene.traverse(function(obj) {
      if (obj === _scene) return;
      if (obj.name && (obj.name.indexOf('jelly-') === 0 || obj.name.indexOf('percy-') === 0 || obj.name.indexOf('drxr-') === 0)) return;
      toRemove.push(obj);
    });
    toRemove.forEach(function(obj) {
      if (obj.parent) obj.parent.remove(obj);
      if (obj.geometry) obj.geometry.dispose();
      if (obj.material) {
        if (Array.isArray(obj.material)) obj.material.forEach(function(m) { m.dispose(); });
        else obj.material.dispose();
      }
    });
    buildModel(_scene); render();
  }

  // Enhanced context menu with more options
  function buildContextMenu(node, e) {
    var menu = document.getElementById('jelly-ctx-menu');
    if (!menu) return;
    var items = [];

    if (node.type === 'Collection') {
      items.push({l:'📁 Rename Collection',a:function(){var n=prompt('Name:',node.name);if(n){_collections[node.uuid].name=n;node.name=n;saveCollections();render();}}});
      items.push({l:'🎨 Change Color',a:function(){showColorPicker(node);}});
      items.push({l:node.locked?'🔓 Unlock':'🔒 Lock',a:function(){node.locked=!_collections[node.uuid].locked;_collections[node.uuid].locked=node.locked;saveCollections();render();}});
      items.push({l:'🗑 Delete Collection',a:function(){if(confirm('Delete collection '+node.name+'?')){delete _collections[node.uuid];saveCollections();buildModel(_scene);render();}},danger:true});
    } else if (node._obj) {
      items.push({l:'⊙ Focus',a:function(){focusNode(node);}});
      items.push({l:'✏ Rename',a:function(){var n=prompt('Name:',node.name);if(n){node._obj.name=n;node.name=n;render();}}});
      items.push({l:'⧉ Duplicate',a:function(){dupNode(node);}});
      items.push({sep:true});
      items.push({l:node.visible?'👁 Hide':'◌ Show',a:function(){node._obj.visible=!node._obj.visible;node.visible=node._obj.visible;render();}});
      items.push({l:'📌 Isolate (hide others)',a:function(){isolateNode(node);}});
      items.push({sep:true});
      items.push({l:'📁 Move to Collection',a:function(){showMoveToCollection(node);}});
      items.push({l:'🗂 Select Children',a:function(){selectChildren(node);}});
      if (node._obj.parent && node._obj.parent !== _scene) {
        items.push({l:'⬆ Select Parent',a:function(){selectParent(node);}});
      }
      items.push({sep:true});
      items.push({l:'🏷 Tag Color',a:function(){showTagPicker(node);}});
      items.push({l:'♫ Add Sound',a:function(){addMediaNode(node,'Sound');}});
      items.push({l:'📝 Add Note',a:function(){addMediaNode(node,'Note');}});
      items.push({sep:true});
      items.push({l:'🗑 Delete',a:function(){if(confirm('Delete '+node.name+'?')){if(node._obj.parent)node._obj.parent.remove(node._obj);if(node._obj.geometry)node._obj.geometry.dispose();if(node._obj.material){var m=node._obj.material;if(Array.isArray(m))m.forEach(function(x){x.dispose();});else m.dispose();}buildModel(_scene);render();}},danger:true});
      if (node._obj.parent && node._obj.parent !== _scene) {
        items.push({l:'🗑 Delete Parent (' + (node._obj.parent.name||'Group') + ')',a:function(){deleteParent(node);},danger:true});
      }
    }

    menu.innerHTML = '';
    items.forEach(function(item){
      if(item.sep){var hr=document.createElement('hr');hr.style.cssText='border:none;border-top:1px solid rgba(255,255,255,0.04);margin:2px 0;';menu.appendChild(hr);return;}
      var row = document.createElement('div');
      row.textContent = item.l;
      row.style.cssText = 'padding:5px 12px;cursor:pointer;color:'+(item.danger?'#ff6666':'#c8ccd0')+';font-size:9px;transition:background 0.1s;white-space:nowrap;';
      row.onmouseenter=function(){row.style.background='rgba(212,175,55,0.12)';};
      row.onmouseleave=function(){row.style.background='transparent';};
      row.onclick=function(){menu.style.display='none';item.a();};
      menu.appendChild(row);
    });

    menu.style.display = 'block';
    menu.style.left = Math.min(e.clientX, window.innerWidth-190)+'px';
    menu.style.top = Math.min(e.clientY, window.innerHeight-350)+'px';
  }

  function isolateNode(node) {
    if (!_scene) return;
    _scene.traverse(function(obj) {
      if (obj === _scene || obj === node._obj) return;
      if (obj.name && (obj.name.indexOf('jelly-') === 0 || obj.name.indexOf('percy-') === 0 || obj.name.indexOf('drxr-') === 0)) return;
      obj.visible = false;
    });
    if (node._obj) node._obj.visible = true;
    node.visible = true;
    _model.forEach(function(n) { if (n._obj) n.visible = n._obj.visible; });
    render();
  }

  function selectChildren(node) {
    _selectedUuids = node.childrenUuids.slice();
    render();
  }

  function selectParent(node) {
    if (node._obj && node._obj.parent && node._obj.parent !== _scene) {
      _selectedUuids = [node._obj.parent.uuid];
      render();
    }
  }

  function deleteParent(node) {
    if (!node._obj || !node._obj.parent || node._obj.parent === _scene) return;
    var parent = node._obj.parent;
    var parentName = parent.name || 'Group';
    if (!confirm('Delete parent "' + parentName + '" and ALL its children?')) return;
    // Move children to scene first, then delete parent
    var kids = [];
    while (parent.children.length > 0) {
      kids.push(parent.children[0]);
    }
    kids.forEach(function(k) { _scene.add(k); });
    if (parent.parent) parent.parent.remove(parent);
    if (parent.geometry) parent.geometry.dispose();
    if (parent.material) {
      if (Array.isArray(parent.material)) parent.material.forEach(function(m) { m.dispose(); });
      else parent.material.dispose();
    }
    buildModel(_scene); render();
  }

  // ── PUBLIC API ───────────────────────────────────────────────────────
  window.JellyOutliner = {

  // ═══ X3: Outliner highlight by ID ═══
  highlightById: function(id) {
    if (!id) return;
    this.clearHighlight();
    // Search collections for matching entry
    var self = this;
    var found = null;
    (this.collections || []).forEach(function(col) {
      (col.items || []).forEach(function(item) {
        if (item.id === id || item.name === id) {
          found = item;
          item._highlighted = true;
        }
      });
    });
    this.render();
    if (found) {
      // Scroll to highlighted item
      setTimeout(function() {
        var el = document.querySelector('[data-highlighted="true"]');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 100);
    }
    return !!found;
  },

  clearHighlight: function() {
    var self = this;
    (this.collections || []).forEach(function(col) {
      (col.items || []).forEach(function(item) {
        item._highlighted = false;
      });
    });
    this.render();
  },
    show:function(scene){_scene=scene;create();buildModel(scene);_container.style.transform='translateX(0)';render();},
    hide:function(){if(_container)_container.style.transform='translateX(-340px)';},
    toggle:function(scene){if(_scene!==scene&&scene){this.show(scene);return;}if(!_container||_container.style.transform==='translateX(-340px)')this.show(scene||_scene);else this.hide();},
    refresh:function(){if(_scene){buildModel(_scene);render();}},
    getSelected:function(){return _selectedUuids;},
    collapseAll:function(){_model.forEach(function(n){n.expanded=false;});saveExpandedState();render();},
    expandAll:function(){_model.forEach(function(n){n.expanded=true;});saveExpandedState();render();},
    getWishlist:function(){return[];},clearScene:function(){clearAllSceneObjects();},showWishlistModal:function(){if(window.JellyPanel)JellyPanel.showWishlistModal();},selectAll:function(){_selectedUuids=_model.filter(function(n){return n.type!=='Collection';}).map(function(n){return n.uuid;});render();},selectNone:function(){_selectedUuids=[];render();},invertSelection:function(){var all=_model.filter(function(n){return n.type!=='Collection';}).map(function(n){return n.uuid;});_selectedUuids=all.filter(function(u){return _selectedUuids.indexOf(u)<0;});render();},
    loadState:function(){try{var s=JSON.parse(localStorage.getItem('jelly-expanded-v3')||'{}');_expandedMap=s;}catch(e){}}
  };

  window.JellyOutliner.loadState();
  console.log('[Jelly Outliner v3] Blender Collections + C4D layers + mixed media + drag-reorder.');
})();
