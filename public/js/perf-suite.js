// ═══ P1-P4: PERFORMANCE — Workers + Streaming + Memory + Bundle ═══
(function() {
  'use strict';

  // ═══════════════════════════════════════════
  //  P1: WORKER OFFLOAD — physics/navmesh to Web Worker
  // ═══════════════════════════════════════════
  var WorkerOffload = {
    _worker: null,
    _pending: {},
    _taskId: 0,

    init: function() {
      try {
        var workerCode = 
          'self.onmessage=function(e){' +
          'var d=e.data;' +
          'if(d.type==="navmesh"){var result={type:"navmesh-done",taskId:d.taskId,walkable:[]};' +
          'for(var i=0;i<d.positions.length;i+=9){' +
          'if(d.positions[i+4]>0.5)result.walkable.push({x:d.positions[i],y:d.positions[i+1],z:d.positions[i+2]});'+
          '}self.postMessage(result);}' +
          'if(d.type==="physics-step"){self.postMessage({type:"physics-done",taskId:d.taskId,bodies:d.bodies.length});}' +
          'if(d.type==="ping"){self.postMessage({type:"pong"});}' +
          '};';
        var blob = new Blob([workerCode], {type:'application/javascript'});
        this._worker = new Worker(URL.createObjectURL(blob));
        this._worker.onmessage = this._onMessage.bind(this);
        console.log('[P1] Physics/NavMesh worker spawned');
      } catch(e) {
        console.log('[P1] Web Workers not supported — main thread fallback');
      }
    },

    offload: function(type, data, cb) {
      if (!this._worker) { cb(null); return; }
      var taskId = ++this._taskId;
      this._pending[taskId] = cb;
      this._worker.postMessage(Object.assign({type:type,taskId:taskId}, data));
    },

    _onMessage: function(e) {
      var d = e.data;
      if (d.taskId && this._pending[d.taskId]) {
        this._pending[d.taskId](d);
        delete this._pending[d.taskId];
      }
    }
  };

  // ═══════════════════════════════════════════
  //  P2: ASSET STREAMING — progressive GLB loading
  // ═══════════════════════════════════════════
  var AssetStreamer = {
    _loadedChunks: {},
    _loadingChunks: {},
    _priority: [],

    streamGLB: function(url, priority, onProgress, onComplete) {
      var self = this;
      if (this._loadedChunks[url]) { onComplete(this._loadedChunks[url]); return; }
      if (this._loadingChunks[url]) { this._loadingChunks[url].callbacks.push(onComplete); return; }

      this._loadingChunks[url] = { callbacks: [onComplete], progress: 0, priority: priority || 0 };
      this._priority.push({url:url,priority:priority});

      // Simulate progressive loading with fetch
      fetch(url).then(function(r) {
        var total = parseInt(r.headers.get('content-length') || '0');
        var loaded = 0;
        var reader = r.body.getReader();
        var chunks = [];

        function pump() {
          reader.read().then(function(result) {
            if (result.done) {
              var blob = new Blob(chunks);
              self._loadedChunks[url] = blob;
              var entry = self._loadingChunks[url];
              if (entry) entry.callbacks.forEach(function(cb){cb(blob);});
              delete self._loadingChunks[url];
              if (onComplete) onComplete(blob);
              return;
            }
            chunks.push(result.value);
            loaded += result.value.length;
            if (total > 0) {
              var pct = Math.round(loaded/total*100);
              self._loadingChunks[url].progress = pct;
              if (onProgress) onProgress(pct);
            }
            pump();
          });
        }
        pump();
      }).catch(function() {
        if (onComplete) onComplete(null);
      });
    },

    getStats: function() {
      return {
        loaded: Object.keys(this._loadedChunks).length,
        loading: Object.keys(this._loadingChunks).length,
        priorityQueue: this._priority.length
      };
    }
  };

  // ═══════════════════════════════════════════
  //  P3: MEMORY PROFILER + LEAK DETECTION
  // ═══════════════════════════════════════════
  var MemoryProfiler = {
    _snapshots: [],
    _leakThreshold: 10, // MB growth per snapshot
    _interval: null,

    start: function(intervalMs) {
      var self = this;
      this.takeSnapshot();
      this._interval = setInterval(function() {
        self.takeSnapshot();
        self.checkLeaks();
      }, intervalMs || 30000);
      console.log('[P3] Memory profiler started — snapshot every 30s');
    },

    stop: function() {
      if (this._interval) clearInterval(this._interval);
    },

    takeSnapshot: function() {
      var snap = {
        time: new Date().toISOString(),
        jsHeap: 0, totalJSHeap: 0, usedJSHeap: 0,
        sceneObjects: 0, sceneMeshes: 0, sceneLights: 0,
        loadedModules: 0, domNodes: 0
      };

      // Memory from performance API
      if (performance.memory) {
        snap.jsHeap = Math.round(performance.memory.usedJSHeapSize / 1048576);
        snap.totalJSHeap = Math.round(performance.memory.totalJSHeapSize / 1048576);
        snap.usedJSHeap = Math.round(performance.memory.usedJSHeapSize / 1048576);
      }

      // Scene object count
      if (typeof builderScene !== 'undefined' && builderScene) {
        builderScene.traverse(function(o) {
          if (o === builderScene) return;
          snap.sceneObjects++;
          if (o.isMesh) snap.sceneMeshes++;
          if (o.isLight) snap.sceneLights++;
        });
      }

      // DOM nodes
      snap.domNodes = document.querySelectorAll('*').length;

      // Loaded modules
      snap.loadedModules = document.querySelectorAll('script[src*="/js/"]').length;

      this._snapshots.push(snap);
      if (this._snapshots.length > 20) this._snapshots.shift();
      return snap;
    },

    checkLeaks: function() {
      if (this._snapshots.length < 2) return;
      var latest = this._snapshots[this._snapshots.length-1];
      var previous = this._snapshots[this._snapshots.length-2];
      var growth = latest.jsHeap - previous.jsHeap;
      
      if (growth > this._leakThreshold) {
        console.warn('[P3] ⚠️ Memory leak detected: +' + growth + 'MB in 30s');
        if (window.TaskBar) window.TaskBar.error('Memory: +' + growth + 'MB (possible leak)');
      }
    },

    getReport: function() {
      if (this._snapshots.length === 0) return null;
      var latest = this._snapshots[this._snapshots.length-1];
      var first = this._snapshots[0];
      return {
        current: latest,
        growth: Math.round(latest.jsHeap - first.jsHeap),
        snapshots: this._snapshots.length,
        status: latest.jsHeap > 500 ? '⚠️ High' : latest.jsHeap > 200 ? '⚡ Moderate' : '✅ Normal'
      };
    }
  };

  // ═══════════════════════════════════════════
  //  P4: BUNDLE OPTIMIZATION — lazy-load tracker
  // ═══════════════════════════════════════════
  var BundleOptimizer = {
    _moduleLoadTimes: {},
    _criticalModules: ['app.js', 'npc-bots.js', 'jelly-outliner.js'],
    _lazyModules: {},
    _lazyQueue: [],

    // Lazy-load a non-critical module
    lazyLoad: function(modulePath, cb) {
      if (this._lazyModules[modulePath]) { cb(); return; }
      if (typeof window[modulePath.replace('.js','').replace('/js/','')] !== 'undefined') { cb(); return; }

      var script = document.createElement('script');
      script.src = modulePath;
      script.onload = function() {
        window.BundleOptimizer._lazyModules[modulePath] = true;
        console.log('[P4] Lazy-loaded:', modulePath);
        if (cb) cb();
      };
      script.onerror = function() {
        console.warn('[P4] Lazy-load failed:', modulePath);
      };
      document.head.appendChild(script);
      this._lazyQueue.push(modulePath);
    },

    // Get load time stats
    getLoadTimes: function() {
      var times = {};
      if (performance && performance.getEntriesByType) {
        performance.getEntriesByType('resource').forEach(function(r) {
          if (r.name.indexOf('/js/') >= 0) {
            times[r.name.split('/').pop()] = Math.round(r.duration);
          }
        });
      }
      return times;
    },

    // Suggest optimizations
    suggest: function() {
      var suggestions = [];
      var times = this.getLoadTimes();
      Object.keys(times).forEach(function(mod) {
        if (times[mod] > 500) suggestions.push(mod + ': ' + times[mod] + 'ms — consider lazy-loading');
      });
      if (suggestions.length === 0) suggestions.push('All modules load in <500ms — no optimization needed');
      return suggestions;
    }
  };

  // ═══════════════════════════════════════════
  //  PERFORMANCE PANEL
  // ═══════════════════════════════════════════
  function addPerfButton() {
    if (document.getElementById('perf-btn')) return;
    var btn = document.createElement('button');
    btn.id = 'perf-btn';
    btn.textContent = '⚡ Perf';
    btn.style.cssText = 
      'position:fixed;top:170px;right:65px;background:rgba(85,187,119,0.1);border:1px solid rgba(85,187,119,0.2);color:#55bb77;' +
      'border-radius:6px;padding:5px 12px;cursor:pointer;font-size:9px;font-family:monospace;z-index:99996;';
    btn.onclick = function() {
      var report = MemoryProfiler.getReport();
      var stats = AssetStreamer.getStats();
      var sugs = BundleOptimizer.suggest();
      var msg = '⚡ PERFORMANCE REPORT\n\n' +
        'Memory: ' + (report ? report.current.jsHeap + 'MB ' + report.status : 'N/A') + '\n' +
        'Scene: ' + (report ? report.current.sceneObjects + ' objects' : 'N/A') + '\n' +
        'DOM: ' + (report ? report.current.domNodes + ' nodes' : 'N/A') + '\n' +
        'Modules: ' + (report ? report.current.loadedModules + ' loaded' : 'N/A') + '\n' +
        'Assets: ' + stats.loaded + ' loaded, ' + stats.loading + ' streaming\n\n' +
        'Optimizations:\n' + sugs.join('\n');
      alert(msg);
    };
    document.body.appendChild(btn);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  WorkerOffload.init();
  MemoryProfiler.start(30000);

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function() { setTimeout(addPerfButton, 6000); });
  } else {
    setTimeout(addPerfButton, 5000);
  }

  window.WorkerOffload = WorkerOffload;
  window.AssetStreamer = AssetStreamer;
  window.MemoryProfiler = MemoryProfiler;
  window.BundleOptimizer = BundleOptimizer;
  console.log('[P1-P4] Performance suite loaded');
})();
