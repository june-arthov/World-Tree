// ═══ COMPOSABLE UI SYSTEM — Edit mode + hover highlights + wishlist stars ═══
// Dr XR approved: GPU-composited CSS transitions, zero main-thread cost
// Single stylesheet, body.edit-mode toggle, universal ★ buttons

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  SHARED STYLESHEET
  // ═══════════════════════════════════════════
  function injectStyles() {
    if (document.getElementById('scape-ui-css')) return;
    
    var css = document.createElement('style');
    css.id = 'scape-ui-css';
    css.textContent = `
      /* ═══ SCAPE COMPOSABLE UI ═══ */

      /* Base panel — all panels inherit */
      .scape-ui {
        border: 1px solid rgba(255,255,255,0.06);
        transition: border-color 0.15s ease, box-shadow 0.15s ease;
        border-radius: 8px;
      }
      .scape-ui:hover {
        border-color: rgba(113,112,255,0.25);
        box-shadow: 0 0 6px rgba(113,112,255,0.08);
      }

      /* Edit mode — all interactive elements glow */
      body.edit-mode .scape-ui { border-color: rgba(113,112,255,0.12); }
      body.edit-mode .scape-ui:hover {
        border-color: #7170ff;
        box-shadow: 0 0 12px rgba(113,112,255,0.25), 0 0 1px rgba(113,112,255,0.4);
      }

      /* Tabs */
      .scape-tab {
        border-bottom: 2px solid transparent;
        transition: border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
        padding: 4px 10px;
        font-size: 9px;
        cursor: pointer;
        color: #555;
        background: transparent;
        font-family: monospace;
      }
      .scape-tab:hover { border-bottom-color: rgba(113,112,255,0.5); color: #888; }
      .scape-tab.active {
        border-bottom-color: #7170ff;
        color: #7170ff;
        box-shadow: 0 1px 6px rgba(113,112,255,0.15);
      }

      /* Buttons */
      .scape-btn {
        outline: 1px solid transparent;
        outline-offset: 1px;
        transition: outline-color 0.15s ease, background 0.15s ease, color 0.15s ease;
        border: 1px solid rgba(255,255,255,0.06);
        background: rgba(255,255,255,0.03);
        color: #ccc;
        border-radius: 5px;
        padding: 4px 10px;
        cursor: pointer;
        font-size: 9px;
        font-family: monospace;
      }
      .scape-btn:hover { outline-color: rgba(113,112,255,0.5); background: rgba(113,112,255,0.08); color: #7170ff; }
      .scape-btn:active { outline-color: #7170ff; background: rgba(113,112,255,0.12); }
      body.edit-mode .scape-btn { outline-color: rgba(113,112,255,0.15); }
      body.edit-mode .scape-btn:hover { outline-color: #7170ff; box-shadow: 0 0 8px rgba(113,112,255,0.2); }

      /* Accent variants */
      .scape-btn.gold { outline-color: rgba(212,175,55,0.2); color: #d4af37; border-color: rgba(212,175,55,0.15); }
      .scape-btn.gold:hover { outline-color: rgba(212,175,55,0.6); background: rgba(212,175,55,0.08); }
      .scape-btn.green { outline-color: rgba(85,187,119,0.2); color: #55bb77; border-color: rgba(85,187,119,0.15); }
      .scape-btn.green:hover { outline-color: rgba(85,187,119,0.6); background: rgba(85,187,119,0.08); }
      .scape-btn.red { outline-color: rgba(204,85,85,0.2); color: #cc5555; border-color: rgba(204,85,85,0.15); }
      .scape-btn.red:hover { outline-color: rgba(204,85,85,0.6); background: rgba(204,85,85,0.08); }

      /* Wishlist star — universal */
      .scape-star {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 20px; height: 20px;
        font-size: 12px;
        color: #444;
        cursor: pointer;
        transition: all 0.2s ease;
        border-radius: 50%;
        background: transparent;
        border: none;
        font-family: monospace;
        flex-shrink: 0;
      }
      .scape-star:hover {
        color: #d4af37;
        text-shadow: 0 0 10px rgba(212,175,55,0.5);
        transform: scale(1.2);
      }
      .scape-star.wished {
        color: #d4af37;
        text-shadow: 0 0 6px rgba(212,175,55,0.3);
        animation: starPop 0.3s ease;
      }
      @keyframes starPop {
        0% { transform: scale(0.5); opacity: 0; }
        50% { transform: scale(1.4); }
        100% { transform: scale(1); opacity: 1; }
      }

      /* Input fields */
      .scape-input {
        background: rgba(255,255,255,0.03);
        border: 1px solid rgba(255,255,255,0.06);
        color: #ccc;
        border-radius: 4px;
        padding: 5px 8px;
        font-size: 9px;
        font-family: monospace;
        transition: border-color 0.15s;
        outline: none;
      }
      .scape-input:focus { border-color: rgba(113,112,255,0.5); box-shadow: 0 0 4px rgba(113,112,255,0.1); }

      /* Sliders */
      .scape-slider {
        -webkit-appearance: none;
        width: 100%;
        height: 4px;
        background: rgba(255,255,255,0.06);
        border-radius: 2px;
        outline: none;
      }
      .scape-slider::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 12px; height: 12px;
        border-radius: 50%;
        background: #7170ff;
        cursor: pointer;
        transition: box-shadow 0.15s;
      }
      .scape-slider::-webkit-slider-thumb:hover { box-shadow: 0 0 10px rgba(113,112,255,0.4); }

      /* Scrollbar */
      .scape-scroll {
        scrollbar-width: thin;
        scrollbar-color: rgba(255,255,255,0.04) transparent;
      }

      /* Edit mode toggle button */
      #edit-mode-toggle {
        position: fixed;
        top: 50px;
        right: 260px;
        z-index: 99996;
      }
      body.edit-mode #edit-mode-toggle {
        color: #7170ff !important;
        outline-color: #7170ff !important;
        background: rgba(113,112,255,0.12) !important;
      }

      /* Panel frame stroke on hover in edit mode */
      body.edit-mode #room-chat-v3,
      body.edit-mode #bot-props-panel,
      body.edit-mode #coms-panel,
      body.edit-mode #grants-panel,
      body.edit-mode #library-panel,
      body.edit-mode #task-status-bar,
      body.edit-mode #quest-log-panel,
      body.edit-mode #dreamseed-panel,
      body.edit-mode #axiohm-panel {
        box-shadow: 0 0 1px rgba(113,112,255,0.1);
        transition: box-shadow 0.2s ease, border-color 0.2s ease;
      }
      body.edit-mode #room-chat-v3:hover,
      body.edit-mode #bot-props-panel:hover,
      body.edit-mode #coms-panel:hover {
        box-shadow: 0 0 16px rgba(113,112,255,0.3), 0 0 2px rgba(113,112,255,0.5);
        border-color: rgba(113,112,255,0.4);
      }

      /* 3D hover highlight — reticle ring */
      body.edit-mode #gamepad-reticle {
        box-shadow: 0 0 8px rgba(113,112,255,0.6);
      }
    `;
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  EDIT MODE TOGGLE
  // ═══════════════════════════════════════════
  function addEditModeToggle() {
    if (document.getElementById('edit-mode-toggle')) return;
    
    var btn = document.createElement('button');
    btn.id = 'edit-mode-toggle';
    btn.className = 'scape-btn';
    btn.textContent = '✏️ Edit';
    btn.title = 'Toggle edit mode — shows hover highlights on all UI elements';
    btn.onclick = function() {
      document.body.classList.toggle('edit-mode');
      var editing = document.body.classList.contains('edit-mode');
      btn.textContent = editing ? '✏️ Editing' : '✏️ Edit';
      if (editing) {
        btn.style.color = '#7170ff';
        btn.style.outlineColor = '#7170ff';
        btn.style.background = 'rgba(113,112,255,0.12)';
      } else {
        btn.style.color = '#ccc';
        btn.style.outlineColor = 'transparent';
        btn.style.background = 'rgba(255,255,255,0.03)';
      }
      // Upgrade reticle visibility
      var reticle = document.getElementById('gamepad-reticle');
      if (reticle) reticle.style.display = editing ? 'block' : 'none';
      
      console.log('[UI] Edit mode:', editing ? 'ON' : 'OFF');
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  UNIVERSAL WISHLIST STAR INJECTOR
  // ═══════════════════════════════════════════
  function injectWishlistStars() {
    // Add ★ to all major panels
    var panels = [
      { selector: '#room-chat-v3 > div:first-child', label: 'Chat', id: 'chat' },
      { selector: '#task-status-bar', label: 'TaskBar', id: 'taskbar' },
      { selector: '#quest-log-panel > div:first-child', label: 'Quests', id: 'quests' },
      { selector: '#agent-terminal-panel > div:first-child', label: 'Terminal', id: 'terminal' },
      { selector: '#dreamseed-panel > div:first-child', label: 'Dreamseed', id: 'dreamseed' },
      { selector: '#axiohm-panel > div:first-child', label: 'AXIOHM', id: 'axiohm' },
    ];

    setTimeout(function() {
      panels.forEach(function(p) {
        var el = document.querySelector(p.selector);
        if (!el) return;
        if (el.querySelector('.scape-star')) return; // already has one
        
        var star = document.createElement('button');
        star.className = 'scape-star';
        star.textContent = '★';
        star.title = 'Add ' + p.label + ' to wishlist';
        star.onclick = function(e) {
          e.stopPropagation();
          star.classList.add('wished');
          setTimeout(function() { star.classList.remove('wished'); }, 600);
          if (window.submitWish) {
            window.submitWish(p.id, p.label + ' upgrade requested', '★ wish from ' + p.label + ' panel', 3);
          }
        };
        
        // Insert at end of header
        if (el.style.display === 'flex' || el.tagName === 'DIV') {
          el.appendChild(star);
        } else {
          el.parentNode.insertBefore(star, el.nextSibling);
        }
      });
    }, 3000);

    // Re-inject periodically for dynamically created panels
    setInterval(function() {
      panels.forEach(function(p) {
        var el = document.querySelector(p.selector);
        if (el && !el.querySelector('.scape-star')) {
          var star = document.createElement('button');
          star.className = 'scape-star';
          star.textContent = '★';
          star.onclick = function(e) {
            e.stopPropagation();
            star.classList.add('wished');
            setTimeout(function() { star.classList.remove('wished'); }, 600);
            if (window.submitWish) window.submitWish(p.id, p.label + ' upgrade', '★ wish', 3);
          };
          el.appendChild(star);
        }
      });
    }, 10000);
  }

  // ═══════════════════════════════════════════
  //  APPLY CSS CLASSES TO EXISTING PANELS
  // ═══════════════════════════════════════════
  function upgradeExistingPanels() {
    setTimeout(function() {
      // Add scape-ui class to all major panels
      [
        'room-chat-v3', 'bot-props-panel', 'coms-panel', 'grants-panel',
        'library-panel', 'task-status-bar', 'quest-log-panel',
        'dreamseed-panel', 'axiohm-panel', 'agent-terminal-panel',
        'bot-quick-settings', 'hud-player-list-panel', 'hud-leave-menu',
        'myscape-panel', 'token-modal', 'wishlist-pipeline-panel'
      ].forEach(function(id) {
        var el = document.getElementById(id);
        if (el && !el.classList.contains('scape-ui')) {
          el.classList.add('scape-ui');
        }
      });

      // Add scape-btn to existing buttons
      document.querySelectorAll('#room-hud-bar button, #rnd-toolbar button').forEach(function(btn) {
        if (!btn.classList.contains('scape-btn') && !btn.id.includes('hud-')) {
          btn.classList.add('scape-btn');
        }
      });

      // Add scape-tab to chat tabs
      document.querySelectorAll('#room-chat-v3 button[id^="tab-"]').forEach(function(tab) {
        if (!tab.classList.contains('scape-tab')) tab.classList.add('scape-tab');
      });
    }, 2000);
  }

  // ═══════════════════════════════════════════
  //  3D HOVER HIGHLIGHTS — emissive boost on hover
  // ═══════════════════════════════════════════
  function setup3DHover() {
    var _lastHovered3D = null;
    var _originalEmissive = {};

    document.addEventListener('mousemove', function(e) {
      if (!document.body.classList.contains('edit-mode')) {
        // Reset any highlighted 3D objects
        if (_lastHovered3D && _originalEmissive[_lastHovered3D.uuid]) {
          var orig = _originalEmissive[_lastHovered3D.uuid];
          _lastHovered3D.material.emissiveIntensity = orig;
          delete _originalEmissive[_lastHovered3D.uuid];
          _lastHovered3D = null;
        }
        return;
      }

      if (typeof builderScene === 'undefined' || !builderScene) return;
      var canvas = document.querySelector('canvas');
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1
      );
      var raycaster = new THREE.Raycaster();
      raycaster.setFromCamera(mouse, window.camera || window.builderCamera);
      var hits = raycaster.intersectObjects(builderScene.children, true);
      
      // Reset previous
      if (_lastHovered3D && _originalEmissive[_lastHovered3D.uuid]) {
        _lastHovered3D.material.emissiveIntensity = _originalEmissive[_lastHovered3D.uuid];
        delete _originalEmissive[_lastHovered3D.uuid];
        _lastHovered3D = null;
      }

      if (hits.length > 0) {
        var obj = hits[0].object;
        if (obj.material && obj.material.emissiveIntensity !== undefined && obj.name !== '__glass_sphere__') {
          _originalEmissive[obj.uuid] = obj.material.emissiveIntensity;
          obj.material.emissiveIntensity = Math.min(1, obj.material.emissiveIntensity + 0.3);
          _lastHovered3D = obj;
        }
        // For glass spheres, boost the ring instead
        if (obj.name === '__glass_sphere__' && obj.parent) {
          obj.parent.traverse(function(c) {
            if (c.name === '__orbit_ring__' && c.material && c.material.emissiveIntensity !== undefined) {
              _originalEmissive[c.uuid] = c.material.emissiveIntensity;
              c.material.emissiveIntensity = 0.9;
              _lastHovered3D = c;
              _originalEmissive[c.uuid] = 0.6; // reset value
            }
          });
        }
      }
    });
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  injectStyles();
  addEditModeToggle();
  upgradeExistingPanels();
  injectWishlistStars();
  setup3DHover();

  // Re-upgrade periodically
  setInterval(upgradeExistingPanels, 8000);

  console.log('[UI] Composable UI system loaded — edit mode + hover highlights + ★ stars');
})();
