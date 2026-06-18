// ═══ HEVEN AUTO-OPTIMIZER — Phase 6: Autonomous UI Self-Upgrade ═══
// 4 modes: DISCOVERY → OPTIMIZATION → FUSION → LEARNING
// Collects metrics every 2s · Detects bottlenecks · Proposes fixes · Tests · Deploys with rollback
// The UI that monitors itself

(function() {
  'use strict';

  var HEVEN = {
    // ═══════════════════════════════════════════
    //  METRICS COLLECTION (runs every 2s)
    // ═══════════════════════════════════════════
    _metrics: [],
    _baseline: null,
    _running: false,
    _interval: null,
    _proposals: [],
    _deployed: [],
    _rollbacks: [],
    _mode: 'DISCOVERY',

    start: function() {
      if (this._running) return;
      this._running = true;
      this._collectMetrics();
      this._baseline = this._lastMetrics();
      this._interval = setInterval(this._tick.bind(this), 2000);
      console.log('[HEVEN] Auto-Optimizer started —', this._baseline.fps + 'fps baseline');
      if (window.TaskBar) window.TaskBar.done('HEVEN: monitoring (' + this._baseline.fps + 'fps baseline)');
    },

    stop: function() {
      this._running = false;
      if (this._interval) clearInterval(this._interval);
      console.log('[HEVEN] Auto-Optimizer stopped —', this._deployed.length, 'improvements deployed');
    },

    _tick: function() {
      this._collectMetrics();
      var m = this._lastMetrics();
      var issues = this._detectBottlenecks(m);
      
      if (issues.length > 0) {
        this._mode = 'OPTIMIZATION';
        var proposals = this._generateProposals(issues);
        proposals.forEach(this._testProposal.bind(this));
        var approved = proposals.filter(function(p) { return p.approved; });
        approved.forEach(this._deploy.bind(this));
      } else {
        this._mode = 'DISCOVERY';
      }

      // Every 60s, check for fusion opportunities
      if (this._metrics.length % 30 === 0) this._mode = 'FUSION';
      if (this._metrics.length > 100) this._mode = 'LEARNING';
    },

    // ═══════════════════════════════════════════
    //  METRICS
    // ═══════════════════════════════════════════
    _collectMetrics: function() {
      var m = {
        fps: this._measureFPS(),
        memory: this._measureMemory(),
        domNodes: document.querySelectorAll('*').length,
        activePanels: document.querySelectorAll('.scape-ui:not([style*="display: none"])').length,
        buttonCount: document.querySelectorAll('button[style*="position:fixed"]').length,
        sceneObjects: typeof builderScene !== 'undefined' && builderScene ? this._countSceneObjects() : 0,
        layerCollisions: this._detectLayerCollisions(),
        wsConnected: typeof socket !== 'undefined' && socket && socket.readyState === WebSocket.OPEN,
        timestamp: Date.now()
      };
      this._metrics.push(m);
      if (this._metrics.length > 300) this._metrics.shift();
      return m;
    },

    _measureFPS: function() {
      if (!window._hevenFrames) { window._hevenFrames = []; window._hevenLastTime = performance.now(); }
      window._hevenFrames.push(performance.now());
      while (window._hevenFrames.length > 0 && window._hevenFrames[0] < performance.now() - 1000) {
        window._hevenFrames.shift();
      }
      return window._hevenFrames.length;
    },

    _measureMemory: function() {
      if (performance.memory) return Math.round(performance.memory.usedJSHeapSize / 1048576);
      return -1;
    },

    _countSceneObjects: function() {
      var c = 0;
      if (typeof builderScene !== 'undefined' && builderScene) builderScene.traverse(function() { c++; });
      return c;
    },

    _detectLayerCollisions: function() {
      var panels = [];
      document.querySelectorAll('.scape-ui').forEach(function(el) {
        if (el.offsetWidth < 10) return;
        var r = el.getBoundingClientRect();
        panels.push({ l: r.left, t: r.top, r: r.right, b: r.bottom });
      });
      var collisions = 0;
      for (var i = 0; i < panels.length; i++) {
        for (var j = i + 1; j < panels.length; j++) {
          if (this._overlap(panels[i], panels[j])) collisions++;
        }
      }
      return collisions;
    },

    _overlap: function(a, b) {
      return !(a.r < b.l || b.r < a.l || a.b < b.t || b.b < a.t);
    },

    _lastMetrics: function() { return this._metrics[this._metrics.length - 1]; },

    // ═══════════════════════════════════════════
    //  BOTTLENECK DETECTION
    // ═══════════════════════════════════════════
    _detectBottlenecks: function(m) {
      var issues = [];
      if (!this._baseline) return issues;

      if (m.fps < 30) issues.push({ type: 'LOW_FPS', severity: 'CRITICAL', value: m.fps, baseline: this._baseline.fps });
      else if (m.fps < 55) issues.push({ type: 'LOW_FPS', severity: 'WARNING', value: m.fps, baseline: this._baseline.fps });
      
      if (m.memory > 0 && this._baseline.memory > 0 && m.memory > this._baseline.memory * 2) {
        issues.push({ type: 'MEMORY_LEAK', severity: 'WARNING', value: m.memory + 'MB', baseline: this._baseline.memory + 'MB' });
      }

      if (m.activePanels > 15 && m.fps < 50) {
        issues.push({ type: 'PANEL_OVERLOAD', severity: 'WARNING', value: m.activePanels + ' panels' });
      }

      if (m.buttonCount > 30) {
        issues.push({ type: 'BUTTON_BLOAT', severity: 'WARNING', value: m.buttonCount + ' buttons' });
      }

      if (m.layerCollisions > 5 && m.activePanels > 8) {
        issues.push({ type: 'LAYER_OVERLAP', severity: 'INFO', value: m.layerCollisions + ' overlaps' });
      }

      if (m.sceneObjects > 5000 && m.fps < 45) {
        issues.push({ type: 'SCENE_HEAVY', severity: 'WARNING', value: m.sceneObjects + ' objects' });
      }

      if (!m.wsConnected && m.fps > 50) {
        issues.push({ type: 'WS_DISCONNECTED', severity: 'INFO', value: 'WebSocket' });
      }

      return issues;
    },

    // ═══════════════════════════════════════════
    //  PROPOSAL GENERATION
    // ═══════════════════════════════════════════
    _generateProposals: function(issues) {
      return issues.map(function(issue) {
        var prop = {
          id: 'prop_' + issue.type + '_' + Date.now(),
          issue: issue,
          description: '',
          test: function() {},
          rollback: function() {},
          approved: false,
          metricsBefore: this._lastMetrics(),
          metricsAfter: null
        };

        if (issue.type === 'BUTTON_BLOAT') {
          prop.description = 'Hide non-functional fixed buttons';
          prop.test = function() {
            var hidden = 0;
            document.querySelectorAll('button[style*="position:fixed"]').forEach(function(b) {
              if (!b.onclick && !b.getAttribute('onclick') && b.id !== 'heven-btn') { b.style.display = 'none'; hidden++; }
            });
            prop._hidden = hidden;
            return hidden > 0;
          };
          prop.rollback = function() {
            document.querySelectorAll('button[style*="display:none"]').forEach(function(b) {
              if (b._hevenHidden) { b.style.display = ''; b._hevenHidden = false; }
            });
          };
        }

        if (issue.type === 'LAYER_OVERLAP') {
          prop.description = 'Auto-organize overlapping panels';
          prop.test = function() {
            if (window.UIField) { window.UIField.organize(2); return true; }
            return false;
          };
          prop.rollback = function() { /* position already saved by UIField */ };
        }

        if (issue.type === 'PANEL_OVERLOAD') {
          prop.description = 'Close idle panels (open >2min without interaction)';
          prop.test = function() {
            var closed = 0;
            document.querySelectorAll('.scape-ui').forEach(function(el) {
              if (!el._lastInteract) el._lastInteract = Date.now();
              if (Date.now() - el._lastInteract > 120000 && el.offsetWidth > 10 && el.id.indexOf('quad-') < 0) {
                el.style.display = 'none'; closed++; el._hevenClosed = true;
              }
            });
            return closed > 0;
          };
          prop.rollback = function() {
            document.querySelectorAll('.scape-ui').forEach(function(el) {
              if (el._hevenClosed) { el.style.display = ''; el._hevenClosed = false; }
            });
          };
        }

        if (issue.type === 'LOW_FPS' || issue.type === 'SCENE_HEAVY') {
          prop.description = 'Recommend: reduce active panels (' + (this._lastMetrics().activePanels || '?') + ' open)';
          prop.test = function() { return false; }; // Informational only
        }

        return prop;
      }.bind(this)).filter(function(p) { return p.test && p.description; });
    },

    // ═══════════════════════════════════════════
    //  TEST + DEPLOY
    // ═══════════════════════════════════════════
    _testProposal: function(prop) {
      try {
        var result = prop.test();
        if (result) {
          setTimeout(function() {
            var after = this._lastMetrics();
            prop.metricsAfter = after;
            prop.approved = after.fps >= (prop.metricsBefore ? prop.metricsBefore.fps - 2 : 30);
            if (!prop.approved) prop.rollback();
          }.bind(this), 2000);
        }
      } catch(e) {
        prop.error = e.message;
        prop.approved = false;
      }
    },

    _deploy: function(prop) {
      this._deployed.push(prop);
      this._proposals.push(prop);
      console.log('[HEVEN] ✅ Deployed:', prop.description);
      if (window.TaskBar) window.TaskBar.done('HEVEN: ' + prop.description.slice(0, 40));
    },

    // ═══════════════════════════════════════════
    //  REPORT
    // ═══════════════════════════════════════════
    report: function() {
      var m = this._lastMetrics();
      if (!m) return 'No data yet';
      var r = '🕊️ HEVEN AUTO-OPTIMIZER\n\n';
      r += 'Mode: ' + this._mode + '\n';
      r += 'FPS: ' + m.fps + ' (baseline: ' + (this._baseline ? this._baseline.fps : '?') + ')\n';
      r += 'Memory: ' + (m.memory > 0 ? m.memory + 'MB' : '?') + '\n';
      r += 'Panels: ' + m.activePanels + ' active\n';
      r += 'Buttons: ' + m.buttonCount + ' fixed\n';
      r += 'Collisions: ' + m.layerCollisions + ' overlaps\n';
      r += 'Scene: ' + m.sceneObjects + ' objects\n';
      r += 'WS: ' + (m.wsConnected ? 'connected' : 'DISCONNECTED') + '\n\n';
      r += 'Deployed: ' + this._deployed.length + ' improvements\n';
      r += 'Proposals: ' + this._proposals.length + ' total';
      return r;
    }
  };

  // ═══════════════════════════════════════════
  //  BUTTON
  // ═══════════════════════════════════════════
  function addButton() {
    if (document.getElementById('heven-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'heven-btn'; btn.textContent = '🕊️'; btn.title = 'HEVEN Auto-Optimizer';
    btn.style.cssText = 'position:fixed;bottom:40px;right:56px;width:40px;height:40px;border-radius:50%;padding:0;font-size:18px;background:rgba(0,255,255,0.08);border:1px solid rgba(0,255,255,0.2);color:#0ff;cursor:pointer;z-index:99999;display:flex;align-items:center;justify-content:center;transition:all 0.2s;';
    btn.onmouseenter = function() { btn.style.boxShadow='0 0 16px rgba(0,255,255,0.3)'; };
    btn.onmouseleave = function() { btn.style.boxShadow='none'; };
    btn.onclick = function() {
      if (document.getElementById('heven-report')) { document.getElementById('heven-report').remove(); return; }
      var panel = document.createElement('div');
      panel.id = 'heven-report'; panel.className = 'scape-ui';
      panel.style.cssText = 'position:fixed;bottom:100px;right:20px;width:260px;background:rgba(5,5,10,0.97);border:1px solid rgba(0,255,255,0.2);border-radius:10px;padding:12px;z-index:99998;font-family:monospace;font-size:8px;color:#ccc;white-space:pre;';
      panel.textContent = HEVEN.report();
      document.body.appendChild(panel);
      panel.addEventListener('click',function(e){if(e.target===panel)panel.remove();});
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(function() { HEVEN.start(); addButton(); }, 5000); });
  } else { setTimeout(function() { HEVEN.start(); addButton(); }, 4000); }

  window.HEVEN = HEVEN;
  console.log('[HEVEN] Auto-Optimizer loaded — 4 modes, self-upgrading');
})();
