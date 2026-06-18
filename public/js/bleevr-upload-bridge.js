// ═══ BLEEVR UPLOAD BRIDGE — Blender .blend → glTF via Docker + BLEEVR MCP ═══
// Fixes disabled P4 (Blender) in upload-tool.js
// Docker container: blender (already running on VPS)
// Pipeline: .blend → Blender Docker export → gltf-transform optimize → Three.js
// 100% reference to BLEEVR project architecture

(function() {
  'use strict';

  var BLENDER_CONTAINER = 'blender'; // Docker container name
  var BLENDER_PORT = 5555;           // BLEEVR MCP bridge port (if exposed)
  var API_BASE = '/api/bleevr';      // Server-side proxy endpoint

  // ═══════════════════════════════════════════
  //  ENABLE P4 — activate Blender phase
  // ═══════════════════════════════════════════
  function enablePhase4() {
    if (!window.UploadTool || !window.UploadTool._phases) return;
    var phases = window.UploadTool._phases || window.PHASES;
    if (!phases) return;

    var p4 = phases.find(function(p) { return p.id === 4; });
    if (p4 && !p4.enabled) {
      p4.enabled = true;
      console.log('[BLEEVR] Phase 4 (Blender) ENABLED — .blend import active');
    }
    
    // Also ensure Optimize phase (P5) is enabled for Draco
    var p5 = phases.find(function(p) { return p.id === 5; });
    if (p5 && !p5.enabled) {
      p5.enabled = true;
    }
  }

  // ═══════════════════════════════════════════
  //  BLEND → GLTF CONVERSION (via server)
  // ═══════════════════════════════════════════
  function convertBlendToGltf(blendFile, onProgress, onComplete) {
    onProgress('Analyzing .blend file...');

    var formData = new FormData();
    formData.append('blend', blendFile);
    formData.append('format', 'glb');
    formData.append('optimize', 'true');

    var xhr = new XMLHttpRequest();
    xhr.open('POST', API_BASE + '/convert', true);
    xhr.timeout = 120000; // 2 min timeout for conversion

    xhr.upload.onprogress = function(e) {
      if (e.lengthComputable) {
        onProgress('Uploading... ' + Math.round(e.loaded / e.total * 100) + '%');
      }
    };

    xhr.onload = function() {
      if (xhr.status === 200) {
        try {
          var resp = JSON.parse(xhr.responseText);
          if (resp.success && resp.url) {
            onProgress('Conversion complete. Loading optimized glTF...');
            onComplete(null, resp);
          } else {
            onComplete(new Error(resp.error || 'Conversion failed'), null);
          }
        } catch(e) {
          onComplete(new Error('Invalid server response'), null);
        }
      } else {
        // Fallback: try to parse error
        try {
          var errResp = JSON.parse(xhr.responseText);
          onComplete(new Error(errResp.error || 'Server error ' + xhr.status), null);
        } catch(e) {
          onComplete(new Error('Server error ' + xhr.status), null);
        }
      }
    };

    xhr.onerror = function() {
      onComplete(new Error('Cannot reach BLEEVR conversion server. Is the Blender container running?'), null);
    };

    xhr.ontimeout = function() {
      onComplete(new Error('Conversion timed out. Large .blend files may take longer.'), null);
    };

    xhr.send(formData);
  }

  // ═══════════════════════════════════════════
  //  HEALTH CHECK — verify Blender container
  // ═══════════════════════════════════════════
  function checkBlenderHealth(cb) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', API_BASE + '/health', true);
    xhr.timeout = 5000;
    xhr.onload = function() {
      if (xhr.status === 200) {
        try {
          var resp = JSON.parse(xhr.responseText);
          cb(null, resp);
        } catch(e) { cb(new Error('Invalid health response'), null); }
      } else {
        cb(new Error('BLEEVR server not responding (status ' + xhr.status + ')'), null);
      }
    };
    xhr.onerror = function() { cb(new Error('BLEEVR server unreachable'), null); };
    xhr.send();
  }

  // ═══════════════════════════════════════════
  //  HOOK INTO UPLOAD TOOL — intercept .blend files
  // ═══════════════════════════════════════════
  function hookUploadTool() {
    if (!window.UploadTool) {
      setTimeout(hookUploadTool, 1000);
      return;
    }

    // Patch the upload panel to show BLEEVR status
    var origShowPanel = window.UploadTool.showPanel;
    if (origShowPanel) {
      window.UploadTool.showPanel = function() {
        origShowPanel.call(window.UploadTool);
        setTimeout(injectBleevrStatus, 500);
      };
    }

    enablePhase4();
    console.log('[BLEEVR] Upload bridge hooked — .blend → glTF pipeline active');
  }

  // ═══════════════════════════════════════════
  //  INJECT BLEEVR STATUS INTO UPLOAD PANEL
  // ═══════════════════════════════════════════
  function injectBleevrStatus() {
    var panel = document.getElementById('upload-panel');
    if (!panel || document.getElementById('bleevr-status')) return;

    checkBlenderHealth(function(err, health) {
      var div = document.createElement('div');
      div.id = 'bleevr-status';
      div.style.cssText = [
        'margin-top:8px;padding:6px 8px;border-radius:4px;',
        'font-family:"JetBrains Mono",monospace;font-size:10px;',
        'border:1px solid ' + (err ? 'rgba(248,81,73,0.2)' : 'rgba(113,112,255,0.2)') + ';',
        'background:' + (err ? 'rgba(248,81,73,0.05)' : 'rgba(113,112,255,0.03)') + ';',
      ].join('');

      if (err) {
        div.innerHTML = '<span style="color:#f85149;">⚠ BLEEVR offline</span> <span style="color:#6b7280;font-size:8px;">— .blend conversion unavailable</span>';
      } else {
        div.innerHTML = [
          '<span style="color:#7170ff;">◆ BLEEVR active</span>',
          '<span style="color:#4a505c;font-size:8px;margin-left:6px;">',
          (health.blender ? 'Blender ' + health.blender : ''),
          (health.container ? ' · container: ' + health.container : ''),
          (health.formats ? ' · ' + health.formats.join(', ') : ''),
          '</span>',
        ].join('');
      }

      panel.appendChild(div);
    });
  }

  // ═══════════════════════════════════════════
  //  OVERRIDE .BLEND HANDLER IN UPLOAD TOOL
  // ═══════════════════════════════════════════
  function patchBlendHandler() {
    var iv = setInterval(function() {
      if (!window.UploadTool || !window.UploadTool._handleFile) return;
      clearInterval(iv);

      var origHandle = window.UploadTool._handleFile;
      window.UploadTool._handleFile = function(file) {
        var ext = (file.name || '').split('.').pop().toLowerCase();
        
        if (ext === 'blend') {
          // Check BLEEVR health first
          checkBlenderHealth(function(err, health) {
            if (err) {
              // Fallback to original handler (will show error)
              origHandle.call(window.UploadTool, file);
              return;
            }

            // BLEEVR pipeline: upload → convert → optimize → spawn
            var logFn = window.UploadTool._log || console.log;
            logFn('◆ BLEEVR pipeline: converting ' + file.name + '...', 'ok');

            convertBlendToGltf(file,
              function(progress) { logFn(progress); },
              function(err, result) {
                if (err) {
                  logFn('BLEEVR conversion failed: ' + err.message, 'err');
                  logFn('Fallback: export to glTF/GLB from Blender manually and upload that.', 'err');
                  return;
                }

                logFn('✓ Converted: ' + (result.originalName || file.name) + ' → ' + (result.format || 'glb'), 'ok');
                if (result.optimized) logFn('✓ Optimized: ' + result.optimized, 'ok');
                if (result.stats) logFn('Stats: ' + JSON.stringify(result.stats), 'ok');

                // Spawn the converted glTF
                if (result.url && window.spawnUploadedAsset) {
                  window.spawnUploadedAsset(result.url, 'glb', { name: file.name });
                }
              }
            );
          });
        } else {
          // Not a .blend — use original handler
          origHandle.call(window.UploadTool, file);
        }
      };

      console.log('[BLEEVR] .blend handler patched — BLEEVR pipeline intercepts .blend files');
    }, 500);
  }

  // ═══════════════════════════════════════════
  //  INIT
  // ═══════════════════════════════════════════
  setTimeout(hookUploadTool, 2000);
  setTimeout(patchBlendHandler, 3000);

  // ═══════════════════════════════════════════
  //  EXPORT
  // ═══════════════════════════════════════════
  window.BleevrBridge = {
    health: checkBlenderHealth,
    convert: convertBlendToGltf,
    enable: enablePhase4,
    status: function(cb) { checkBlenderHealth(cb); },
  };

  console.log('[BLEEVR] Upload bridge loaded — .blend → glTF via Docker + BLEEVR MCP');
})();
