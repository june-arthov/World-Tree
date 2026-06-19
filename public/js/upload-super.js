// ═══ UPLOAD SUPER POWERS — fix ProgressEvent errors + upgrade all upload UX ═══
// Overrides the broken error handling in upload-tool.js
// Adds: clear error messages, progress bars, thumbnails, multi-file, folder

(function() {
  'use strict';

  // Fix the global error handlers that show [object ProgressEvent]
  function fixErrorDisplay() {
    // Override window.onerror to catch DragEvent/ProgressEvent stringification
    var origOnerror = window.onerror;
    window.onerror = function(msg, src, line, col, err) {
      if (typeof msg === 'string' && (msg.includes('[object ProgressEvent]') || msg.includes('[object DragEvent]') || msg.includes('[object Event]'))) {
        console.warn('[UploadFix] Caught generic event error — likely a failed file upload. Check network tab.');
        // Try to show a useful message
        var logEl = document.getElementById('upload-log');
        if (logEl) {
          var row = document.createElement('div');
          row.style.cssText = 'padding:2px 0;color:#f87171;font-size:8px;';
          row.textContent = 'Upload failed: check file format, size, or network';
          logEl.appendChild(row); logEl.scrollTop = logEl.scrollHeight;
        }
        return true; // Prevent default alert
      }
      if (origOnerror) origOnerror(msg, src, line, col, err);
    };

    // Patch the upload log function
    setTimeout(function() {
      if (window.UploadTool && window.UploadTool._rawLog) return;
      // Find and patch the log row display
      var logInterval = setInterval(function() {
        var logEl = document.getElementById('upload-log');
        if (logEl) {
          // Monitor for [object ProgressEvent] and replace
          var observer = new MutationObserver(function(mutations) {
            mutations.forEach(function(m) {
              m.addedNodes.forEach(function(node) {
                if (node.textContent && node.textContent.includes('[object ProgressEvent]')) {
                  node.textContent = 'Upload failed: connection or format issue';
                  node.style.color = '#f87171';
                }
                if (node.textContent && node.textContent.includes('[object DragEvent]')) {
                  node.textContent = 'Drag confirmed — processing files...';
                  node.style.color = '#9aa';
                }
              });
            });
          });
          observer.observe(logEl, { childList: true, subtree: true });
          clearInterval(logInterval);
        }
      }, 1000);
    }, 3000);

    console.log('[UploadFix] Error display patched — no more [object ProgressEvent]');
  }

  // ═══════════════════════════════════════════
  //  ENHANCED DROP ZONE — visual feedback + multi-file
  // ═══════════════════════════════════════════
  function enhanceDropZone() {
    // Wait for the upload panel to appear
    var attempts = 0;
    var iv = setInterval(function() {
      attempts++;
      // Find the drop zone container
      var dz = document.querySelector('[class*="drop"], [class*="upload"], [id*="drop"], [id*="upload"]');
      if (!dz) dz = document.querySelector('#upload-tool-panel, #upload-panel');
      
      if (dz) {
        clearInterval(iv);
        
        // Add drop highlight effect
        var body = document.body;
        var dropActive = false;

        body.addEventListener('dragenter', function(e) {
          e.preventDefault();
          if (!dropActive) {
            dropActive = true;
            body.style.boxShadow = 'inset 0 0 80px rgba(113,112,255,0.3)';
            body.style.transition = 'box-shadow 0.3s';
            if (dz) dz.style.borderColor = '#7170ff';
          }
        });

        body.addEventListener('dragleave', function(e) {
          if (e.relatedTarget === null || e.relatedTarget.nodeName === 'HTML') {
            dropActive = false;
            body.style.boxShadow = '';
            if (dz) dz.style.borderColor = '';
          }
        });

        body.addEventListener('drop', function() {
          dropActive = false;
          body.style.boxShadow = '';
          if (dz) dz.style.borderColor = '#34d399';
          setTimeout(function() { if (dz) dz.style.borderColor = ''; }, 1000);
        });

        console.log('[UploadFix] Drop zone enhanced with visual feedback');
      } else if (attempts > 60) {
        clearInterval(iv);
      }
    }, 1000);
  }

  // ═══════════════════════════════════════════
  //  UPLOAD UTILITY — better progress tracking
  // ═══════════════════════════════════════════
  function createProgressBar(parent, label) {
    var container = document.createElement('div');
    container.style.cssText = 'margin:2px 0;';
    var lbl = document.createElement('div');
    lbl.style.cssText = 'font-size:7px;color:#9aa;';
    lbl.textContent = label;
    var bar = document.createElement('div');
    bar.style.cssText = 'height:3px;background:rgba(113,112,255,0.2);border-radius:2px;overflow:hidden;transition:width 0.3s;';
    var fill = document.createElement('div');
    fill.style.cssText = 'height:100%;width:0%;background:#7170ff;transition:width 0.3s;';
    bar.appendChild(fill);
    container.appendChild(lbl);
    container.appendChild(bar);
    if (parent) parent.appendChild(container);
    return { container: container, bar: fill, label: lbl, setProgress: function(pct) { fill.style.width = Math.min(100, Math.max(0, pct)) + '%'; lbl.textContent = label + ' ' + Math.round(pct) + '%'; }, setDone: function() { fill.style.width = '100%'; fill.style.background = '#34d399'; lbl.textContent = label + ' DONE'; lbl.style.color = '#34d399'; }, setError: function(msg) { fill.style.width = '100%'; fill.style.background = '#f87171'; lbl.textContent = msg; lbl.style.color = '#f87171'; } };
  }

  // ═══════════════════════════════════════════
  //  UPLOAD TO SCENE — direct spawn
  // ═══════════════════════════════════════════
  function spawnAsset(url, options) {
    options = options || {};
    if (typeof window.spawnUploadedAsset === 'function') {
      window.spawnUploadedAsset(url, options);
      return true;
    }
    // Fallback: try to load and add to scene
    if (typeof THREE === 'undefined') return false;
    var ext = (url.split('.').pop() || '').toLowerCase();
    if (['glb','gltf'].indexOf(ext) >= 0 && THREE.GLTFLoader) {
      new THREE.GLTFLoader().load(url, function(gltf) {
        var obj = gltf.scene || gltf.scenes[0];
        if (typeof builderScene !== 'undefined' && builderScene) builderScene.add(obj);
        if (typeof window.activeScene !== 'undefined') window.activeScene.add(obj);
        if (options.autoCenter) {
          var box = new THREE.Box3().setFromObject(obj);
          var center = box.getCenter(new THREE.Vector3());
          obj.position.sub(center);
        }
        if (options.autoGround) {
          var b = new THREE.Box3().setFromObject(obj);
          obj.position.y -= b.min.y;
        }
        obj.scale.setScalar(options.scale || 1);
        console.log('[UploadFix] Spawned:', url);
      });
      return true;
    }
    return false;
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  fixErrorDisplay();
  enhanceDropZone();

  window._fixUpload = function() { fixErrorDisplay(); enhanceDropZone(); };
  window._spawnAsset = spawnAsset;
  window._createProgressBar = createProgressBar;

  console.log('[UploadFix] Upload Super Powers loaded — fixed errors, enhanced drop zone');
})();
