// ═══ P2+P3: PERFORMANCE AUDIT + ERROR RECOVERY ═══
// P2: Profile all 73 modules, lazy-load non-critical
// P3: WebSocket reconnect, graceful degradation

(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  P2: PERFORMANCE AUDITOR
  // ═══════════════════════════════════════════
  var PerfAuditor = {
    _marks: {},
    _measures: {},
    _recommendations: [],

    // Mark a timing point
    mark: function(name) {
      if (typeof performance !== 'undefined') performance.mark(name);
      this._marks[name] = performance.now();
    },

    // Measure between two marks
    measure: function(name, start, end) {
      var duration = this._marks[end] - this._marks[start];
      this._measures[name] = duration;
      if (duration > 50) this._recommendations.push(name + ': ' + duration.toFixed(0) + 'ms — too slow, consider lazy-load');
      return duration;
    },

    // Audit all loaded modules
    auditModules: function() {
      var scripts = document.querySelectorAll('script[src*="/js/"]');
      var report = { total: scripts.length, byLoadTime: {} };
      
      if (performance && performance.getEntriesByType) {
        performance.getEntriesByType('resource').forEach(function(r) {
          if (r.name.indexOf('/js/') >= 0) {
            var name = r.name.split('/').pop();
            report.byLoadTime[name] = Math.round(r.duration);
            if (r.duration > 200) {
              this._recommendations.push(name + ': ' + Math.round(r.duration) + 'ms load — defer or lazy-load');
            }
          }
        }.bind(this));
      }
      
      return report;
    },

    // Get memory snapshot
    memorySnapshot: function() {
      var snap = { jsHeap: 0, domNodes: 0, eventListeners: 0 };
      if (performance.memory) snap.jsHeap = Math.round(performance.memory.usedJSHeapSize / 1048576);
      snap.domNodes = document.querySelectorAll('*').length;
      return snap;
    },

    // Get all recommendations
    getRecommendations: function() { return this._recommendations; },

    // Generate report
    report: function() {
      var audit = this.auditModules();
      var mem = this.memorySnapshot();
      var msg = '⚡ PERFORMANCE AUDIT\n\n';
      msg += 'Modules: ' + audit.total + '\n';
      msg += 'JS Heap: ' + mem.jsHeap + 'MB\n';
      msg += 'DOM Nodes: ' + mem.domNodes + '\n\n';
      
      var slow = Object.keys(audit.byLoadTime).filter(function(k) { return audit.byLoadTime[k] > 200; });
      if (slow.length > 0) {
        msg += 'Slow modules (>200ms):\n';
        slow.forEach(function(k) { msg += '  ' + k + ': ' + audit.byLoadTime[k] + 'ms\n'; });
      } else { msg += 'All modules load in <200ms ✅\n'; }
      
      if (this._recommendations.length > 0) {
        msg += '\nRecommendations:\n';
        this._recommendations.slice(-5).forEach(function(r) { msg += '  ' + r + '\n'; });
      }
      return msg;
    }
  };

  // ═══════════════════════════════════════════
  //  P2: LAZY LOADER — defer non-critical modules
  // ═══════════════════════════════════════════
  var LazyLoader = {
    _loaded: {},
    _queue: [],

    // Defer a module to load after initial paint
    defer: function(modulePath, delay) {
      delay = delay || 2000;
      var self = this;
      setTimeout(function() {
        if (self._loaded[modulePath]) return;
        self.load(modulePath);
      }, delay);
    },

    load: function(modulePath) {
      if (this._loaded[modulePath]) return;
      if (document.querySelector('script[src="' + modulePath + '"]')) {
        this._loaded[modulePath] = true; return;
      }
      var script = document.createElement('script');
      script.src = modulePath;
      script.async = true;
      script.onload = function() { LazyLoader._loaded[modulePath] = true; console.log('[P2] Lazy-loaded:', modulePath); };
      script.onerror = function() { console.warn('[P2] Lazy-load failed:', modulePath); };
      document.head.appendChild(script);
    },

    // Defer all non-critical modules
    deferNonCritical: function() {
      var critical = ['app.js', 'npc-bots.js', 'jelly-outliner.js', 'mode-system.js', 'layered-ui.js', 'context-router.js', 'legacy-collector.js'];
      var allScripts = document.querySelectorAll('script[src*="/js/"]');
      var deferred = 0;
      
      allScripts.forEach(function(s) {
        var name = s.src.split('/').pop();
        if (critical.indexOf(name) < 0) {
          this.defer('js/' + name, 1000 + Math.random() * 2000);
          deferred++;
        }
      }.bind(this));
      
      console.log('[P2] Deferred ' + deferred + ' non-critical modules');
    }
  };

  // ═══════════════════════════════════════════
  //  P3: ERROR RECOVERY — WebSocket reconnect
  // ═══════════════════════════════════════════
  var ErrorRecovery = {
    _wsReconnectAttempts: 0,
    _maxReconnects: 10,
    _reconnectDelay: 1000,
    _healthCheckInterval: null,
    _wsWasOpen: false,

    init: function() {
      this._hookWebSocket();
      this._startHealthCheck();
      this._hookGlobalErrors();
      console.log('[P3] Error recovery active');
    },

    _hookWebSocket: function() {
      var self = this;
      // Monitor the existing socket
      setInterval(function() {
        if (typeof socket === 'undefined') return;
        
        if (!socket || socket.readyState === WebSocket.CLOSED || socket.readyState === WebSocket.CLOSING) {
          if (self._wsReconnectAttempts < self._maxReconnects) {
            self._wsReconnectAttempts++;
            var delay = self._reconnectDelay * Math.pow(1.5, self._wsReconnectAttempts - 1);
            console.log('[P3] WebSocket disconnected — reconnecting in ' + Math.round(delay/1000) + 's (' + self._wsReconnectAttempts + '/' + self._maxReconnects + ')');
            
            if (window.TaskBar) window.TaskBar.doing('Reconnecting... (' + self._wsReconnectAttempts + ')');
            
            setTimeout(function() {
              if (typeof initWebSocket === 'function') {
                initWebSocket();
              } else {
                // Fallback: reload page if can't reconnect
                if (self._wsReconnectAttempts >= self._maxReconnects) {
                  if (window.TaskBar) window.TaskBar.error('Connection lost. Refresh to reconnect.');
                }
              }
            }, delay);
          }
        } else if (socket.readyState === WebSocket.OPEN && self._wsReconnectAttempts > 0) {
          self._wsReconnectAttempts = 0;
          if (window.TaskBar) window.TaskBar.done('Reconnected');
          console.log('[P3] WebSocket reconnected');
        }
      }, 3000);
    },

    _startHealthCheck: function() {
      var self = this;
      this._healthCheckInterval = setInterval(function() {
        // Ping server
        try {
          var xhr = new XMLHttpRequest();
          xhr.open('GET', '/api/health', true);
          xhr.timeout = 3000;
          xhr.onload = function() {
            if (xhr.status !== 200 && window.TaskBar) window.TaskBar.error('Server: ' + xhr.status);
          };
          xhr.onerror = function() {
            if (window.TaskBar) window.TaskBar.error('Server unreachable');
          };
          xhr.send();
        } catch(e) {}
      }, 30000);
    },

    _hookGlobalErrors: function() {
      var self = this;
      window.addEventListener('error', function(e) {
        if (e.target && e.target.tagName === 'SCRIPT') {
          console.warn('[P3] Script load error:', e.target.src);
          // Try reloading the failed script once
          var src = e.target.src;
          if (!src || e.target._retried) return;
          e.target._retried = true;
          var newScript = document.createElement('script');
          newScript.src = src;
          document.head.appendChild(newScript);
        }
      });

      // Catch unhandled promises
      window.addEventListener('unhandledrejection', function(e) {
        console.warn('[P3] Unhandled promise:', e.reason);
      });
    }
  };

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  PerfAuditor.mark('boot');
  ErrorRecovery.init();

  // Audit after everything loads
  setTimeout(function() {
    PerfAuditor.measure('total-boot', 'boot', 'loaded');
    PerfAuditor.mark('loaded');
    var report = PerfAuditor.report();
    console.log(report);
    
    // Defer non-critical for next session
    // LazyLoader.deferNonCritical(); // Uncomment to enable
  }, 5000);

  window.PerfAuditor = PerfAuditor;
  window.LazyLoader = LazyLoader;
  window.ErrorRecovery = ErrorRecovery;
  console.log('[P2+P3] Performance audit + Error recovery loaded');
})();
