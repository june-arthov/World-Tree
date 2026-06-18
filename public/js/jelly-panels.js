// === JELLY PANELS — Blender-style draggable/resizable UI system ===
// Grabable edges with yellow glow, wishlist ★ on every panel, localStorage persistence
// Factory: JellyPanel.create({id, title, content, x, y, w, h})
(function() {
  "use strict";

  var _panels = {};
  var _zIndex = 8000;

  // Load saved layouts
  var _layouts = {};
  try { _layouts = JSON.parse(localStorage.getItem('jelly-panel-layouts') || '{}'); } catch(e) {}

  function saveLayout(id, layout) {
    _layouts[id] = layout;
    try { localStorage.setItem('jelly-panel-layouts', JSON.stringify(_layouts)); } catch(e) {}
  }

  function loadLayout(id) {
    return _layouts[id] || null;
  }

  // ── CORNER RESIZE WIDGETS (Blender-style) ──────────────────
  function addCornerWidgets(el) {
    var corners = ['nw','ne','sw','se'];
    corners.forEach(function(c) {
      var w = document.createElement('div');
      w.className = 'jelly-corner ' + c;
      w.style.cssText = [
        'position:absolute; width:14px; height:14px; z-index:2;',
        'opacity:0; transition:opacity 0.2s;',
        c.indexOf('n')===0 ? 'top:-3px;' : 'bottom:-3px;',
        c.indexOf('w')===0 ? 'left:-3px;' : 'right:-3px;',
        'cursor:' + (c==='nw'||c==='se'?'nwse-resize':'nesw-resize') + ';'
      ].join('');
      // Yellow glow triangle
      w.innerHTML = '<div style="position:absolute;' +
        (c.indexOf('n')===0?'top:0;':'bottom:0;') +
        (c.indexOf('w')===0?'left:0;':'right:0;') +
        'width:0;height:0;border-style:solid;' +
        'border-width:0 ' + (c.indexOf('e')>=0?'8px 8px 0':'8px 0 0 8px') + ';' +
        'border-color:transparent;' +
        'border-' + (c.indexOf('n')===0?'top':'bottom') + '-color:rgba(212,175,55,0.5);' +
        'border-' + (c.indexOf('w')===0?'left':'right') + '-color:rgba(212,175,55,0.5);"></div>';

      w.onmouseenter = function() {
        w.style.opacity = '1';
        w.firstChild.style['border-' + (c.indexOf('n')===0?'top':'bottom') + '-color'] = '#d4af37';
        w.firstChild.style['border-' + (c.indexOf('w')===0?'left':'right') + '-color'] = '#d4af37';
        w.firstChild.style.filter = 'drop-shadow(0 0 6px rgba(212,175,55,0.6))';
      };
      w.onmouseleave = function() {
        w.style.opacity = '0';
        w.firstChild.style['border-' + (c.indexOf('n')===0?'top':'bottom') + '-color'] = 'rgba(212,175,55,0.5)';
        w.firstChild.style['border-' + (c.indexOf('w')===0?'left':'right') + '-color'] = 'rgba(212,175,55,0.5)';
        w.firstChild.style.filter = 'none';
      };

      // Resize logic
      w.onmousedown = function(e) {
        e.preventDefault();
        e.stopPropagation();
        var startX = e.clientX;
        var startY = e.clientY;
        var startW = el.offsetWidth;
        var startH = el.offsetHeight;
        var startL = el.offsetLeft;
        var startT = el.offsetTop;

        function onMove(ev) {
          var dx = ev.clientX - startX;
          var dy = ev.clientY - startY;
          var minW = 200, minH = 100;

          if (c.indexOf('e') >= 0) {
            el.style.width = Math.max(minW, startW + dx) + 'px';
          }
          if (c.indexOf('w') >= 0) {
            var nw = Math.max(minW, startW - dx);
            el.style.width = nw + 'px';
            el.style.left = (startL + startW - nw) + 'px';
          }
          if (c.indexOf('s') >= 0) {
            el.style.height = Math.max(minH, startH + dy) + 'px';
          }
          if (c.indexOf('n') >= 0) {
            var nh = Math.max(minH, startH - dy);
            el.style.height = nh + 'px';
            el.style.top = (startT + startH - nh) + 'px';
          }
        }

        function onUp() {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          savePanelState(el);
        }

        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      };

      el.appendChild(w);
    });
  }

  function savePanelState(el) {
    var id = el.dataset.panelId;
    if (!id) return;
    saveLayout(id, {
      x: el.style.left,
      y: el.style.top,
      w: el.style.width,
      h: el.style.height,
      visible: el.style.display !== 'none',
      collapsed: el.classList.contains('collapsed')
    });
  }

  // ── EDGE GLOW STROKES ────────────────────────────────────
  function addEdgeStrokes(el) {
    ['top','right','bottom','left'].forEach(function(side) {
      var edge = document.createElement('div');
      edge.className = 'jelly-edge jelly-edge-' + side;
      edge.style.cssText = [
        'position:absolute; z-index:1; pointer-events:none;',
        'transition:box-shadow 0.25s ease, background 0.25s ease;',
        side === 'top'    ? 'top:0;left:0;right:0;height:1px;' : '',
        side === 'bottom' ? 'bottom:0;left:0;right:0;height:1px;' : '',
        side === 'left'   ? 'left:0;top:0;bottom:0;width:1px;' : '',
        side === 'right'  ? 'right:0;top:0;bottom:0;width:1px;' : ''
      ].join('');
      el.appendChild(edge);
    });

    // Hover glow on the whole panel
    el.addEventListener('mouseenter', function() {
      el.querySelectorAll('.jelly-edge').forEach(function(e) {
        e.style.boxShadow = '0 0 8px 1px rgba(212,175,55,0.3)';
        e.style.background = 'rgba(212,175,55,0.4)';
      });
    });
    el.addEventListener('mouseleave', function() {
      el.querySelectorAll('.jelly-edge').forEach(function(e) {
        e.style.boxShadow = 'none';
        e.style.background = 'rgba(255,255,255,0.04)';
      });
    });
  }

  // ── DRAG HANDLE ──────────────────────────────────────────
  function addDragHandle(el, titlebar) {
    titlebar.addEventListener('mousedown', function(e) {
      if (e.target.closest('[data-no-drag]') || e.target.closest('.jelly-corner')) return;
      e.preventDefault();
      var startX = e.clientX;
      var startY = e.clientY;
      var startL = el.offsetLeft;
      var startT = el.offsetTop;

      function onMove(ev) {
        el.style.left = Math.max(0, Math.min(window.innerWidth - 100, startL + (ev.clientX - startX))) + 'px';
        el.style.top = Math.max(0, Math.min(window.innerHeight - 40, startT + (ev.clientY - startY))) + 'px';
      }

      function onUp() {
        window.removeEventListener('mousemove', onMove);
        window.removeEventListener('mouseup', onUp);
        savePanelState(el);
      }

      window.addEventListener('mousemove', onMove);
      window.addEventListener('mouseup', onUp);
    });
    titlebar.style.cursor = 'grab';
  }

  // ── WISHLIST BUTTON ──────────────────────────────────────
  function createWishButton(panelId) {
    var btn = document.createElement('button');
    btn.className = 'jelly-wish-btn';
    btn.setAttribute('data-no-drag', 'true');
    btn.title = 'Add to Wishlist';
    btn.style.cssText = [
      'background:none; border:none; color:#555; cursor:pointer;',
      'font-size:13px; padding:0 4px; transition:all 0.2s;',
      'font-family:inherit; line-height:1;'
    ].join('');
    btn.textContent = '☆';
    btn.onmouseenter = function() { btn.style.color = '#d4af37'; btn.style.textShadow = '0 0 8px rgba(212,175,55,0.5)'; };
    btn.onmouseleave = function() { btn.style.color = '#555'; btn.style.textShadow = 'none'; };
    btn.onclick = function(e) {
      e.stopPropagation();
      btn.textContent = '★';
      btn.style.color = '#d4af37';
      // Collect all wishlists
      var wishes = [];
      if (window.JellyOutliner && window.JellyOutliner.getWishlist) {
        wishes = wishes.concat(window.JellyOutliner.getWishlist().map(function(w) { return '[OUTLINER] ' + w.name; }));
      }
      if (window.NPCBots && window.NPCBots.wishlist) {
        wishes = wishes.concat(window.NPCBots.wishlist.map(function(w) { return '[' + w.agent.toUpperCase() + '] ' + w.text; }));
      }
      wishes.push('[PANEL] ' + panelId + ' — flagged for upgrade');
      // Save unified wishlist
      var unified = [];
      try { unified = JSON.parse(localStorage.getItem('jelly-unified-wishlist') || '[]'); } catch(e) {}
      unified.push({ panel: panelId, time: new Date().toISOString(), items: wishes });
      if (unified.length > 100) unified = unified.slice(-100);
      localStorage.setItem('jelly-unified-wishlist', JSON.stringify(unified));
      setTimeout(function() { btn.textContent = '☆'; btn.style.color = '#555'; }, 1500);
    };
    return btn;
  }

  // ── PANEL FACTORY ────────────────────────────────────────
  window.JellyPanel = {
    _panels: _panels,

    create: function(opts) {
      var id = opts.id;
      var saved = loadLayout(id);

      var el = document.createElement('div');
      el.id = 'jelly-panel-' + id;
      el.dataset.panelId = id;
      el.className = 'jelly-panel';
      el.style.cssText = [
        'position:fixed; z-index:' + (++_zIndex) + ';',
        'background:rgba(5,7,12,0.94); backdrop-filter:blur(16px);',
        'border:1px solid rgba(255,255,255,0.06);',
        'border-radius:6px;',
        'font-family:"JetBrains Mono",monospace; color:#c8ccd0;',
        'font-size:10px; overflow:hidden;',
        'display:' + (opts.visible === false ? 'none' : 'block') + ';',
        'left:' + (saved ? saved.x : (opts.x || '100px')) + ';',
        'top:' + (saved ? saved.y : (opts.y || '100px')) + ';',
        'width:' + (saved ? saved.w : (opts.w || '320px')) + ';',
        'height:' + (saved ? saved.h : (opts.h || '400px')) + ';',
        'min-width:200px; min-height:100px;',
        'box-shadow:0 4px 24px rgba(0,0,0,0.5);'
      ].join('');

      // Titlebar
      var titlebar = document.createElement('div');
      titlebar.className = 'jelly-titlebar';
      titlebar.style.cssText = [
        'display:flex; align-items:center; gap:6px; padding:6px 10px;',
        'background:rgba(8,10,14,0.8); border-bottom:1px solid rgba(212,175,55,0.1);',
        'font-size:9px; color:#d4af37; letter-spacing:1px;',
        'user-select:none; flex-shrink:0;'
      ].join('');

      // Icon + title
      var titleSpan = document.createElement('span');
      titleSpan.style.cssText = 'font-weight:600; flex:1;';
      titleSpan.textContent = (opts.icon || '') + ' ' + (opts.title || id);
      titlebar.appendChild(titleSpan);

      // Wishlist button
      titlebar.appendChild(createWishButton(id));

      // Collapse button
      var collapseBtn = document.createElement('button');
      collapseBtn.setAttribute('data-no-drag', 'true');
      collapseBtn.style.cssText = 'background:none; border:none; color:#555; cursor:pointer; font-size:11px; padding:0 4px; font-family:inherit;';
      collapseBtn.textContent = '−';
      collapseBtn.onclick = function(e) {
        e.stopPropagation();
        el.classList.toggle('collapsed');
        var content = el.querySelector('.jelly-content');
        if (content) content.style.display = el.classList.contains('collapsed') ? 'none' : '';
        collapseBtn.textContent = el.classList.contains('collapsed') ? '+' : '−';
        savePanelState(el);
      };
      titlebar.appendChild(collapseBtn);

      // Close button
      var closeBtn = document.createElement('button');
      closeBtn.setAttribute('data-no-drag', 'true');
      closeBtn.style.cssText = 'background:none; border:none; color:#555; cursor:pointer; font-size:11px; padding:0 4px; font-family:inherit;';
      closeBtn.textContent = '×';
      closeBtn.onmouseenter = function() { closeBtn.style.color = '#ff4444'; };
      closeBtn.onmouseleave = function() { closeBtn.style.color = '#555'; };
      closeBtn.onclick = function(e) {
        e.stopPropagation();
        el.style.display = 'none';
        savePanelState(el);
      };
      titlebar.appendChild(closeBtn);

      el.appendChild(titlebar);

      // Content area
      var content = document.createElement('div');
      content.className = 'jelly-content';
      content.style.cssText = 'flex:1; overflow-y:auto; overflow-x:hidden;';
      if (typeof opts.content === 'string') {
        content.innerHTML = opts.content;
      } else if (opts.content instanceof HTMLElement) {
        content.appendChild(opts.content);
      }
      el.appendChild(content);

      // Edge strokes + corners
      addEdgeStrokes(el);
      addCornerWidgets(el);
      addDragHandle(el, titlebar);

      // Bring to front on click
      el.addEventListener('mousedown', function() {
        el.style.zIndex = ++_zIndex;
      });

      document.body.appendChild(el);
      _panels[id] = el;

      return {
        el: el,
        content: content,
        titlebar: titlebar,
        setContent: function(html) { content.innerHTML = html; },
        appendContent: function(el2) { content.appendChild(el2); },
        show: function() { el.style.display = 'block'; savePanelState(el); },
        hide: function() { el.style.display = 'none'; savePanelState(el); },
        toggle: function() { el.style.display = el.style.display === 'none' ? 'block' : 'none'; savePanelState(el); },
        setTitle: function(t) { titleSpan.textContent = (opts.icon || '') + ' ' + t; },
        bringToFront: function() { el.style.zIndex = ++_zIndex; },
        destroy: function() { if (el.parentNode) el.parentNode.removeChild(el); delete _panels[id]; }
      };
    },

    get: function(id) { return _panels[id]; },

    // Unified wishlist modal
    showWishlistModal: function() {
      var unified = [];
      try { unified = JSON.parse(localStorage.getItem('jelly-unified-wishlist') || '[]'); } catch(e) {}

      var modal = document.createElement('div');
      modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:9999;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(4px);';
      modal.onclick = function(e) { if (e.target === modal) modal.remove(); };

      var box = document.createElement('div');
      box.style.cssText = 'background:rgba(5,7,12,0.95);border:1px solid rgba(212,175,55,0.2);border-radius:8px;padding:20px;max-width:500px;width:90%;max-height:70vh;overflow-y:auto;font-family:"JetBrains Mono",monospace;color:#c8ccd0;font-size:10px;';
      box.innerHTML = '<div style="color:#d4af37;font-size:13px;font-weight:600;margin-bottom:12px;display:flex;align-items:center;gap:6px;">★ UNIFIED WISHLIST <span style="color:#555;font-size:9px;margin-left:auto;">' + unified.length + ' entries</span></div>';

      unified.slice(-20).reverse().forEach(function(entry) {
        box.innerHTML += '<div style="padding:8px 0;border-bottom:1px solid rgba(255,255,255,0.04);"><div style="color:#d4af37;font-size:8px;margin-bottom:4px;">' + entry.panel + ' — ' + new Date(entry.time).toLocaleString() + '</div>';
        (entry.items || []).forEach(function(item) {
          box.innerHTML += '<div style="color:#888;font-size:9px;padding-left:12px;">' + item + '</div>';
        });
        box.innerHTML += '</div>';
      });

      if (unified.length === 0) box.innerHTML += '<div style="color:#555;text-align:center;padding:20px;">No wishes yet. Click ★ on any panel to start.</div>';

      modal.appendChild(box);
      document.body.appendChild(modal);
    }
  };

  // ── Global CSS injection ─────────────────────────────────
  (function injectCSS() {
    var style = document.createElement('style');
    style.textContent = [
      '.jelly-panel { transition: box-shadow 0.25s ease; }',
      '.jelly-panel:hover { box-shadow: 0 4px 32px rgba(212,175,55,0.08), 0 0 0 1px rgba(212,175,55,0.1); }',
      '.jelly-panel.collapsed .jelly-content { display: none; }',
      '.jelly-panel.collapsed { height: auto !important; min-height: unset !important; }',
      '.jelly-edge { background: rgba(255,255,255,0.04); }',
      '@keyframes jellyPulse { 0%,100%{box-shadow:0 0 8px 1px rgba(212,175,55,0.2)} 50%{box-shadow:0 0 16px 2px rgba(212,175,55,0.4)} }',
    ].join('\n');
    document.head.appendChild(style);
  })();

  console.log('[Jelly Panels] Blender-style draggable/resizable panels with yellow edge glow + ★ wishlist ready.');
})();
