// ═══ HISTORY TAB — Ctrl+Z undo/redo with action log ═══
// Enhances existing SceneTimeline (X13) with visible history panel
// Auto-snapshot on edits. Toast on undo/redo.

(function() {
  'use strict';

  var _historyPanel = null, _historyOpen = false;
  var _actionLog = [];
  var _lastAction = null;
  var _toastTimer = null;

  // ═══════════════════════════════════════════
  //  INIT — hooks into existing timeline
  // ═══════════════════════════════════════════
  function init() {
    // Hook into existing SceneTimeline
    if (window.SceneTimeline) {
      // Wrap snapshot to also log action
      var origSnapshot = window.SceneTimeline.snapshot;
      window.SceneTimeline.snapshot = function(label) {
        var result = origSnapshot.call(window.SceneTimeline, label);
        addAction(label || 'Snapshot', 'snapshot');
        return result;
      };

      // Wrap undo
      var origUndo = window.SceneTimeline.undo;
      window.SceneTimeline.undo = function() {
        var result = origUndo.call(window.SceneTimeline);
        if (result) {
          addAction('Undo', 'undo');
          showUndoToast('Undo');
        }
        return result;
      };

      // Wrap redo
      var origRedo = window.SceneTimeline.redo;
      window.SceneTimeline.redo = function() {
        var result = origRedo.call(window.SceneTimeline);
        if (result) {
          addAction('Redo', 'redo');
          showUndoToast('Redo');
        }
        return result;
      };
    }

    // Hook into object transforms (Forge tools)
    hookEditTools();

    buildHistoryPanel();
    addHistoryButton();
    
    console.log('[History] Enhanced undo/redo with action log');
  }

  // ═══════════════════════════════════════════
  //  ACTION LOG
  // ═══════════════════════════════════════════
  function addAction(label, type) {
    _lastAction = {
      id: Date.now(),
      label: label,
      type: type || 'edit',
      time: new Date().toLocaleTimeString(),
      index: window.SceneTimeline ? window.SceneTimeline._currentIndex : 0
    };
    _actionLog.push(_lastAction);
    if (_actionLog.length > 50) _actionLog.shift();
    
    try { localStorage.setItem('scape-action-log', JSON.stringify(_actionLog)); } catch(e) {}
    
    if (_historyOpen) renderHistoryPanel();
  }

  // ═══════════════════════════════════════════
  //  UNDO TOAST
  // ═══════════════════════════════════════════
  function showUndoToast(text) {
    var existing = document.getElementById('undo-toast');
    if (existing) existing.remove();
    if (_toastTimer) clearTimeout(_toastTimer);

    var toast = document.createElement('div');
    toast.id = 'undo-toast';
    toast.style.cssText = 
      'position:fixed;bottom:100px;left:50%;transform:translateX(-50%);' +
      'background:rgba(5,5,10,0.95);border:1px solid rgba(113,112,255,0.3);border-radius:8px;' +
      'padding:6px 16px;color:#7170ff;font-size:11px;font-family:monospace;z-index:99999;' +
      'pointer-events:none;animation:undoToastIn 0.2s ease;';
    toast.textContent = '⏪ ' + text + ' — Ctrl+Z to undo, Ctrl+Y to redo';
    document.body.appendChild(toast);
    
    _toastTimer = setTimeout(function() {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.3s';
      setTimeout(function() { if (toast.parentNode) toast.remove(); }, 300);
    }, 2000);
  }

  // ═══════════════════════════════════════════
  //  HOOK EDIT TOOLS — auto-snapshot
  // ═══════════════════════════════════════════
  function hookEditTools() {
    // Watch for transform changes via Forge tools
    var lastSnap = 0;
    setInterval(function() {
      if (typeof builderScene === 'undefined' || !builderScene) return;
      
      // Detect if any object has moved since last check
      var changed = false;
      builderScene.traverse(function(o) {
        if (o._lastPos && (Math.abs(o.position.x - o._lastPos.x) > 0.01 || 
                           Math.abs(o.position.y - o._lastPos.y) > 0.01 ||
                           Math.abs(o.position.z - o._lastPos.z) > 0.01)) {
          changed = true;
        }
        o._lastPos = o.position.clone();
      });

      if (changed && Date.now() - lastSnap > 3000 && window.SceneTimeline) {
        lastSnap = Date.now();
        window.SceneTimeline.snapshot('Auto-edit');
      }
    }, 2000);
  }

  // ═══════════════════════════════════════════
  //  HISTORY PANEL
  // ═══════════════════════════════════════════
  function buildHistoryPanel() {
    if (document.getElementById('history-panel')) return;

    var panel = document.createElement('div');
    panel.id = 'history-panel';
    panel.className = 'scape-ui';
    panel.style.cssText = 
      'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:280px;max-height:400px;' +
      'background:rgba(5,5,10,0.97);border:1px solid rgba(113,112,255,0.2);z-index:99995;font-family:monospace;' +
      'display:none;flex-direction:column;overflow:hidden;box-shadow:0 4px 32px rgba(0,0,0,0.8);';

    panel.innerHTML = 
      '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid rgba(255,255,255,0.06);cursor:grab;" data-drag-handle="true">' +
      '<span style="color:#7170ff;font-size:13px;font-weight:600;">📋 HISTORY <span id="hist-count" style="color:#555;font-size:9px;"></span></span>' +
      '<div style="display:flex;gap:4px;">' +
      '<button class="scape-btn" onclick="window.SceneTimeline&&window.SceneTimeline.undo()" style="font-size:7px;padding:3px 6px;" title="Ctrl+Z">⏪ Undo</button>' +
      '<button class="scape-btn" onclick="window.SceneTimeline&&window.SceneTimeline.redo()" style="font-size:7px;padding:3px 6px;" title="Ctrl+Y">⏩ Redo</button>' +
      '<button id="hist-snap-btn" class="scape-btn green" style="font-size:7px;padding:3px 6px;" title="Take snapshot">📸 Snap</button>' +
      '<button id="hist-close-btn" style="background:none;border:none;color:#555;cursor:pointer;font-size:16px;">×</button>' +
      '</div></div>' +
      '<div id="hist-body" class="scape-scroll" style="flex:1;overflow-y:auto;padding:6px 10px;"></div>';

    document.body.appendChild(panel);
    _historyPanel = panel;

    document.getElementById('hist-close-btn').onclick = function() { _historyOpen = false; panel.style.display = 'none'; };
    document.getElementById('hist-snap-btn').onclick = function() { if(window.SceneTimeline)window.SceneTimeline.snapshot('Manual snapshot');renderHistoryPanel(); };
  }

  function toggleHistory() {
    if (!_historyPanel) buildHistoryPanel();
    _historyOpen = !_historyOpen;
    _historyPanel.style.display = _historyOpen ? 'flex' : 'none';
    if (_historyOpen) renderHistoryPanel();
  }

  function renderHistoryPanel() {
    var body = document.getElementById('hist-body');
    var countEl = document.getElementById('hist-count');
    if (!body) return;

    var currentIdx = window.SceneTimeline ? window.SceneTimeline._currentIndex : 0;
    var total = window.SceneTimeline ? window.SceneTimeline._history.length : 0;
    countEl.textContent = '(' + currentIdx + '/' + total + ')';

    if (_actionLog.length === 0) {
      body.innerHTML = '<div style="color:#555;text-align:center;padding:20px;font-size:9px;">No history yet.<br>Edits are automatically tracked.</div>';
      return;
    }

    var html = '';
    _actionLog.slice().reverse().forEach(function(action, i) {
      var color = action.type === 'undo' ? '#cc5555' : action.type === 'redo' ? '#55bb77' : '#7170ff';
      var icon = action.type === 'undo' ? '⏪' : action.type === 'redo' ? '⏩' : action.type === 'snapshot' ? '📸' : '✏️';
      var isCurrent = Math.abs(action.index - currentIdx) < 2;
      
      html += '<div style="display:flex;align-items:center;gap:6px;padding:4px 0;border-bottom:1px solid rgba(255,255,255,0.02);' + 
        (isCurrent ? 'background:rgba(113,112,255,0.05);border-radius:3px;' : '') + '">' +
        '<span style="color:' + color + ';font-size:10px;flex-shrink:0;">' + icon + '</span>' +
        '<span style="color:#ccc;font-size:9px;flex:1;">' + action.label + '</span>' +
        '<span style="color:#555;font-size:7px;flex-shrink:0;">' + action.time + '</span>' +
        '</div>';
    });

    body.innerHTML = html;
  }

  // ═══════════════════════════════════════════
  //  HISTORY BUTTON
  // ═══════════════════════════════════════════
  function addHistoryButton() {
    if (document.getElementById('history-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'history-btn';
    btn.textContent = '📋 History';
    btn.title = 'Edit history — Ctrl+Z undo, Ctrl+Y redo';
    btn.style.cssText = 
      'position:fixed;top:170px;right:235px;background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = toggleHistory;
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  KEYBOARD — Ctrl+Z / Ctrl+Y with toast
  // ═══════════════════════════════════════════
  document.addEventListener('keydown', function(e) {
    if (e.target.closest('input,textarea,[contenteditable]')) return;
    
    if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
      e.preventDefault();
      if (window.SceneTimeline && window.SceneTimeline.undo()) {
        showUndoToast('Undo');
        if (_historyOpen) renderHistoryPanel();
      }
    }
    if ((e.ctrlKey && e.key === 'y') || (e.ctrlKey && e.shiftKey && e.key === 'z')) {
      e.preventDefault();
      if (window.SceneTimeline && window.SceneTimeline.redo()) {
        showUndoToast('Redo');
        if (_historyOpen) renderHistoryPanel();
      }
    }
  });

  // ═══════════════════════════════════════════
  //  CSS
  // ═══════════════════════════════════════════
  if (!document.getElementById('undo-toast-css')) {
    var css = document.createElement('style');
    css.id = 'undo-toast-css';
    css.textContent = '@keyframes undoToastIn { from{opacity:0;transform:translate(-50%,10px)} to{opacity:1;transform:translate(-50%,0)} }';
    document.head.appendChild(css);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  // Load previous action log
  try {
    _actionLog = JSON.parse(localStorage.getItem('scape-action-log') || '[]');
  } catch(e) { _actionLog = []; }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(init, 4000); });
  } else {
    setTimeout(init, 3000);
  }

  console.log('[History] Enhanced undo/redo + history panel loaded');
})();
