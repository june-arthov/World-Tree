// ═══ SCENE INSPECTOR — Layer breakdown + AI slop detection ═══
// Replaces "Clear Scene" with full diagnostic panel
// Categories, checkboxes, flag suspicious objects, one-click cleanup

(function() {
  'use strict';

  var _panel = null, _open = false, _stats = null;

  // ═══════════════════════════════════════════
  //  SCENE ANALYZER — one-pass traversal
  // ═══════════════════════════════════════════
  function analyze() {
    if (typeof builderScene === 'undefined' || !builderScene) return null;

    var stats = {
      total: 0,
      categories: {
        namedMeshes:     { label: '🟢 Named Meshes',     count: 0, items: [], visible: true,  flagged: false },
        unnamedMeshes:   { label: '🟡 Unnamed Meshes',   count: 0, items: [], visible: true,  flagged: true  },
        groups:          { label: '🔵 Groups',           count: 0, items: [], visible: true,  flagged: false },
        lights:          { label: '💡 Lights',           count: 0, items: [], visible: true,  flagged: false },
        players:         { label: '🎯 Players',          count: 0, items: [], visible: true,  flagged: false },
        bots:            { label: '🤖 Bots',             count: 0, items: [], visible: true,  flagged: false },
        environment:     { label: '🌐 Environment',      count: 0, items: [], visible: true,  flagged: false },
        emptyGroups:     { label: '🔴 Empty Groups',     count: 0, items: [], visible: false, flagged: true,  slop: true },
        zeroScale:       { label: '🔴 Zero-Scale',       count: 0, items: [], visible: false, flagged: true,  slop: true },
        nanTransforms:   { label: '🔴 NaN Transforms',   count: 0, items: [], visible: false, flagged: true,  slop: true },
        orphaned:        { label: '🔴 Orphaned',         count: 0, items: [], visible: false, flagged: true,  slop: true },
        hidden:          { label: '🟤 Hidden',           count: 0, items: [], visible: true,  flagged: false },
        duplicateNames:  { label: '🟠 Duplicate Names',  count: 0, items: [], visible: true,  flagged: true  }
      },
      slopCount: 0,
      flaggedCount: 0
    };

    var nameCount = {};

    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      stats.total++;

      // Count names for duplicate detection
      var name = o.name || '';
      if (name) { nameCount[name] = (nameCount[name] || 0) + 1; }

      // Check for NaN
      var hasNaN = isNaN(o.position.x) || isNaN(o.position.y) || isNaN(o.position.z) ||
                   isNaN(o.rotation.x) || isNaN(o.rotation.y) || isNaN(o.rotation.z) ||
                   isNaN(o.scale.x) || isNaN(o.scale.y) || isNaN(o.scale.z);
      
      // Check for zero scale
      var isZeroScale = o.scale.x === 0 || o.scale.y === 0 || o.scale.z === 0;

      // Check for orphaned
      var isOrphaned = !o.parent || (o.parent !== builderScene && !builderScene.children.includes(o) && !_isChildOfScene(o));

      // Categorize
      if (hasNaN) {
        stats.categories.nanTransforms.count++; stats.categories.nanTransforms.items.push(o); stats.slopCount++;
      }
      if (isZeroScale && !hasNaN) {
        stats.categories.zeroScale.count++; stats.categories.zeroScale.items.push(o); stats.slopCount++;
      }
      if (isOrphaned && !hasNaN && !isZeroScale) {
        stats.categories.orphaned.count++; stats.categories.orphaned.items.push(o); stats.slopCount++;
      }

      if (o.isMesh) {
        if (o.name && o.name.length > 0) { stats.categories.namedMeshes.count++; stats.categories.namedMeshes.items.push(o); }
        else { stats.categories.unnamedMeshes.count++; stats.categories.unnamedMeshes.items.push(o); stats.flaggedCount++; }
      }
      if (o.isGroup) {
        if (o.children.length === 0) {
          stats.categories.emptyGroups.count++; stats.categories.emptyGroups.items.push(o); stats.slopCount++;
        } else {
          stats.categories.groups.count++; stats.categories.groups.items.push(o);
        }
      }
      if (o.isLight) { stats.categories.lights.count++; stats.categories.lights.items.push(o); }
      if (o.userData && o.userData.isPlayer) { stats.categories.players.count++; stats.categories.players.items.push(o); }
      if (o.userData && (o.userData.personality || o.userData.npcId || o.userData.isPossessed || o.userData.faction)) {
        stats.categories.bots.count++; stats.categories.bots.items.push(o);
      }
      if (o.userData && o.userData.isEnvironment) { stats.categories.environment.count++; stats.categories.environment.items.push(o); }
      if (!o.visible) { stats.categories.hidden.count++; stats.categories.hidden.items.push(o); }
    });

    // Duplicate names (second pass)
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o === builderScene) return;
        var nm = o.name || '';
        if (nm && nameCount[nm] > 1) {
          stats.categories.duplicateNames.count++;
          stats.categories.duplicateNames.items.push(o);
        }
      });
    }

    stats.slopCount = stats.categories.emptyGroups.count + stats.categories.zeroScale.count + 
                      stats.categories.nanTransforms.count + stats.categories.orphaned.count;
    stats.flaggedCount = stats.categories.unnamedMeshes.count + stats.categories.duplicateNames.count;

    _stats = stats;
    return stats;
  }

  function _isChildOfScene(obj) {
    var p = obj.parent;
    while (p) { if (p === builderScene) return true; p = p.parent; }
    return false;
  }

  // ═══════════════════════════════════════════
  //  PANEL
  // ═══════════════════════════════════════════
  function buildPanel() {
    if (document.getElementById('scene-inspector-panel')) return;
    var panel = document.createElement('div');
    panel.id = 'scene-inspector-panel';
    panel.className = 'scape-ui';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:340px;max-height:520px;' +
      'background:rgba(5,5,10,0.97);z-index:99994;font-family:monospace;display:none;flex-direction:column;overflow:hidden;' +
      'box-shadow:0 4px 32px rgba(0,0,0,0.8);';
    panel.setAttribute('data-drag-handle-panel', 'true');

    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);cursor:grab;" data-drag-handle="true">' +
      '<span style="color:#55bb77;font-size:13px;font-weight:600;">🔍 SCENE INSPECTOR <span id="insp-total" style="color:#555;font-size:9px;"></span></span>' +
      '<div style="display:flex;gap:4px;">' +
      '<button id="insp-clean-btn" class="scape-btn green" style="font-size:7px;padding:3px 8px;">🧹 Clean</button>' +
      '<button id="insp-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div></div>' +
      '<div id="insp-body" class="scape-scroll" style="flex:1;overflow-y:auto;padding:10px 14px;"></div>' +
      '<div id="insp-footer" style="padding:6px 14px;border-top:1px solid rgba(255,255,255,0.04);display:flex;gap:6px;font-size:8px;flex-shrink:0;"></div>';

    document.body.appendChild(panel);
    _panel = panel;

    document.getElementById('insp-close-btn').onclick = close;
    document.getElementById('insp-clean-btn').onclick = cleanSlop;
  }

  function toggle() {
    if (!_panel) buildPanel();
    _open = !_open;
    _panel.style.display = _open ? 'flex' : 'none';
    if (_open) refresh();
  }

  function open() { if (!_open) toggle(); }
  function close() { _open = false; if (_panel) _panel.style.display = 'none'; }

  function refresh() {
    if (!_open || !_panel) return;
    analyze();
    if (!_stats) return;
    render();
  }

  function render() {
    var body = document.getElementById('insp-body');
    var totalEl = document.getElementById('insp-total');
    var footer = document.getElementById('insp-footer');
    if (!body || !_stats) return;

    totalEl.textContent = '(' + _stats.total + ' objects · ' + _stats.flaggedCount + ' flagged · ' + _stats.slopCount + ' slop)';

    var html = '';
    var cats = _stats.categories;
    Object.keys(cats).forEach(function(key) {
      var cat = cats[key];
      if (cat.count === 0 && cat.slop) return; // Hide zero-count slop cats
      var bg = cat.flagged ? 'rgba(204,85,85,0.05)' : 'transparent';
      var badge = cat.slop ? ' 🗑' : cat.flagged ? ' ⚠' : '';
      html += '<div style="display:flex;align-items:center;gap:6px;padding:4px 0;background:' + bg + ';border-radius:3px;margin-bottom:2px;">' +
        '<input type="checkbox" ' + (cat.visible ? 'checked' : '') + ' onchange="window._inspToggle(\'' + key + '\',this.checked)" style="accent-color:' + (cat.slop ? '#cc5555' : '#7170ff') + ';width:12px;height:12px;cursor:pointer;flex-shrink:0;">' +
        '<span style="color:#ccc;font-size:9px;flex:1;">' + cat.label + '</span>' +
        '<span style="color:' + (cat.flagged ? '#cc5555' : '#555') + ';font-size:8px;">' + cat.count + badge + '</span>' +
        (cat.slop ? '<button onclick="window._inspDeleteCat(\'' + key + '\')" style="background:none;border:none;color:#cc5555;cursor:pointer;font-size:10px;padding:0 4px;" title="Delete all in this category">✕</button>' : '') +
        '</div>';
    });

    body.innerHTML = html;

    footer.innerHTML = 
      '<button class="scape-btn" onclick="window._inspCleanSlop()" style="flex:1;font-size:7px;padding:3px;">🧹 Clean Slop (' + _stats.slopCount + ')</button>' +
      '<button class="scape-btn" onclick="window._inspRenameUnnamed()" style="flex:1;font-size:7px;padding:3px;">✏️ Rename Unnamed (' + _stats.categories.unnamedMeshes.count + ')</button>' +
      '<button class="scape-btn" onclick="window.SceneInspector.refresh()" style="font-size:7px;padding:3px;">🔄</button>';
  }

  // ═══════════════════════════════════════════
  //  ACTIONS
  // ═══════════════════════════════════════════
  window._inspToggle = function(catKey, visible) {
    if (!_stats || !_stats.categories[catKey]) return;
    _stats.categories[catKey].visible = visible;
    _stats.categories[catKey].items.forEach(function(o) { o.visible = visible; });
  };

  window._inspDeleteCat = function(catKey) {
    if (!_stats || !_stats.categories[catKey]) return;
    var items = _stats.categories[catKey].items.slice();
    items.forEach(function(o) {
      if (o.parent) o.parent.remove(o);
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(function(m){m.dispose();});
        else o.material.dispose();
      }
    });
    _stats.categories[catKey].count = 0;
    _stats.categories[catKey].items = [];
    if (window.TaskBar) window.TaskBar.done('Deleted: ' + catKey);
    refresh();
  };

  window._inspCleanSlop = function() {
    ['emptyGroups','zeroScale','nanTransforms','orphaned'].forEach(function(key) {
      window._inspDeleteCat(key);
    });
  };

  window._inspRenameUnnamed = function() {
    if (!_stats) return;
    var count = 0;
    _stats.categories.unnamedMeshes.items.forEach(function(o) {
      if (!o.name || o.name === '') {
        o.name = 'obj_' + (++count) + '_' + (o.type || 'mesh');
      }
    });
    if (window.TaskBar) window.TaskBar.done('Renamed ' + count + ' unnamed objects');
    refresh();
  };

  function cleanSlop() {
    window._inspCleanSlop();
  }

  // ═══════════════════════════════════════════
  //  REPLACE OLD CLEAR SCENE BUTTON
  // ═══════════════════════════════════════════
  function replaceClearButton() {
    // Find existing clear/refresh buttons and add inspector
    setTimeout(function() {
      // Add inspector button to top-right
      if (document.getElementById('inspector-btn')) return;
      var btn = document.createElement('button');
      btn.id = 'inspector-btn';
      btn.className = 'scape-btn green';
      btn.textContent = '🔍 Inspect';
      btn.title = 'Scene Inspector — analyze objects, find AI slop, clean up';
      btn.style.cssText += 'position:fixed;top:130px;right:175px;z-index:99996;';
      btn.onclick = toggle;
      document.body.appendChild(btn);

      // Also add at bottom near refresh
      var refreshBtn = document.querySelector('[onclick*="refreshScene"], #refresh-scene-btn');
      if (refreshBtn && !refreshBtn._inspectorWired) {
        refreshBtn._inspectorWired = true;
        var origClick = refreshBtn.onclick;
        refreshBtn.onclick = function(e) {
          // Shift+click = inspector, regular click = refresh
          if (e && e.shiftKey) { toggle(); return; }
          if (origClick) origClick.call(this, e);
        };
        refreshBtn.title = 'Click: Refresh scene · Shift+Click: Scene Inspector';
      }
    }, 3000);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  buildPanel();
  replaceClearButton();

  // Auto-refresh when open
  setInterval(function() { if (_open) refresh(); }, 5000);

  window.SceneInspector = { toggle: toggle, open: open, close: close, refresh: refresh, analyze: analyze };
  console.log('[Inspector] Scene Inspector + slop detector loaded');
})();
