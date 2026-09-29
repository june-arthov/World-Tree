/* dreamfield1-ui.js — Somnio8's unified composable UI system.  ENHANCED v3.
 * Features: presets, accordions, tabs, fullscreen, transparency.
 * ONE module. ALL modes. Play · Build · Edit (dev).
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var _T, _scene, _cam, _ren;
  var _mode = 'play';
  var _panels = {};
  var _dock = null;
  var _activePanel = null;
  var _dragging = null;
  var _resizeHandle = null;
  var _ghost = null;
  var _panelOrder = [];
  var _minimized = new Set();
  var _opacity = 0.92;
  var _presets = {};
  var _accordionState = {};

  /* ═══ PALETTE ═══ */
  var C = {
    bg:        'rgba(6,10,18,OPACITY)',
    bgHover:   'rgba(10,18,30,.95)',
    border:    '#23405588',
    borderHi:  '#00d4ff66',
    accent:    '#00d4ff',
    accent2:   '#f5a050',
    accent3:   '#7fd7c0',
    text:      '#bfe9f5',
    textDim:   '#5a8a9a',
    textDark:  '#3a5a6a',
    danger:    '#ff7799',
    success:   '#7fffd4',
    warn:      '#ffd700'
  };

  function bg() { return C.bg.replace('OPACITY', _opacity); }

  /* ═══ UTILS ═══ */
  function vibrate(n) { try { if (navigator.vibrate) navigator.vibrate(n || 12); } catch(e){} }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function el(tag, css, html) {
    var e = document.createElement(tag);
    if (css) e.style.cssText = css;
    if (html) e.innerHTML = html;
    return e;
  }
  function svgIcon(name, size, color) {
    var map = {
      grip:   '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><circle cx="4" cy="4" r="1.5" fill="' + color + '"></circle><circle cx="8" cy="4" r="1.5" fill="' + color + '"></circle><circle cx="12" cy="4" r="1.5" fill="' + color + '"></circle><circle cx="4" cy="8" r="1.5" fill="' + color + '"></circle><circle cx="8" cy="8" r="1.5" fill="' + color + '"></circle><circle cx="12" cy="8" r="1.5" fill="' + color + '"></circle><circle cx="4" cy="12" r="1.5" fill="' + color + '"></circle><circle cx="8" cy="12" r="1.5" fill="' + color + '"></circle><circle cx="12" cy="12" r="1.5" fill="' + color + '"></circle></svg>',
      close:  '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><path d="M4 4l8 8M12 4l-8 8" stroke="' + color + '" stroke-width="1.5" fill="none"></path></svg>',
      minus:  '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><path d="M3 8h10" stroke="' + color + '" stroke-width="1.5"></path></svg>',
      max:    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><rect x="2" y="2" width="12" height="12" stroke="' + color + '" stroke-width="1.5" fill="none"></rect></svg>',
      unfold: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><path d="M4 6l4 4 4-4" stroke="' + color + '" stroke-width="1.5" fill="none"></path></svg>',
      fold:   '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><path d="M4 10l4-4 4 4" stroke="' + color + '" stroke-width="1.5" fill="none"></path></svg>',
      tab:    '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><rect x="2" y="3" width="12" height="10" rx="2" stroke="' + color + '" stroke-width="1" fill="none"></rect></svg>',
      preset: '<svg width="' + size + '" height="' + size + '" viewBox="0 0 16 16"><circle cx="8" cy="8" r="5" stroke="' + color + '" stroke-width="1.5" fill="none"></circle><path d="M8 5v3l2 2" stroke="' + color + '" stroke-width="1.5" fill="none"></path></svg>'
    };
    return map[name] || '';
  }

  /* ═══ PANEL BUILDER ═══ */
  function createPanel(id, opts) {
    opts = opts || {};
    var p = el('div', 'position:absolute;background:' + bg() + ';border:1px solid ' + C.border + ';border-radius:12px;backdrop-filter:blur(12px);display:flex;flex-direction:column;overflow:hidden;box-shadow:0 8px 32px rgba(0,0,0,.4);min-width:' + (opts.minW || 180) + 'px;min-height:' + (opts.minH || 120) + 'px;z-index:20;transition:border-color .15s,box-shadow .15s,background .2s');
    p.id = 'ui-' + id;
    p.dataset.panelId = id;
    if (opts.mode) p.dataset.mode = opts.mode;

    // Header
    var header = el('div', 'display:flex;align-items:center;gap:6px;padding:8px 10px;border-bottom:1px solid ' + C.border + ';cursor:grab;user-select:none;touch-action:none');
    header.innerHTML = svgIcon('grip', 14, C.textDim) + '<span style="font:10px system-ui;letter-spacing:.5px;color:' + C.accent + ';text-transform:uppercase;font-weight:700;flex:1;pointer-events:none">' + (opts.title || id) + '</span>';

    // Window controls
    var wctrl = el('div', 'display:flex;gap:4px;align-items:center');
    var btnMin = el('button', 'background:none;border:none;padding:2px;cursor:pointer;border-radius:4px;width:20px;height:20px;display:flex;align-items:center;justify-content:center', svgIcon('minus', 14, C.textDim));
    var btnMax = el('button', 'background:none;border:none;padding:2px;cursor:pointer;border-radius:4px;width:20px;height:20px;display:none;align-items:center;justify-content:center', svgIcon('max', 14, C.textDim));
    var btnClose = el('button', 'background:none;border:none;padding:2px;cursor:pointer;border-radius:4px;width:20px;height:20px;display:flex;align-items:center;justify-content:center', svgIcon('close', 14, C.textDim));
    wctrl.appendChild(btnMin); wctrl.appendChild(btnMax); wctrl.appendChild(btnClose);
    header.appendChild(wctrl);
    p.appendChild(header);

    // Content area (supports tabs)
    var contentWrapper = el('div', 'flex:1;display:flex;flex-direction:column;overflow:hidden');
    p.appendChild(contentWrapper);

    // Tab bar (optional)
    var tabBar = null;
    if (opts.tabs) {
      tabBar = el('div', 'display:flex;gap:2px;padding:4px 8px 0;border-bottom:1px solid ' + C.border + ';overflow-x:auto;scrollbar-width:none');
      opts.tabs.forEach(function(tab, idx) {
        var tbtn = el('button', 'padding:4px 10px;background:none;border:none;border-radius:6px 6px 0 0;color:' + C.textDim + ';font:9px system-ui;cursor:pointer;white-space:nowrap;border-bottom:2px solid transparent', tab.label);
        tbtn.dataset.tabIdx = idx;
        tbtn.addEventListener('click', function() {
          switchTab(id, idx);
          vibrate(8);
        });
        tabBar.appendChild(tbtn);
      });
      contentWrapper.appendChild(tabBar);
    }

    // Tab content containers
    var tabContents = [];
    if (opts.tabs) {
      opts.tabs.forEach(function(tab) {
        var tc = el('div', 'flex:1;overflow:auto;padding:8px;font:11px system-ui;color:' + C.text + ';display:none;scrollbar-width:thin;scrollbar-color:' + C.border + ' transparent');
        tc.innerHTML = tab.html || '';
        contentWrapper.appendChild(tc);
        tabContents.push(tc);
      });
      // Show first tab
      if (tabContents[0]) tabContents[0].style.display = 'block';
      if (tabBar) tabBar.children[0].style.cssText += ';color:' + C.accent + ';border-bottom-color:' + C.accent + ';background:rgba(0,212,255,.06)';
    } else {
      // Single body
      var body = el('div', 'flex:1;overflow:auto;padding:8px;font:11px system-ui;color:' + C.text + ';scrollbar-width:thin;scrollbar-color:' + C.border + ' transparent');
      body.id = 'ui-body-' + id;
      contentWrapper.appendChild(body);
      tabContents.push(body);
    }

    // Resize handle
    var resize = el('div', 'position:absolute;right:0;bottom:0;width:16px;height:16px;cursor:nwse-resize;z-index:2');
    resize.innerHTML = '<svg width="12" height="12" viewBox="0 0 12 12" style="position:absolute;right:2px;bottom:2px;opacity:.3"><path d="M8 12L12 12L12 8M4 12L12 4" stroke="#5a8a9a" fill="none"></path></svg>';
    p.appendChild(resize);

    // Transparency slider (in header, hover to reveal)
    var opacitySlider = el('input', 'position:absolute;top:4px;right:70px;width:60px;opacity:0;transition:opacity .2s');
    opacitySlider.type = 'range'; opacitySlider.min = '30'; opacitySlider.max = '100'; opacitySlider.value = '92';
    opacitySlider.style.cssText = 'position:absolute;top:6px;right:70px;width:50px;height:4px;opacity:0;transition:opacity .2s;z-index:5;accent-color:' + C.accent;
    p.appendChild(opacitySlider);

    header.addEventListener('mouseenter', function() { opacitySlider.style.opacity = '1'; });
    header.addEventListener('mouseleave', function() { opacitySlider.style.opacity = '0'; });
    opacitySlider.addEventListener('input', function() {
      _opacity = +this.value / 100;
      updateAllOpacity();
    });

    document.body.appendChild(p);

    _panels[id] = {
      el: p, header: header, contentWrapper: contentWrapper,
      tabBar: tabBar, tabContents: tabContents,
      resize: resize, opts: opts,
      btnMin: btnMin, btnMax: btnMax, minimized: false,
      opacitySlider: opacitySlider
    };
    _panelOrder.push(id);

    // Wire
    header.addEventListener('mousedown', function(e) { startDrag(e, id); });
    header.addEventListener('touchstart', function(e) { startDrag(e, id); }, { passive: false });
    resize.addEventListener('mousedown', function(e) { startResize(e, id); });
    resize.addEventListener('touchstart', function(e) { startResize(e, id); }, { passive: false });
    btnMin.addEventListener('click', function() { toggleMinimize(id); });
    btnMax.addEventListener('click', function() { toggleMaximize(id); });
    btnClose.addEventListener('click', function() { closePanel(id); });
    p.addEventListener('mouseenter', function() { p.style.borderColor = C.borderHi; p.style.boxShadow = '0 8px 40px rgba(0,212,255,.08)'; bringToFront(id); });
    p.addEventListener('mouseleave', function() { p.style.borderColor = C.border; p.style.boxShadow = '0 8px 32px rgba(0,0,0,.4)'; });

    return tabContents[0];
  }

  function switchTab(panelId, idx) {
    var panel = _panels[panelId];
    if (!panel || !panel.tabBar) return;
    panel.tabContents.forEach(function(tc, i) { tc.style.display = i === idx ? 'block' : 'none'; });
    Array.from(panel.tabBar.children).forEach(function(btn, i) {
      if (i === idx) {
        btn.style.color = C.accent;
        btn.style.borderBottomColor = C.accent;
        btn.style.background = 'rgba(0,212,255,.06)';
      } else {
        btn.style.color = C.textDim;
        btn.style.borderBottomColor = 'transparent';
        btn.style.background = 'none';
      }
    });
  }

  function updateAllOpacity() {
    Object.keys(_panels).forEach(function(id) {
      _panels[id].el.style.background = bg();
    });
    if (_dock) _dock.style.background = bg();
  }

  /* ═══ DRAG / RESIZE / SNAP ═══ */
  function startDrag(e, id) {
    if (e.button > 0) return;
    e.preventDefault();
    _dragging = id;
    bringToFront(id);
    var p = _panels[id].el;
    var rect = p.getBoundingClientRect();
    var cx = e.clientX || e.touches[0].clientX;
    var cy = e.clientY || e.touches[0].clientY;
    _dragging = { id: id, offX: cx - rect.left, offY: cy - rect.top };

    _ghost = el('div', 'position:fixed;border:2px dashed ' + C.accent + ';border-radius:12px;pointer-events:none;z-index:100;opacity:.3');
    _ghost.style.left = rect.left + 'px';
    _ghost.style.top = rect.top + 'px';
    _ghost.style.width = rect.width + 'px';
    _ghost.style.height = rect.height + 'px';
    document.body.appendChild(_ghost);
  }

  function onDragMove(e) {
    if (!_dragging || !_ghost) return;
    e.preventDefault();
    var cx = e.clientX || (e.touches && e.touches[0].clientX);
    var cy = e.clientY || (e.touches && e.touches[0].clientY);
    if (cx == null || cy == null) return;
    var nx = cx - _dragging.offX;
    var ny = cy - _dragging.offY;
    var W = window.innerWidth, H = window.innerHeight;
    var p = _panels[_dragging.id].el;
    var w = p.offsetWidth, h = p.offsetHeight;
    var snap = 12;
    if (nx < snap) nx = 0;
    if (ny < snap) ny = 0;
    if (nx + w > W - snap) nx = W - w;
    if (ny + h > H - snap) ny = H - h;
    _ghost.style.left = nx + 'px';
    _ghost.style.top = ny + 'px';
  }

  function onDragEnd(e) {
    if (!_dragging || !_ghost) return;
    var p = _panels[_dragging.id].el;
    p.style.left = _ghost.style.left;
    p.style.top = _ghost.style.top;
    _ghost.remove();
    _ghost = null;
    _dragging = null;
  }

  function startResize(e, id) {
    e.preventDefault();
    var p = _panels[id].el;
    _resizeHandle = { id: id, startW: p.offsetWidth, startH: p.offsetHeight, startX: e.clientX || e.touches[0].clientX, startY: e.clientY || e.touches[0].clientY };
  }

  function onResizeMove(e) {
    if (!_resizeHandle) return;
    e.preventDefault();
    var cx = e.clientX || (e.touches && e.touches[0].clientX);
    var cy = e.clientY || (e.touches && e.touches[0].clientY);
    var dx = cx - _resizeHandle.startX;
    var dy = cy - _resizeHandle.startY;
    var opts = _panels[_resizeHandle.id].opts;
    var nw = Math.max(opts.minW || 180, _resizeHandle.startW + dx);
    var nh = Math.max(opts.minH || 120, _resizeHandle.startH + dy);
    var p = _panels[_resizeHandle.id].el;
    p.style.width = nw + 'px';
    p.style.height = nh + 'px';
  }

  function onResizeEnd(e) { _resizeHandle = null; }

  function bringToFront(id) {
    var idx = _panelOrder.indexOf(id);
    if (idx > -1) _panelOrder.splice(idx, 1);
    _panelOrder.push(id);
    _panelOrder.forEach(function(pid, i) {
      if (_panels[pid]) _panels[pid].el.style.zIndex = 20 + i;
    });
  }

  function toggleMinimize(id) {
    var panel = _panels[id];
    if (!panel) return;
    panel.minimized = !panel.minimized;
    if (panel.minimized) {
      panel.contentWrapper.style.display = 'none';
      panel.resize.style.display = 'none';
      if (panel.tabBar) panel.tabBar.style.display = 'none';
      panel.el.style.height = panel.header.offsetHeight + 'px';
      panel.btnMin.innerHTML = svgIcon('fold', 12, C.textDim);
      _minimized.add(id);
    } else {
      panel.contentWrapper.style.display = 'flex';
      panel.resize.style.display = 'block';
      if (panel.tabBar) panel.tabBar.style.display = 'flex';
      panel.el.style.height = (panel.opts.height || 300) + 'px';
      panel.btnMin.innerHTML = svgIcon('unfold', 12, C.textDim);
      _minimized.delete(id);
    }
    vibrate(10);
  }

  function toggleMaximize(id) {
    var panel = _panels[id];
    if (!panel) return;
    var rect = panel.el.getBoundingClientRect();
    if (panel.el.dataset.maximized === '1') {
      panel.el.dataset.maximized = '0';
      panel.el.style.width = (panel.opts.width || 240) + 'px';
      panel.el.style.height = (panel.opts.height || 300) + 'px';
      panel.el.style.left = (panel._prevX || 20) + 'px';
      panel.el.style.top = (panel._prevY || 20) + 'px';
      panel.el.style.borderRadius = '12px';
      panel.btnMax.style.display = 'none';
    } else {
      panel.el.dataset.maximized = '1';
      panel._prevX = rect.left; panel._prevY = rect.top;
      panel.el.style.width = '100vw';
      panel.el.style.height = '100vh';
      panel.el.style.left = '0'; panel.el.style.top = '0';
      panel.el.style.borderRadius = '0';
      panel.btnMax.style.display = 'flex';
    }
    vibrate(15);
  }

  function closePanel(id) {
    var panel = _panels[id];
    if (panel) { panel.el.remove(); delete _panels[id]; }
    var idx = _panelOrder.indexOf(id);
    if (idx > -1) _panelOrder.splice(idx, 1);
  }

  /* ═══ PRESETS ═══ */
  function savePreset(name) {
    var layout = {};
    Object.keys(_panels).forEach(function(id) {
      var p = _panels[id].el;
      layout[id] = {
        left: p.style.left, top: p.style.top,
        width: p.style.width, height: p.style.height,
        display: p.style.display,
        minimized: _panels[id].minimized
      };
    });
    _presets[name] = layout;
    try { localStorage.setItem('df1_ui_preset_' + name, JSON.stringify(layout)); } catch(e){}
    toast('💾 preset "' + name + '" saved');
  }

  function loadPreset(name) {
    var layout = _presets[name];
    if (!layout) {
      try { layout = JSON.parse(localStorage.getItem('df1_ui_preset_' + name)); } catch(e){}
    }
    if (!layout) { toast('preset "' + name + '" not found'); return; }
    Object.keys(layout).forEach(function(id) {
      if (_panels[id]) {
        var p = _panels[id].el;
        var l = layout[id];
        if (l.left) p.style.left = l.left;
        if (l.top) p.style.top = l.top;
        if (l.width) p.style.width = l.width;
        if (l.height) p.style.height = l.height;
        if (l.display) p.style.display = l.display;
        if (l.minimized && !_panels[id].minimized) toggleMinimize(id);
        if (!l.minimized && _panels[id].minimized) toggleMinimize(id);
      }
    });
    toast('📂 preset "' + name + '" loaded');
  }

  /* ═══ ACCORDION ═══ */
  function buildAccordion(container, sections) {
    var html = '';
    sections.forEach(function(sec, idx) {
      var open = _accordionState[sec.id] !== false;
      html += '<div style="margin-bottom:4px">';
      html += '<button data-accordion="' + sec.id + '" style="width:100%;display:flex;align-items:center;gap:6px;padding:6px;background:rgba(0,212,255,.04);border:1px solid ' + C.border + ';border-radius:6px;color:' + (open ? C.accent : C.textDim) + ';font:10px system-ui;cursor:pointer;text-align:left">';
      html += '<span style="font-size:8px;transition:transform .2s;display:inline-block;transform:rotate(' + (open ? '90deg' : '0deg') + ')">▶</span>';
      html += '<span style="flex:1">' + sec.title + '</span>';
      html += '</button>';
      html += '<div data-accordion-body="' + sec.id + '" style="padding:6px;display:' + (open ? 'block' : 'none') + ';border-left:1px solid ' + C.border + ';margin-left:6px">' + sec.html + '</div>';
      html += '</div>';
    });
    container.innerHTML = html;

    container.querySelectorAll('button[data-accordion]').forEach(function(btn) {
      btn.addEventListener('click', function() {
        var id = this.dataset.accordion;
        var body = container.querySelector('[data-accordion-body="' + id + '"]');
        var arrow = this.querySelector('span');
        var isOpen = body.style.display !== 'none';
        body.style.display = isOpen ? 'none' : 'block';
        arrow.style.transform = isOpen ? 'rotate(0deg)' : 'rotate(90deg)';
        this.style.color = isOpen ? C.textDim : C.accent;
        _accordionState[id] = isOpen ? false : true;
        vibrate(8);
      });
    });
  }

  /* ═══ MODE ═══ */
  function setMode(m) {
    _mode = m;
    document.body.dataset.dfMode = m;
    Object.keys(_panels).forEach(function(id) {
      var panel = _panels[id];
      if (panel.opts.mode && panel.opts.mode !== m) {
        panel.el.style.display = 'none';
      } else {
        panel.el.style.display = 'flex';
      }
    });
    updateDock();
    vibrate(20);
  }

  /* ═══ DOCK ═══ */
  function mountDock() {
    if (_dock) return;
    _dock = el('div', 'position:fixed;left:50%;transform:translateX(-50%);bottom:0;z-index:60;display:flex;gap:2px;padding:4px;background:' + bg() + ';border-top:1px solid ' + C.border + ';border-radius:12px 12px 0 0;backdrop-filter:blur(10px);align-items:center');

    var modes = [
      { key: 'play', icon: '◈', label: 'PLAY', color: C.accent },
      { key: 'build', icon: '⚒', label: 'BUILD', color: C.accent2 },
      { key: 'edit', icon: '⚙', label: 'EDIT', color: C.accent3 }
    ];
    modes.forEach(function(m) {
      var btn = el('button', 'min-width:64px;min-height:44px;padding:4px;background:none;border:none;border-radius:8px;color:' + C.textDim + ';font:9px system-ui;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px;touch-action:manipulation', '<span style="font-size:16px">' + m.icon + '</span><span style="font-size:8px;letter-spacing:.5px">' + m.label + '</span>');
      btn.dataset.mode = m.key;
      btn.addEventListener('click', function() { setMode(m.key); });
      _dock.appendChild(btn);
    });

    // Divider
    _dock.appendChild(el('div', 'width:1px;height:24px;background:' + C.border + ';margin:0 2px'));

    // Presets
    var presetBtn = el('button', 'min-width:44px;min-height:44px;padding:4px;background:none;border:none;border-radius:8px;color:' + C.textDim + ';font:9px system-ui;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px', svgIcon('preset', 16, C.textDim) + '<span style="font-size:8px">SAVE</span>');
    presetBtn.addEventListener('click', function() {
      var name = prompt('preset name:', 'layout-' + Date.now().toString().slice(-4));
      if (name) savePreset(name);
    });
    _dock.appendChild(presetBtn);

    var loadBtn = el('button', 'min-width:44px;min-height:44px;padding:4px;background:none;border:none;border-radius:8px;color:' + C.textDim + ';font:9px system-ui;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px', svgIcon('tab', 16, C.textDim) + '<span style="font-size:8px">LOAD</span>');
    loadBtn.addEventListener('click', function() {
      var names = Object.keys(_presets);
      try {
        for (var i = 0; i < localStorage.length; i++) {
          var k = localStorage.key(i);
          if (k && k.startsWith('df1_ui_preset_')) {
            var n = k.replace('df1_ui_preset_', '');
            if (names.indexOf(n) === -1) names.push(n);
          }
        }
      } catch(e){}
      if (!names.length) { toast('no presets saved'); return; }
      var name = prompt('load preset:\n' + names.join('\n'));
      if (name) loadPreset(name);
    });
    _dock.appendChild(loadBtn);

    // Divider
    _dock.appendChild(el('div', 'width:1px;height:24px;background:' + C.border + ';margin:0 2px'));

    // Show all
    var allBtn = el('button', 'min-width:44px;min-height:44px;padding:4px;background:none;border:none;border-radius:8px;color:' + C.textDim + ';font:9px system-ui;cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:2px', '<span style="font-size:16px">📋</span><span style="font-size:8px">ALL</span>');
    allBtn.addEventListener('click', function() {
      Object.keys(_panels).forEach(function(id) {
        _panels[id].el.style.display = 'flex';
      });
      vibrate(10);
    });
    _dock.appendChild(allBtn);

    document.body.appendChild(_dock);
    updateDock();
  }

  function updateDock() {
    if (!_dock) return;
    _dock.querySelectorAll('button[data-mode]').forEach(function(btn) {
      var active = btn.dataset.mode === _mode;
      btn.style.background = active ? 'rgba(0,212,255,.15)' : 'none';
      btn.style.color = active ? C.accent : C.textDim;
    });
  }

  /* ═══ PANEL: PLAY (with tabs) ═══ */
  function buildPlayPanel() {
    var body = createPanel('play-nav', {
      title: '◈ NAVIGATE', mode: 'play', width: 200, height: 340, minW: 160, minH: 200,
      tabs: [
        { label: 'fly', html: buildFlyHTML() },
        { label: 'cam', html: buildCamHTML() },
        { label: 'act', html: buildActHTML() }
      ]
    });
    wireFlyTab();
    wireCamTab();
    wireActTab();
  }

  function buildFlyHTML() {
    var html = '';
    html += '<div style="font-size:9px;color:' + C.textDim + ';margin-bottom:8px;text-transform:uppercase;letter-spacing:.4px">Flight Pad</div>';
    html += '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin-bottom:10px">';
    html += '<div></div><button id="btn-fwd" style="padding:10px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:' + C.accent + ';font:18px system-ui;cursor:pointer">▲</button><div></div>';
    html += '<button id="btn-left" style="padding:10px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:' + C.accent + ';font:18px system-ui;cursor:pointer">◀</button>';
    html += '<button id="btn-stop" style="padding:10px;background:rgba(255,119,153,.08);border:1px solid #ff779922;border-radius:8px;color:' + C.danger + ';font:14px system-ui;cursor:pointer">■</button>';
    html += '<button id="btn-right" style="padding:10px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:' + C.accent + ';font:18px system-ui;cursor:pointer">▶</button>';
    html += '<div></div><button id="btn-back" style="padding:10px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:' + C.accent + ';font:18px system-ui;cursor:pointer">▼</button><div></div>';
    html += '</div>';
    html += '<div style="font-size:9px;color:' + C.textDim + ';text-align:center">hold to move</div>';
    return html;
  }

  function buildCamHTML() {
    var html = '';
    html += '<div style="font-size:9px;color:' + C.textDim + ';margin-bottom:8px;text-transform:uppercase;letter-spacing:.4px">Camera Mode</div>';
    html += '<div style="display:flex;flex-direction:column;gap:6px">';
    html += '<button data-cam="first" style="padding:8px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:left;display:flex;align-items:center;gap:8px"><span style="font-size:16px">◈</span> cockpit (first person)</button>';
    html += '<button data-cam="third" style="padding:8px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:left;display:flex;align-items:center;gap:8px"><span style="font-size:16px">⬡</span> chase (third person)</button>';
    html += '<button data-cam="orbit" style="padding:8px;background:rgba(0,212,255,.08);border:1px solid #00d4ff22;border-radius:8px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:left;display:flex;align-items:center;gap:8px"><span style="font-size:16px">⟲</span> orbit (spin around)</button>';
    html += '</div>';
    html += '<div style="margin-top:10px;padding:6px;background:rgba(0,0,0,.2);border-radius:6px;font-size:9px;color:' + C.textDim + '" id="cam-status">current: cockpit</div>';
    return html;
  }

  function buildActHTML() {
    var html = '';
    html += '<div style="font-size:9px;color:' + C.textDim + ';margin-bottom:8px;text-transform:uppercase;letter-spacing:.4px">Quick Actions</div>';
    html += '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:6px">';
    html += '<button id="btn-snap" style="padding:8px;background:rgba(0,255,136,.06);border:1px solid #00ff8822;border-radius:8px;color:#7fffd4;font:10px system-ui;cursor:pointer">📸 Snapshot</button>';
    html += '<button id="btn-xela" style="padding:8px;background:rgba(245,121,42,.08);border:1px solid #f5792a22;border-radius:8px;color:#f5a050;font:10px system-ui;cursor:pointer">🛳 XELA</button>';
    html += '<button id="btn-rally" style="padding:8px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:8px;color:#7fd7c0;font:10px system-ui;cursor:pointer">🧭 Rally</button>';
    html += '<button id="btn-invite" style="padding:8px;background:rgba(136,221,255,.06);border:1px solid #88ddff22;border-radius:8px;color:#88ddff;font:10px system-ui;cursor:pointer">🔗 Invite</button>';
    html += '</div>';
    return html;
  }

  function wireFlyTab() {
    var panel = _panels['play-nav'];
    if (!panel) return;
    var tc = panel.tabContents[0];
    if (!tc) return;
    if (window.__dfDolly) {
      setupHoldBtn(tc.querySelector('#btn-fwd'), function() { window.__dfDolly.translateZ(-0.5); }, null);
      setupHoldBtn(tc.querySelector('#btn-back'), function() { window.__dfDolly.translateZ(0.5); }, null);
      setupHoldBtn(tc.querySelector('#btn-left'), function() { window.__dfDolly.translateX(-0.3); }, null);
      setupHoldBtn(tc.querySelector('#btn-right'), function() { window.__dfDolly.translateX(0.3); }, null);
    }
  }

  function wireCamTab() {
    var panel = _panels['play-nav'];
    if (!panel) return;
    var tc = panel.tabContents[1];
    if (!tc) return;
    tc.querySelectorAll('button[data-cam]').forEach(function(b) {
      b.addEventListener('click', function() {
        var mode = this.dataset.cam;
        if (window.__avatar) window.__avatar.setMode(mode);
        else if (window.__pilot) window.__pilot.setMode(mode);
        var status = tc.querySelector('#cam-status');
        if (status) status.textContent = 'current: ' + mode;
        vibrate(15);
      });
    });
  }

  function wireActTab() {
    var panel = _panels['play-nav'];
    if (!panel) return;
    var tc = panel.tabContents[2];
    if (!tc) return;
    tc.querySelector('#btn-snap').addEventListener('click', function() {
      if (window.__avatar && window.__avatar.takeSnapshot) window.__avatar.takeSnapshot();
      vibrate(30);
    });
    tc.querySelector('#btn-xela').addEventListener('click', function() {
      if (window.__xelaInt) {
        if (window.__xelaInt.isAboard && window.__xelaInt.isAboard()) window.__xelaInt.disembark();
        else window.__xelaInt.board('teleport');
      }
      vibrate(25);
    });
    tc.querySelector('#btn-rally').addEventListener('click', function() {
      if (window.__crew && window.__crew.rally) window.__crew.rally();
      vibrate(15);
    });
    tc.querySelector('#btn-invite').addEventListener('click', function() {
      if (window.__crew && window.__crew.invite) window.__crew.invite();
      vibrate(15);
    });
  }

  /* ═══ PANEL: BUILD (with accordion) ═══ */
  function buildBuildPanel() {
    var body = createPanel('build-tools', { title: '⚒ BUILD', mode: 'build', width: 220, height: 400, minW: 180, minH: 200 });
    buildAccordion(body, [
      { id: 'build-spawn', title: 'Spawn Shapes', html: buildSpawnHTML() },
      { id: 'build-copilot', title: 'Copilot', html: buildCopilotHTML() },
      { id: 'build-actions', title: 'Actions', html: buildActionsHTML() }
    ]);
    wireSpawn(body);
    wireCopilot(body);
    wireActions(body);
  }

  function buildSpawnHTML() {
    var html = '<div style="display:grid;grid-template-columns:repeat(2,1fr);gap:4px">';
    ['cube', 'sphere', 'cylinder', 'cone', 'torus', 'light'].forEach(function(shape) {
      html += '<button data-shape="' + shape + '" style="padding:6px;background:rgba(245,160,80,.06);border:1px solid #f5a05022;border-radius:6px;color:#f5a050;font:9px system-ui;cursor:pointer;text-transform:capitalize">' + shape + '</button>';
    });
    html += '</div>';
    return html;
  }
  function buildCopilotHTML() {
    return '<div style="display:flex;gap:4px"><input id="copilot-input" type="text" placeholder="golden sphere..." style="flex:1;padding:6px;background:rgba(0,0,0,.3);border:1px solid ' + C.border + ';border-radius:6px;color:' + C.text + ';font:10px system-ui"><button id="copilot-send" style="padding:6px 10px;background:rgba(0,212,255,.12);border:1px solid #00d4ff44;border-radius:6px;color:#00d4ff;font:10px system-ui;cursor:pointer">🧞</button></div>';
  }
  function buildActionsHTML() {
    var html = '<div style="display:flex;flex-direction:column;gap:4px">';
    html += '<button id="btn-save-ball" style="padding:6px;background:rgba(127,255,212,.06);border:1px solid #7fffd422;border-radius:6px;color:#7fffd4;font:10px system-ui;cursor:pointer">🔮 Save Ball</button>';
    html += '<button id="btn-place" style="padding:6px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:10px system-ui;cursor:pointer">🜨 Place Here</button>';
    html += '<button id="btn-forge" style="padding:6px;background:rgba(255,215,0,.06);border:1px solid #ffd70022;border-radius:6px;color:#ffd700;font:10px system-ui;cursor:pointer">⚒ Full Forge</button>';
    html += '</div>';
    return html;
  }

  function wireSpawn(container) {
    container.querySelectorAll('button[data-shape]').forEach(function(b) {
      b.addEventListener('click', function() {
        if (window.__build && window.__build.spawnShape) window.__build.spawnShape(this.dataset.shape);
        vibrate(15);
      });
    });
  }
  function wireCopilot(container) {
    var input = container.querySelector('#copilot-input');
    var send = container.querySelector('#copilot-send');
    if (!input || !send) return;
    function sendFn() { if (!input.value.trim()) return; if (window.__build && window.__build.copilot) window.__build.copilot(input.value.trim()); input.value = ''; vibrate(20); }
    send.addEventListener('click', sendFn);
    input.addEventListener('keydown', function(e) { if (e.key === 'Enter') sendFn(); });
  }
  function wireActions(container) {
    var saveBtn = container.querySelector('#btn-save-ball');
    if (saveBtn) saveBtn.addEventListener('click', function() { if (window.__build && window.__build.saveBall) window.__build.saveBall(); vibrate(25); });
    var placeBtn = container.querySelector('#btn-place');
    if (placeBtn) placeBtn.addEventListener('click', function() { if (window.__build && window.__build.placeHere) window.__build.placeHere(); vibrate(20); });
    var forgeBtn = container.querySelector('#btn-forge');
    if (forgeBtn) forgeBtn.addEventListener('click', function() { if (window.__build && window.__build.openForge) window.__build.openForge(); vibrate(20); });
  }

  /* ═══ PANEL: EDIT (dev) ═══ */
  function buildEditPanel() {
    var body = createPanel('edit-dev', { title: '⚙ DEV', mode: 'edit', width: 240, height: 360, minW: 180, minH: 160 });
    buildAccordion(body, [
      { id: 'dev-scene', title: 'Scene', html: buildDevSceneHTML() },
      { id: 'dev-export', title: 'Export', html: buildDevExportHTML() },
      { id: 'dev-debug', title: 'Debug', html: buildDevDebugHTML() }
    ]);
    wireDev(body);
  }

  function buildDevSceneHTML() {
    var html = '<div style="display:flex;flex-direction:column;gap:4px">';
    html += '<button id="dev-wireframe" style="padding:6px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:left">🔲 Toggle wireframe</button>';
    html += '<button id="dev-stats" style="padding:6px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:left">📊 Toggle stats</button>';
    html += '<button id="dev-grid" style="padding:6px;background:rgba(0,212,255,.06);border:1px solid #00d4ff22;border-radius:6px;color:#7fd7c0;font:10px system-ui;cursor:pointer;text-align:left">⬡ Toggle grid</button>';
    html += '</div>';
    return html;
  }
  function buildDevExportHTML() {
    var html = '<div style="display:flex;gap:4px">';
    html += '<button id="dev-export-glb" style="flex:1;padding:6px;background:rgba(255,215,0,.06);border:1px solid #ffd70022;border-radius:6px;color:#ffd700;font:10px system-ui;cursor:pointer">📦 GLB</button>';
    html += '<button id="dev-export-json" style="flex:1;padding:6px;background:rgba(255,215,0,.06);border:1px solid #ffd70022;border-radius:6px;color:#ffd700;font:10px system-ui;cursor:pointer">📄 JSON</button>';
    html += '</div>';
    return html;
  }
  function buildDevDebugHTML() {
    return '<div id="dev-debug-log" style="height:100px;overflow:auto;background:rgba(0,0,0,.3);border:1px solid ' + C.border + ';border-radius:6px;padding:6px;font:9px monospace;color:' + C.textDim + '">dev tools active...</div>';
  }

  function wireDev(container) {
    var wf = container.querySelector('#dev-wireframe');
    if (wf) wf.addEventListener('click', function() { if (_scene) _scene.traverse(function(o) { if (o.material) o.material.wireframe = !o.material.wireframe; }); vibrate(10); });
    var st = container.querySelector('#dev-stats');
    if (st) st.addEventListener('click', function() { var s = document.getElementById('df1-stats-overlay'); if (s) s.style.display = s.style.display === 'none' ? 'block' : 'none'; vibrate(10); });
    var gr = container.querySelector('#dev-grid');
    if (gr) gr.addEventListener('click', function() { vibrate(10); });
  }

  /* ═══ PANEL: CREW ═══ */
  function buildCrewPanel() {
    createPanel('crew-list', { title: '👥 CREW', width: 180, height: 200, minW: 140, minH: 120 });
    updateCrewPanel();
    setInterval(updateCrewPanel, 2000);
  }

  function updateCrewPanel() {
    var panel = _panels['crew-list'];
    if (!panel) return;
    var body = panel.tabContents[0];
    if (!body) return;
    if (!window.__crew) { body.innerHTML = '<div style="color:' + C.textDark + ';text-align:center;padding-top:20px">scanning...</div>'; return; }
    var here = window.__crew.getHere ? window.__crew.getHere() : [];
    if (!here.length) { body.innerHTML = '<div style="color:' + C.textDark + ';text-align:center;padding-top:20px">no crew nearby</div>'; return; }
    var html = '';
    here.forEach(function(p) {
      html += '<div style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid ' + C.border + '">';
      html += '<div style="width:6px;height:6px;border-radius:50%;background:' + (p.speaking ? C.success : C.accent) + '"></div>';
      html += '<div style="flex:1"><div style="color:' + C.text + ';font-size:10px">' + p.who + '</div><div style="font-size:8px;color:' + C.textDim + '">' + (p.dist ? p.dist.toFixed(1) + ' km' : '—') + '</div></div>';
      html += '<button data-rally="' + p.who + '" style="padding:2px 6px;background:rgba(0,212,255,.1);border:1px solid #00d4ff33;border-radius:4px;color:#7fd7c0;font:8px system-ui;cursor:pointer">🧭</button>';
      html += '</div>';
    });
    body.innerHTML = html;
    body.querySelectorAll('button[data-rally]').forEach(function(b) {
      b.addEventListener('click', function() {
        if (window.__crew && window.__crew.rallyTo) window.__crew.rallyTo(this.dataset.rally);
        vibrate(10);
      });
    });
  }

  /* ═══ PANEL: XELA STATUS ═══ */
  function buildXelaPanel() {
    createPanel('xela-status', { title: '🛳 XELA', width: 170, height: 180, minW: 140, minH: 100 });
    updateXelaPanel();
    setInterval(updateXelaPanel, 1000);
  }

  function updateXelaPanel() {
    var panel = _panels['xela-status'];
    if (!panel) return;
    var body = panel.tabContents[0];
    if (!body) return;
    if (!window.__xelaInt || !window.__xelaInt.isAboard || !window.__xelaInt.isAboard()) {
      body.innerHTML = '<div style="color:' + C.textDark + ';text-align:center;padding-top:20px">not aboard<br>approach ship to board</div>';
      return;
    }
    var sys = window.__xelaInt.getSystems ? window.__xelaInt.getSystems() : {};
    var html = '';
    Object.keys(sys).forEach(function(k) {
      var s = sys[k];
      html += '<div style="display:flex;align-items:center;gap:6px;padding:3px 0">';
      html += '<div style="width:4px;height:4px;border-radius:50%;background:' + (s.active ? C.success : C.textDark) + '"></div>';
      html += '<span style="font-size:9px;color:' + (s.active ? C.text : C.textDim) + '">' + s.label + '</span>';
      html += '</div>';
    });
    html += '<button id="btn-exit-xela" style="width:100%;margin-top:6px;padding:5px;background:rgba(255,119,153,.1);border:1px solid #ff779933;border-radius:6px;color:' + C.danger + ';font:9px system-ui;cursor:pointer">🚪 Disembark</button>';
    body.innerHTML = html;
    var exitBtn = body.querySelector('#btn-exit-xela');
    if (exitBtn) exitBtn.addEventListener('click', function() { if (window.__xelaInt) window.__xelaInt.disembark(); vibrate(25); });
  }

  /* ═══ HOLD BUTTON HELPER ═══ */
  function setupHoldBtn(btn, onStart, onEnd) {
    if (!btn) return;
    function start(e) { if (e.cancelable) e.preventDefault(); if (onStart) onStart(); btn.style.background = 'rgba(0,212,255,.25)'; }
    function end(e) { if (e.cancelable) e.preventDefault(); if (onEnd) onEnd(); btn.style.background = 'rgba(0,212,255,.08)'; }
    btn.addEventListener('mousedown', start);
    btn.addEventListener('mouseup', end);
    btn.addEventListener('mouseleave', end);
    btn.addEventListener('touchstart', start, { passive: false });
    btn.addEventListener('touchend', end, { passive: false });
    btn.addEventListener('touchcancel', end, { passive: false });
  }

  /* ═══ GLOBAL LISTENERS ═══ */
  function setupGlobalListeners() {
    document.addEventListener('mousemove', function(e) { if (_dragging) onDragMove(e); if (_resizeHandle) onResizeMove(e); });
    document.addEventListener('mouseup', function(e) { if (_dragging) onDragEnd(e); if (_resizeHandle) onResizeEnd(e); });
    document.addEventListener('touchmove', function(e) { if (_dragging) onDragMove(e); if (_resizeHandle) onResizeMove(e); }, { passive: false });
    document.addEventListener('touchend', function(e) { if (_dragging) onDragEnd(e); if (_resizeHandle) onResizeEnd(e); });
  }

  /* ═══ INIT ═══ */
  function mount(opts) {
    opts = opts || {};
    _scene = opts.scene; _cam = opts.camera; _T = opts.THREE; _ren = opts.renderer;

    var style = document.createElement('style');
    style.textContent = ''
      + 'body[data-df-mode="build"] #ui-play-nav { display:none !important; }'
      + 'body[data-df-mode="play"] #ui-build-tools { display:none !important; }'
      + 'body[data-df-mode="play"] #ui-edit-dev { display:none !important; }'
      + 'body[data-df-mode="build"] #ui-edit-dev { display:none !important; }'
      + 'body[data-df-mode="edit"] #ui-play-nav { display:none !important; }'
      + 'body[data-df-mode="edit"] #ui-build-tools { display:none !important; }'
      + '#df1-avatar-ui,#xela-interior-ui,#xela-action-bar,#xela-prompt,#df1-tierbar { display:none !important; }'
      + '.ui-panel { animation: uiFadeIn .3s ease; }'
      + '@keyframes uiFadeIn { from { opacity:0; transform:translateY(10px); } to { opacity:1; transform:none; } }'
      + '';
    document.head.appendChild(style);

    document.body.dataset.dfMode = 'play';
    setupGlobalListeners();
    mountDock();

    buildPlayPanel();
    buildBuildPanel();
    buildEditPanel();
    buildCrewPanel();
    buildXelaPanel();

    // Position
    if (_panels['play-nav']) { _panels['play-nav'].el.style.left = '12px'; _panels['play-nav'].el.style.top = '60px'; }
    if (_panels['build-tools']) { _panels['build-tools'].el.style.left = '12px'; _panels['build-tools'].el.style.top = '60px'; }
    if (_panels['edit-dev']) { _panels['edit-dev'].el.style.left = '12px'; _panels['edit-dev'].el.style.top = '60px'; }
    if (_panels['crew-list']) { _panels['crew-list'].el.style.right = '12px'; _panels['crew-list'].el.style.top = '60px'; }
    if (_panels['xela-status']) { _panels['xela-status'].el.style.right = '12px'; _panels['xela-status'].el.style.top = '280px'; }

    // Load default preset if exists
    try {
      var saved = localStorage.getItem('df1_ui_preset_default');
      if (saved) { _presets.default = JSON.parse(saved); loadPreset('default'); }
    } catch(e){}

    return {
      setMode: setMode,
      getMode: function() { return _mode; },
      createPanel: createPanel,
      closePanel: closePanel,
      savePreset: savePreset,
      loadPreset: loadPreset,
      bringToFront: bringToFront
    };
  }

  root.Dreamfield1UI = { mount: mount };
})(typeof window !== 'undefined' ? window : globalThis);
