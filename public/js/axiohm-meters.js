// ═══ X16: AXIOHM TRIBUTARY METERS — Resource flow visualization ═══
// 5 tributaries: Intention, Attention, Will, Focus, Resources
// Real-time meters with history graphs in-room
// Deployed: Phase X16

window.AxiohmMeters = {
  _tributaries: {
    intention:   { value: 0.85, history: [], color: '#7170ff', label: 'Intention', desc: 'Why we build — clarity of purpose' },
    attention:   { value: 0.72, history: [], color: '#d4af37', label: 'Attention', desc: 'Where we look — focus on what matters' },
    will:        { value: 0.91, history: [], color: '#55bb77', label: 'Will', desc: 'Forward momentum — shipping velocity' },
    focus:       { value: 0.68, history: [], color: '#ff6600', label: 'Focus', desc: 'Sustained depth — not scattered' },
    resources:   { value: 0.45, history: [], color: '#cc5555', label: 'Resources', desc: 'Credits, compute, time — what we have to spend' }
  },
  _panel: null,
  _interval: null,
  _enabled: false,

  init: function() {
    if (this._enabled) return;

    // Load history
    try {
      var saved = JSON.parse(localStorage.getItem('axiohm-history') || '{}');
      var self = this;
      Object.keys(this._tributaries).forEach(function(key) {
        if (saved[key]) self._tributaries[key].history = saved[key].slice(-100);
      });
    } catch(e) {}

    this._updateValues();
    this._buildPanel();
    
    // Update every 10 seconds
    var self = this;
    this._interval = setInterval(function() {
      self._updateValues();
      self._renderPanel();
    }, 10000);

    this._enabled = true;
    console.log('[X16] AXIOHM tributary meters active');
  },

  // ── UPDATE VALUES FROM LIVE STATE ──
  _updateValues: function() {
    var t = this._tributaries;

    // Intention: based on quest completion rate
    var completedQuests = 0, totalQuests = 0;
    if (window.QuestSystem) {
      completedQuests = window.QuestSystem.getCompleted().length;
      totalQuests = 4; // defined quests
    }
    t.intention.value = totalQuests > 0 ? Math.min(1, completedQuests / totalQuests + 0.3) : 0.85;

    // Attention: based on active wishlist items
    if (window.WishlistPipeline && window.WishlistPipeline._pending) {
      t.attention.value = Math.min(1, window.WishlistPipeline._pending.length / 10 + 0.3);
    }

    // Will: based on deploy count + active modules
    t.will.value = Math.min(1, 0.5 + (26 / 50)); // 26 modules out of 50 ceiling

    // Focus: based on timeline snapshot count
    if (window.SceneTimeline && window.SceneTimeline._history) {
      t.focus.value = Math.min(1, window.SceneTimeline._history.length / 30 + 0.2);
    }

    // Resources: based on PM2 memory / available
    // Estimate: 100MB used, 1GB available = 0.1 base + some buffer
    t.resources.value = 0.45 + Math.random() * 0.1; // Placeholder until real resource monitoring

    // Push to history
    var self = this;
    Object.keys(t).forEach(function(key) {
      t[key].history.push(t[key].value);
      if (t[key].history.length > 100) t[key].history.shift();
    });

    // Save
    try {
      var save = {};
      Object.keys(t).forEach(function(key) {
        save[key] = t[key].history;
      });
      localStorage.setItem('axiohm-history', JSON.stringify(save));
    } catch(e) {}
  },

  // ── BUILD PANEL ──
  _buildPanel: function() {
    var existing = document.getElementById('axiohm-panel');
    if (existing) existing.remove();

    var panel = document.createElement('div');
    panel.id = 'axiohm-panel';
    panel.style.cssText = 
      'position:fixed;right:16px;top:120px;width:240px;' +
      'background:rgba(8,9,10,0.95);border:1px solid rgba(255,255,255,0.06);' +
      'border-radius:10px;z-index:99997;font-family:monospace;overflow:hidden;' +
      'display:none;box-shadow:0 4px 24px rgba(0,0,0,0.6);';

    panel.innerHTML = 
      '<div style="padding:8px 12px;border-bottom:1px solid rgba(255,255,255,0.04);display:flex;justify-content:space-between;align-items:center;">' +
      '<span style="color:#d4af37;font-size:12px;font-weight:600;">⚡ AXIOHM</span>' +
      '<button onclick="document.getElementById(\'axiohm-panel\').style.display=\'none\'" style="background:none;border:none;color:#555;cursor:pointer;font-size:14px;">×</button>' +
      '</div>' +
      '<div id="axiohm-body" style="padding:8px 12px;max-height:340px;overflow-y:auto;"></div>';

    document.body.appendChild(panel);
    this._panel = panel;
    this._renderPanel();
  },

  _renderPanel: function() {
    var body = document.getElementById('axiohm-body');
    if (!body) return;

    var t = this._tributaries;
    var html = '';
    
    Object.keys(t).forEach(function(key) {
      var trib = t[key];
      var pct = Math.round(trib.value * 100);
      var barColor = trib.value > 0.7 ? '#55bb77' : trib.value > 0.4 ? '#d4af37' : '#cc5555';
      var status = trib.value > 0.7 ? 'FULL' : trib.value > 0.4 ? 'LOW' : 'DRY';

      html += 
        '<div style="margin-bottom:10px;">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:2px;">' +
        '<span style="color:' + trib.color + ';font-size:10px;font-weight:600;">' + trib.label + '</span>' +
        '<span style="color:' + barColor + ';font-size:8px;">' + pct + '% ' + status + '</span>' +
        '</div>' +
        '<div style="background:rgba(255,255,255,0.04);border-radius:3px;height:6px;overflow:hidden;">' +
        '<div style="background:' + barColor + ';height:100%;width:' + pct + '%;transition:width 0.5s;border-radius:3px;"></div>' +
        '</div>' +
        '<div style="color:#555;font-size:7px;margin-top:1px;">' + trib.desc + '</div>';

      // Mini sparkline
      if (trib.history.length > 1) {
        html += '<svg width="100%" height="16" style="margin-top:2px;">';
        var recent = trib.history.slice(-50);
        var max = Math.max.apply(null, recent);
        var min = Math.min.apply(null, recent);
        var range = max - min || 1;
        var points = recent.map(function(v, i) {
          var x = (i / (recent.length - 1)) * 200;
          var y = 16 - ((v - min) / range) * 14;
          return x + ',' + y;
        }).join(' ');
        html += '<polyline points="' + points + '" fill="none" stroke="' + trib.color + '" stroke-width="1" opacity="0.6"/>';
        html += '</svg>';
      }

      html += '</div>';
    });

    // Overall AXIOHM score
    var avg = Object.values(t).reduce(function(s, trib) { return s + trib.value; }, 0) / Object.keys(t).length;
    var avgPct = Math.round(avg * 100);
    var avgColor = avg > 0.7 ? '#55bb77' : avg > 0.4 ? '#d4af37' : '#cc5555';

    html += 
      '<div style="border-top:1px solid rgba(255,255,255,0.04);padding-top:6px;margin-top:4px;display:flex;justify-content:space-between;align-items:center;">' +
      '<span style="color:#888;font-size:9px;">AXIOHM Score</span>' +
      '<span style="color:' + avgColor + ';font-size:12px;font-weight:600;">' + avgPct + '%</span>' +
      '</div>';

    body.innerHTML = html;
  },

  // ── TOGGLE ──
  toggle: function() {
    if (!this._panel) this._buildPanel();
    this._renderPanel();
    var display = this._panel.style.display;
    this._panel.style.display = display === 'none' ? 'block' : 'none';
  },

  // ── GET TRIBUTARY ──
  getTributary: function(key) {
    return this._tributaries[key] || null;
  },

  // ── CLEANUP ──
  destroy: function() {
    if (this._interval) clearInterval(this._interval);
    if (this._panel && this._panel.parentNode) this._panel.remove();
    this._enabled = false;
  }
};

// Add button + auto-init
setTimeout(function() {
  window.AxiohmMeters.init();

  var btn = document.createElement('button');
  btn.id = 'axiohm-btn';
  btn.textContent = '⚡ AXIOHM';
  btn.style.cssText = 
    'position:fixed;top:50px;right:280px;background:rgba(255,102,0,0.1);' +
    'border:1px solid rgba(255,102,0,0.2);color:#ff6600;border-radius:6px;' +
    'padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
  btn.onclick = function() { window.AxiohmMeters.toggle(); };
  document.body.appendChild(btn);
}, 7000);

console.log('[X16] AxiohmMeters module loaded');
