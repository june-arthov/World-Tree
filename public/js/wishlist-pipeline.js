// ═══ X2: WISHLIST PIPELINE — sovrians-box ═══
// Unified ★ wishcoin dispatch: any panel → POST /api/wishlist → inbox.json → MERLIN
// Deployed: X1 Phase 2

(function() {
  'use strict';

  var WS = window.WishlistPipeline = {
    _ready: false,
    _panel: null,
    _pending: [],
    
    // ── INIT ──
    init: function() {
      if (WS._ready) return;
      // Load pending from localStorage
      try {
        WS._pending = JSON.parse(localStorage.getItem('sovrians-wishlist') || '[]');
      } catch(e) { WS._pending = []; }
      WS._buildPanel();
      WS._wireStars();
      WS._ready = true;
      console.log('[X2] Wishlist pipeline online — ' + WS._pending.length + ' pending wishes');
    },

    // ── SUBMIT WISH ──
    submit: function(source, title, description, priority) {
      priority = priority || 3;
      var wish = {
        id: 'wish-' + Date.now(),
        source: source,
        title: title,
        description: description || title,
        priority: priority,
        status: 'pending',
        time: new Date().toISOString()
      };
      
      // Local save
      WS._pending.push(wish);
      try { localStorage.setItem('sovrians-wishlist', JSON.stringify(WS._pending)); } catch(e) {}
      
      // Server POST
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/wishlist', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({
          agent: source,
          text: title + (description ? ' — ' + description : ''),
          priority: priority
        }));
        xhr.onload = function() {
          if (xhr.status === 200 || xhr.status === 201) {
            console.log('[X2] Wish dispatched: ' + title);
          }
        };
      } catch(e) { console.warn('[X2] Wish POST failed, saved locally:', e); }
      
      // Flash feedback
      WS._flashStar();
      
      // Update panel
      WS._renderPanel();
      return wish;
    },

    // ── DISPATCH ALL ──
    dispatchAll: function() {
      if (WS._pending.length === 0) return;
      
      var count = 0;
      var batch = WS._pending.filter(function(w) { return w.status === 'pending'; });
      batch.forEach(function(w) {
        w.status = 'dispatched';
        count++;
      });
      
      try { localStorage.setItem('sovrians-wishlist', JSON.stringify(WS._pending)); } catch(e) {}
      
      // POST batch to server inbox
      try {
        var xhr = new XMLHttpRequest();
        xhr.open('POST', '/api/wishlist/dispatch', true);
        xhr.setRequestHeader('Content-Type', 'application/json');
        xhr.send(JSON.stringify({ wishes: batch, count: count }));
        xhr.onload = function() {
          console.log('[X2] Batch dispatched: ' + count + ' wishes');
          if (window.showSaveToast) {
            window.showSaveToast(count, 0, null, 0);
            var t = document.getElementById('save-toast');
            if (t) t.innerHTML = t.innerHTML.replace(/Saved:/, '★ Dispatched:').replace(/objects/, 'wishes').replace(/lights/, '');
          }
          WS._renderPanel();
        };
      } catch(e) { console.warn('[X2] Batch POST failed:', e); }
    },

    // ── BUILD WISHLIST PANEL ──
    _buildPanel: function() {
      // Remove old if exists
      var old = document.getElementById('wishlist-pipeline-panel');
      if (old) old.remove();
      
      var panel = document.createElement('div');
      panel.id = 'wishlist-pipeline-panel';
      panel.style.cssText = 
        'position:fixed;right:16px;bottom:120px;width:280px;max-height:360px;' +
        'background:rgba(8,9,10,0.95);border:1px solid rgba(255,255,255,0.06);' +
        'border-radius:10px;z-index:99998;font-family:monospace;overflow:hidden;' +
        'display:none;box-shadow:0 4px 24px rgba(0,0,0,0.6);';
      
      // Header
      var hdr = document.createElement('div');
      hdr.style.cssText = 
        'display:flex;justify-content:space-between;align-items:center;' +
        'padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.04);' +
        'cursor:grab;';
      hdr.innerHTML = 
        '<span style="color:#d4af37;font-size:12px;font-weight:600;">★ WISHLIST <span id="wl-count" style="color:#555;font-size:9px;">0 pending</span></span>' +
        '<span style="display:flex;gap:6px;">' +
        '<button id="wl-dispatch-btn" style="background:rgba(212,175,55,0.15);border:1px solid rgba(212,175,55,0.3);color:#d4af37;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:9px;font-family:monospace;">DISPATCH ALL</button>' +
        '<button id="wl-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:14px;font-family:monospace;">×</button>' +
        '</span>';
      
      // List container
      var list = document.createElement('div');
      list.id = 'wl-list';
      list.style.cssText = 
        'max-height:280px;overflow-y:auto;padding:4px 0;' +
        'scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.06) transparent;';
      
      // Footer
      var footer = document.createElement('div');
      footer.style.cssText = 
        'border-top:1px solid rgba(255,255,255,0.04);padding:6px 12px;' +
        'display:flex;justify-content:space-between;align-items:center;';
      footer.innerHTML = 
        '<span style="color:#555;font-size:8px;">sovrians-box · X2 pipeline</span>' +
        '<span id="wl-total-dispatched" style="color:#55bb77;font-size:8px;">0 manifested</span>';
      
      panel.appendChild(hdr);
      panel.appendChild(list);
      panel.appendChild(footer);
      document.body.appendChild(panel);
      
      // Events
      document.getElementById('wl-dispatch-btn').onclick = function() { WS.dispatchAll(); };
      document.getElementById('wl-close-btn').onclick = function() { panel.style.display = 'none'; };
      
      // Draggable header
      var dragging = false, dx = 0, dy = 0;
      hdr.onmousedown = function(e) {
        dragging = true;
        dx = e.clientX - panel.offsetLeft;
        dy = e.clientY - panel.offsetTop;
        hdr.style.cursor = 'grabbing';
      };
      document.addEventListener('mousemove', function(e) {
        if (!dragging) return;
        panel.style.left = (e.clientX - dx) + 'px';
        panel.style.top = (e.clientY - dy) + 'px';
        panel.style.right = 'auto';
        panel.style.bottom = 'auto';
      });
      document.addEventListener('mouseup', function() {
        dragging = false;
        hdr.style.cursor = 'grab';
      });
      
      WS._panel = panel;
    },

    // ── RENDER WISHES IN PANEL ──
    _renderPanel: function() {
      var list = document.getElementById('wl-list');
      var countEl = document.getElementById('wl-count');
      var totalEl = document.getElementById('wl-total-dispatched');
      if (!list) return;
      
      var pending = WS._pending.filter(function(w) { return w.status === 'pending'; });
      var dispatched = WS._pending.filter(function(w) { return w.status === 'dispatched'; });
      
      countEl.textContent = pending.length + ' pending';
      totalEl.textContent = dispatched.length + ' manifested';
      
      if (WS._pending.length === 0) {
        list.innerHTML = '<div style="color:#555;text-align:center;padding:16px;font-size:10px;">No wishes yet.<br>Click ★ on any panel to start.</div>';
        return;
      }
      
      var html = '';
      WS._pending.slice().reverse().forEach(function(w) {
        var starColor = w.priority >= 5 ? '#ff6666' : w.priority >= 4 ? '#d4af37' : '#55bb77';
        var stars = '';
        for (var i = 0; i < w.priority; i++) stars += '★';
        var statusColor = w.status === 'pending' ? '#88aacc' : '#55bb77';
        html += '<div style="padding:6px 12px;border-bottom:1px solid rgba(255,255,255,0.02);display:flex;align-items:flex-start;gap:6px;">' +
          '<span style="color:' + starColor + ';font-size:11px;flex-shrink:0;">' + stars + '</span>' +
          '<div style="flex:1;min-width:0;">' +
          '<div style="color:#f7f8f8;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + (w.title || w.description) + '</div>' +
          '<div style="color:#555;font-size:8px;">[' + w.source + '] · ' + (w.description ? w.description.slice(0, 40) : '') + '</div>' +
          '</div>' +
          '<span style="color:' + statusColor + ';font-size:8px;flex-shrink:0;margin-top:2px;">' + w.status + '</span>' +
          '</div>';
      });
      list.innerHTML = html;
    },

    // ── FLASH FEEDBACK ──
    _flashStar: function() {
      var star = document.createElement('div');
      star.textContent = '★';
      star.style.cssText = 
        'position:fixed;bottom:140px;right:20px;font-size:28px;color:#d4af37;' +
        'pointer-events:none;z-index:99999;animation:sovStarPop 0.8s ease forwards;';
      document.body.appendChild(star);
      setTimeout(function() { star.remove(); }, 900);
    },

    // ── WIRE EXISTING ★ BUTTONS ──
    _wireStars: function() {
      // Patch JellyPanel.showWishlistModal to also open our panel
      if (window.JellyPanel && window.JellyPanel.showWishlistModal) {
        var origModal = window.JellyPanel.showWishlistModal;
        window.JellyPanel.showWishlistModal = function() {
          origModal.call(window.JellyPanel);
          if (WS._panel) WS._panel.style.display = 'block';
          WS._renderPanel();
        };
      }

      // Patch jelly-outliner wishlist function
      if (window.JellyOutliner && window.JellyOutliner.getWishlist) {
        var origGet = window.JellyOutliner.getWishlist;
        window.JellyOutliner.getWishlist = function() {
          return origGet.call(window.JellyOutliner);
        };
      }

      // Intercept outliner ★ clicks to also submit to pipeline
      // We do this by wrapping the onclick on existing buttons
      setTimeout(function() {
        document.querySelectorAll('.jelly-wish-btn').forEach(function(btn) {
          if (!btn._x2wired) {
            btn._x2wired = true;
            var origClick = btn.onclick;
            btn.onclick = function(e) {
              if (origClick) origClick.call(this, e);
              // Submit to pipeline
              var panelId = this.closest('[data-panel-id]') ? this.closest('[data-panel-id]').dataset.panelId : 'unknown';
              WS.submit(panelId, 'Panel flagged for upgrade', '★ wish from ' + panelId, 3);
              if (WS._panel) { WS._panel.style.display = 'block'; WS._renderPanel(); }
            };
          }
        });
      }, 2000);
    },

    // ── TOGGLE PANEL ──
    toggle: function() {
      if (!WS._panel) WS._buildPanel();
      WS._renderPanel();
      WS._panel.style.display = WS._panel.style.display === 'none' ? 'block' : 'none';
    }
  };

  // Auto-init on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(WS.init, 3000); });
  } else {
    setTimeout(WS.init, 2000);
  }

  // Expose globally
  window.submitWish = function(source, title, description, priority) {
    return WS.submit(source, title, description, priority);
  };
  window.toggleWishlist = function() { WS.toggle(); };

  // Add global ★ keyboard shortcut: Ctrl+Shift+W
  document.addEventListener('keydown', function(e) {
    if (e.ctrlKey && e.shiftKey && e.key === 'W') {
      e.preventDefault();
      WS.toggle();
    }
  });

  // Inject CSS animation
  var style = document.createElement('style');
  style.textContent = '@keyframes sovStarPop{0%{opacity:0;transform:scale(0.5) translateY(10px);}50%{opacity:1;transform:scale(1.5) translateY(-20px);}100%{opacity:0;transform:scale(1) translateY(-40px);}}';
  document.head.appendChild(style);
  
  console.log('[X2] WishlistPipeline module loaded');
})();
