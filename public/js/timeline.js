// ═══ X13: TIMELINE PANEL — scene state scrubbing + 30-version history ═══
// Deployed: Phase X13
// Ctrl+Z/Ctrl+Y undo/redo, visual timeline with thumbnails

window.SceneTimeline = {
  _history: [],
  _currentIndex: -1,
  _maxSnapshots: 30,
  _panel: null,
  _autoSnapshotInterval: null,
  _enabled: false,

  init: function() {
    if (this._enabled) return;
    
    // Load history from localStorage
    try {
      var saved = JSON.parse(localStorage.getItem('sovrians-timeline') || '[]');
      this._history = saved.slice(-this._maxSnapshots);
      this._currentIndex = this._history.length - 1;
    } catch(e) {
      this._history = [];
      this._currentIndex = -1;
    }

    this._buildPanel();
    this._startAutoSnapshot();
    this._setupKeyboard();

    // Take initial snapshot
    this.snapshot('Initial state');

    this._enabled = true;
    console.log('[X13] Timeline initialized — ' + this._history.length + ' snapshots');
  },

  // ── TAKE SNAPSHOT ──
  snapshot: function(label) {
    if (typeof builderScene === 'undefined' || !builderScene) return null;

    var snap = {
      id: 'snap-' + Date.now(),
      label: label || '',
      time: new Date().toISOString(),
      objects: [],
    };

    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      if (o.isMesh || o.isGroup || o.isLight) {
        snap.objects.push({
          uuid: o.uuid,
          name: o.name || '',
          type: o.type || (o.isMesh ? 'Mesh' : o.isLight ? 'Light' : 'Group'),
          position: { x: o.position.x, y: o.position.y, z: o.position.z },
          rotation: { x: o.rotation.x, y: o.rotation.y, z: o.rotation.z },
          scale: { x: o.scale.x, y: o.scale.y, z: o.scale.z },
          visible: o.visible,
          parent: o.parent ? o.parent.uuid : null
        });
      }
    });

    // Truncate forward history if we're not at the end
    if (this._currentIndex < this._history.length - 1) {
      this._history = this._history.slice(0, this._currentIndex + 1);
    }

    this._history.push(snap);
    if (this._history.length > this._maxSnapshots) {
      this._history.shift();
    }
    this._currentIndex = this._history.length - 1;

    this._save();
    this._renderPanel();
    
    return snap;
  },

  // ── UNDO ──
  undo: function() {
    if (this._currentIndex <= 0) {
      console.log('[X13] Nothing to undo');
      return false;
    }
    this._currentIndex--;
    this._restoreSnapshot(this._history[this._currentIndex]);
    this._save();
    this._renderPanel();
    console.log('[X13] Undo → snapshot ' + this._currentIndex);
    return true;
  },

  // ── REDO ──
  redo: function() {
    if (this._currentIndex >= this._history.length - 1) {
      console.log('[X13] Nothing to redo');
      return false;
    }
    this._currentIndex++;
    this._restoreSnapshot(this._history[this._currentIndex]);
    this._save();
    this._renderPanel();
    console.log('[X13] Redo → snapshot ' + this._currentIndex);
    return true;
  },

  // ── JUMP TO SNAPSHOT ──
  jumpTo: function(index) {
    if (index < 0 || index >= this._history.length) return false;
    this._currentIndex = index;
    this._restoreSnapshot(this._history[index]);
    this._save();
    this._renderPanel();
    console.log('[X13] Jumped to snapshot ' + index);
    return true;
  },

  // ── RESTORE SNAPSHOT ──
  _restoreSnapshot: function(snap) {
    if (!snap || typeof builderScene === 'undefined' || !builderScene) return;

    // Build lookup from snapshot
    var snapMap = {};
    snap.objects.forEach(function(o) {
      snapMap[o.uuid] = o;
    });

    // Restore each object
    builderScene.traverse(function(o) {
      if (o === builderScene) return;
      var data = snapMap[o.uuid];
      if (!data) return;
      
      o.position.set(data.position.x, data.position.y, data.position.z);
      o.rotation.set(data.rotation.x, data.rotation.y, data.rotation.z);
      o.scale.set(data.scale.x, data.scale.y, data.scale.z);
      o.visible = data.visible !== false;
    });

    // Show toast
    if (window.showSaveToast) {
      window.showSaveToast(snap.objects.length, 0, null, 0);
      var toast = document.getElementById('save-toast');
      if (toast) toast.innerHTML = '<span style="font-size:18px;">⏪</span> Timeline: <b>' + (snap.label || 'snapshot') + '</b> — ' + snap.objects.length + ' objects';
    }
  },

  // ── SAVE ──
  _save: function() {
    try {
      var data = this._history.map(function(s) {
        return { id: s.id, label: s.label, time: s.time, objectCount: s.objects.length };
      });
      localStorage.setItem('sovrians-timeline', JSON.stringify(data));
    } catch(e) {}
  },

  // ── AUTO-SNAPSHOT ──
  _startAutoSnapshot: function() {
    var self = this;
    this._autoSnapshotInterval = setInterval(function() {
      // Auto-snapshot every 2 minutes during edits
      if (self._detectChanges()) {
        self.snapshot('Auto ' + new Date().toLocaleTimeString());
      }
    }, 120000);
  },

  _detectChanges: function() {
    if (this._history.length === 0) return true;
    var last = this._history[this._history.length - 1];
    this._lastCount = this._lastCount || 0;
    
    // Count current objects
    var count = 0;
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.isMesh || o.isGroup || o.isLight) count++;
      });
    }
    
    var changed = count !== this._lastCount;
    this._lastCount = count;
    return changed;
  },

  // ── KEYBOARD SHORTCUTS ──
  _setupKeyboard: function() {
    var self = this;
    document.addEventListener('keydown', function(e) {
      if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        self.undo();
      }
      if (e.ctrlKey && e.key === 'y') {
        e.preventDefault();
        self.redo();
      }
      if (e.ctrlKey && e.shiftKey && e.key === 'Z') {
        e.preventDefault();
        self.redo();
      }
    });
  },

  // ── BUILD PANEL ──
  _buildPanel: function() {
    var existing = document.getElementById('timeline-panel');
    if (existing) existing.remove();

    var panel = document.createElement('div');
    panel.id = 'timeline-panel';
    panel.style.cssText = 
      'position:fixed;bottom:60px;left:16px;right:16px;height:80px;' +
      'background:rgba(8,9,10,0.95);border:1px solid rgba(255,255,255,0.06);' +
      'border-radius:10px;z-index:99997;font-family:monospace;overflow-x:auto;overflow-y:hidden;' +
      'display:none;white-space:nowrap;padding:8px 12px;' +
      'scrollbar-width:thin;scrollbar-color:rgba(255,255,255,0.06) transparent;';

    panel.innerHTML = 
      '<div style="display:flex;align-items:center;gap:6px;height:100%;">' +
      '<button onclick="window.SceneTimeline.undo()" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:10px;font-family:monospace;">⏪ Undo</button>' +
      '<button onclick="window.SceneTimeline.redo()" style="background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:10px;font-family:monospace;">⏩ Redo</button>' +
      '<span style="color:#555;">|</span>' +
      '<button onclick="window.SceneTimeline.snapshot()" style="background:rgba(113,112,255,0.1);border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:4px;padding:4px 8px;cursor:pointer;font-size:10px;font-family:monospace;">📸 Snap</button>' +
      '<div id="timeline-scrubber" style="flex:1;display:flex;gap:4px;overflow-x:auto;align-items:center;height:60px;">' +
      '</div>' +
      '<button id="timeline-close" style="background:none;border:none;color:#555;cursor:pointer;font-size:14px;">×</button>' +
      '</div>';

    document.body.appendChild(panel);

    document.getElementById('timeline-close').onclick = function() {
      panel.style.display = 'none';
    };
    
    this._panel = panel;
  },

  _renderPanel: function() {
    var scrubber = document.getElementById('timeline-scrubber');
    if (!scrubber) return;

    var html = '';
    var self = this;
    this._history.forEach(function(snap, i) {
      var isCurrent = i === self._currentIndex;
      var color = isCurrent ? '#7170ff' : '#555';
      var border = isCurrent ? '1px solid #7170ff' : '1px solid rgba(255,255,255,0.04)';
      
      html += '<div onclick="window.SceneTimeline.jumpTo(' + i + ')" ' +
        'style="flex-shrink:0;width:40px;height:50px;background:rgba(255,255,255,0.02);' +
        'border:' + border + ';border-radius:4px;cursor:pointer;display:flex;' +
        'flex-direction:column;align-items:center;justify-content:center;' +
        'font-size:8px;color:' + color + ';">' +
        '<span style="font-weight:600;font-size:9px;">' + (i + 1) + '</span>' +
        '<span style="font-size:7px;max-width:36px;overflow:hidden;text-overflow:ellipsis;">' + (snap.label || snap.id) + '</span>' +
        '<span style="font-size:6px;color:#444;">' + (snap.objectCount || '?') + ' objs</span>' +
        '</div>';
    });
    scrubber.innerHTML = html;
  },

  // ── TOGGLE PANEL ──
  toggle: function() {
    if (!this._panel) this._buildPanel();
    this._renderPanel();
    var display = this._panel.style.display;
    this._panel.style.display = display === 'none' ? 'block' : 'none';
  },

  // ── CLEANUP ──
  destroy: function() {
    if (this._autoSnapshotInterval) clearInterval(this._autoSnapshotInterval);
    if (this._panel && this._panel.parentNode) this._panel.remove();
    this._history = [];
    this._currentIndex = -1;
    this._enabled = false;
  }
};

// Add toggle button
setTimeout(function() {
  var btn = document.createElement('button');
  btn.id = 'timeline-toggle-btn';
  btn.textContent = '⏱ TIME';
  btn.style.cssText = 
    'position:fixed;top:50px;right:150px;background:rgba(113,112,255,0.1);' +
    'border:1px solid rgba(113,112,255,0.2);color:#7170ff;border-radius:6px;' +
    'padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
  btn.onclick = function() { window.SceneTimeline.toggle(); };
  document.body.appendChild(btn);

  window.SceneTimeline.init();
}, 5000);

console.log('[X13] SceneTimeline module loaded');
