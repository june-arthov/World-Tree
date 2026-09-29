// ═══ BLEEVR BRIDGE — Server-side .blend → glTF conversion ═══
// Uses Docker Blender container + BLEEVR optimization pipeline
// Deploy to: /root/dashboard_v3/server/services/bleevr-bridge.js

const { execSync, exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const BLENDER_CONTAINER = 'blender';
const TEMP_DIR = path.join(os.tmpdir(), 'bleevr-bridge');
const ASSETS_DIR = '/root/dashboard_v3/public/assets';

// Ensure temp dir exists
try { fs.mkdirSync(TEMP_DIR, { recursive: true }); } catch(e) {}
try { fs.mkdirSync(ASSETS_DIR, { recursive: true }); } catch(e) {}

// ═══════════════════════════════════════════
//  HEALTH CHECK
// ═══════════════════════════════════════════
function healthCheck() {
  var result = {
    status: 'unknown',
    blender: null,
    container: BLENDER_CONTAINER,
    formats: ['blend', 'glb', 'gltf'],
    timestamp: Date.now()
  };

  try {
    var out = execSync('docker ps --filter name=' + BLENDER_CONTAINER + ' --format "{{.Status}}"', { timeout: 3000 }).toString().trim();
    if (out && out.indexOf('Up') >= 0) {
      result.status = 'online';
      result.containerStatus = out;

      // Check Blender version
      try {
        var ver = execSync('docker exec ' + BLENDER_CONTAINER + ' blender --version 2>/dev/null', { timeout: 5000 }).toString().trim();
        var vm = ver.match(/Blender\s+([\d.]+)/);
        result.blender = vm ? vm[1] : 'installed';
      } catch(e) {
        result.blender = 'container running (version check failed)';
      }
    } else {
      result.status = 'offline';
      result.error = 'Blender container not running';
    }
  } catch(e) {
    result.status = 'offline';
    result.error = 'Docker not accessible: ' + e.message;
  }

  return result;
}

// ═══════════════════════════════════════════
//  BLEND → GLTF CONVERSION
// ═══════════════════════════════════════════
function convertBlend(fileBuffer, originalName, opts, callback) {
  opts = opts || {};
  // SECURITY: format flows into outputPath which is interpolated into host shell
  // commands (docker cp). Whitelist it — never trust req.body.format — else a
  // value like 'glb"; <cmd>; "' is unauth host command injection.
  var format = String(opts.format || 'glb').toLowerCase();
  if (format !== 'glb' && format !== 'gltf') format = 'glb';
  var optimize = opts.optimize !== false;
  var jobId = crypto.randomBytes(8).toString('hex');
  var inputPath = path.join(TEMP_DIR, jobId + '.blend');
  var outputPath = path.join(TEMP_DIR, jobId + '.' + format);
  // SECURITY: originalName is the raw upload filename; basename strips any path
  // components and we allow only safe chars, else '../' traverses out of ASSETS_DIR
  // (arbitrary file write as root via fs.copyFileSync below).
  var baseName = path.basename(String(originalName || 'model')).replace(/\.blend$/i, '').replace(/[^a-zA-Z0-9._-]/g, '_');
  if (!baseName) baseName = 'model';
  var outputName = baseName + '.' + format;
  var assetPath = path.join(ASSETS_DIR, outputName);

  // Write .blend to temp
  try {
    fs.writeFileSync(inputPath, fileBuffer);
  } catch(e) {
    return callback(new Error('Failed to write temp file: ' + e.message));
  }

  // Build Blender Python export script
  var exportScript = [
    'import bpy',
    'import sys',
    '',
    '# Clear default scene',
    'bpy.ops.wm.read_factory_settings(use_empty=True)',
    '',
    '# Open the .blend file',
    'bpy.ops.wm.open_mainfile(filepath="' + inputPath.replace(/\\/g, '\\\\') + '")',
    '',
    '# Select all objects via the data API (operators need a UI context that -b lacks)',
    'for _o in bpy.context.scene.objects:',
    '    try: _o.select_set(True)',
    '    except Exception: pass',
    '',
    '# Export as glTF — a version-robust arg set verified on Blender 5.1.2 (the old maximalist',
    '# list had params removed/renamed in 5.x and threw at the export call).',
    'bpy.ops.export_scene.gltf(',
    '  filepath="' + outputPath.replace(/\\/g, '\\\\') + '",',
    '  export_format="' + format.toUpperCase() + '",',
    '  use_selection=False,',
    '  export_apply=True,',
    '  export_normals=True,',
    '  export_tangents=True,',
    '  export_texcoords=True,',
    '  export_materials="EXPORT",',
    '  export_cameras=True,',
    '  export_lights=True,',
    '  export_animations=True,',
    '  export_yup=True,',
    '  export_draco_mesh_compression_enable=' + (optimize ? 'True' : 'False') + ',',
    '  export_draco_mesh_compression_level=6,',
    '  export_draco_mesh_compression_normal_quantization=14,',
    ')',
    '',
    'print("BLEEVR_EXPORT_OK")',
  ].join('\n');

  var scriptPath = path.join(TEMP_DIR, jobId + '_export.py');
  try {
    fs.writeFileSync(scriptPath, exportScript);
  } catch(e) {
    cleanup();
    return callback(new Error('Failed to write export script: ' + e.message));
  }

  // Copy files to container-accessible location (use docker cp).
  // The container needs the temp dir to exist first — docker cp won't create it (this bug made
  // every convert fail with "Could not find the file <TEMP_DIR> in container"). TEMP_DIR is our
  // own os.tmpdir()-derived constant (no user input), safe to interpolate.
  try {
    execSync('docker exec ' + BLENDER_CONTAINER + ' mkdir -p "' + TEMP_DIR + '"', { timeout: 5000 });
    execSync('docker cp "' + inputPath + '" ' + BLENDER_CONTAINER + ':"' + inputPath + '"', { timeout: 5000 });
    execSync('docker cp "' + scriptPath + '" ' + BLENDER_CONTAINER + ':"' + scriptPath + '"', { timeout: 5000 });
  } catch(e) {
    cleanup();
    return callback(new Error('Failed to copy files to Blender container: ' + e.message));
  }

  // Execute Blender conversion
  var cmd = 'docker exec ' + BLENDER_CONTAINER + ' blender -b --python "' + scriptPath + '" 2>&1';
  exec(cmd, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 }, function(err, stdout, stderr) {
    if (err) {
      cleanup();
      var errorMsg = stderr || stdout || err.message;
      // Check for common .blend issues
      if (errorMsg.indexOf('cannot read file') >= 0) {
        return callback(new Error('Corrupt or incompatible .blend file. Try exporting to glTF from Blender manually.'));
      }
      if (errorMsg.indexOf('Missing') >= 0) {
        return callback(new Error('Missing dependencies in .blend file. Pack external data before uploading (File → External Data → Pack Resources).'));
      }
      return callback(new Error('Blender conversion failed: ' + errorMsg.slice(0, 200)));
    }

    // Verify export
    if (stdout.indexOf('BLEEVR_EXPORT_OK') < 0) {
      cleanup();
      return callback(new Error('Blender ran but export may be incomplete. Output: ' + stdout.slice(0, 200)));
    }

    // Copy result back from container
    try {
      execSync('docker cp ' + BLENDER_CONTAINER + ':"' + outputPath + '" "' + outputPath + '"', { timeout: 10000 });
    } catch(e) {
      cleanup();
      return callback(new Error('Failed to retrieve converted file from container: ' + e.message));
    }

    // Check output file exists and has content
    var stats;
    try {
      stats = fs.statSync(outputPath);
      if (stats.size < 100) {
        cleanup();
        return callback(new Error('Converted file is empty or too small (' + stats.size + ' bytes). Scene may be empty.'));
      }
    } catch(e) {
      cleanup();
      return callback(new Error('Converted file not found after export'));
    }

    // Copy to assets directory
    try {
      fs.copyFileSync(outputPath, assetPath);
    } catch(e) {
      cleanup();
      return callback(new Error('Failed to save to assets: ' + e.message));
    }

    var resultUrl = '/assets/' + outputName;
    var result = {
      success: true,
      url: resultUrl,
      originalName: originalName,
      format: format,
      size: stats.size,
      optimized: optimize ? 'Draco compressed (level 6)' : 'None',
      stats: {
        originalSize: fileBuffer.length,
        convertedSize: stats.size,
        compression: fileBuffer.length > 0 ? Math.round((1 - stats.size / fileBuffer.length) * 100) + '%' : 'N/A',
      }
    };

    cleanup();
    callback(null, result);
  });

  function cleanup() {
    try { fs.unlinkSync(inputPath); } catch(e) {}
    try { fs.unlinkSync(scriptPath); } catch(e) {}
    try { fs.unlinkSync(outputPath); } catch(e) {}
    // Clean container copies
    try { execSync('docker exec ' + BLENDER_CONTAINER + ' rm -f "' + inputPath + '" "' + scriptPath + '" "' + outputPath + '" 2>/dev/null', { timeout: 3000 }); } catch(e) {}
  }
}

// ═══════════════════════════════════════════
//  EXPRESS ROUTES
// ═══════════════════════════════════════════
module.exports = function(app, uploadMiddleware) {
  // Health check
  app.get('/api/bleevr/health', function(req, res) {
    res.json(healthCheck());
  });

  // Cached 4-layer bridge status for the devterm B module — async probe, never blocks the loop.
  // Reuses the single source of truth (tools/bridge-check.cjs --json); refreshes lazily, max ~10s stale.
  var _bridge = { overall: 'probing', checks: [], at: 0 }, _probing = false;
  function refreshBridge() {
    if (_probing) return; _probing = true;
    exec('node /root/dashboard_v3/tools/bridge-check.cjs --json', { timeout: 15000 }, function(err, stdout) {
      _probing = false;
      try { var j = JSON.parse(stdout || (err && err.stdout) || '{}'); if (j && j.checks) _bridge = { overall: j.overall, checks: j.checks, at: Date.now() }; } catch (e) {}
    });
  }
  refreshBridge();
  app.get('/api/bleevr/bridge-status', function(req, res) {
    if (Date.now() - _bridge.at > 10000) refreshBridge();
    res.json(_bridge);
  });

  // Live PROJECT-DATA STREAM between the BLEEVR Blender addon and here (dashboard_v3-*): the observable
  // stream metadata from the relay — current .blend, command throughput (rate/s from deltas), clients,
  // desktop online, uptime. Lazy-cached ~4s; the relay internals (per-command feed) live in /root/blenderz.
  var _stream = { at: 0, scene: '', totalCommands: 0, cmdRate: 0, clients: 0, desktop: false, uptime: 0, online: false }, _sProbing = false, _sPrev = null;
  function refreshStream() {
    if (_sProbing) return; _sProbing = true;
    exec('bleevr bridge_status', { timeout: 5000 }, function(err, stdout) {
      _sProbing = false;
      try {
        var r = (JSON.parse(stdout || '{}').result) || {};
        var now = Date.now(), tc = r.total_commands || 0, rate = 0;
        if (_sPrev && now > _sPrev.t && tc >= _sPrev.tc) rate = (tc - _sPrev.tc) / ((now - _sPrev.t) / 1000);
        _sPrev = { t: now, tc: tc };
        _stream = { at: now, online: !!r.mcp_running, desktop: !!r.bleevr_desktop, clients: r.mcp_clients || 0,
          totalCommands: tc, cmdRate: Math.round(rate * 10) / 10, uptime: r.uptime || 0,
          scene: String(r.scene || '').split(/[\\/]/).pop() || '(none)' };
      } catch (e) { _stream = Object.assign({}, _stream, { at: Date.now(), online: false }); }
    });
  }
  refreshStream();
  app.get('/api/bleevr/stream', function(req, res) {
    if (Date.now() - _stream.at > 4000) refreshStream();
    res.json(_stream);
  });

  // Seal 3 — the Mirror of Fidelity (plan 57): capture the current Blender viewport to a web-servable path
  // so the /fidelity page can diff it against our live web render of the same asset. Graceful when the
  // desktop is away. Also the standardized path MERLIN(LOCAL) can populate at publish time.
  app.post('/api/bleevr/capture', function (req, res) {
    var id = String((req.body && req.body.id) || req.query.id || 'current').replace(/[^a-z0-9_-]/gi, '').slice(0, 60) || 'current';
    var outPath = '/var/www/scenes/fidelity/' + id + '.png';
    try { fs.mkdirSync('/var/www/scenes/fidelity', { recursive: true }); } catch (e) {}
    var payload = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'capture_viewport', params: { path: outPath } });
    var http = require('http');
    var r = http.request({ hostname: '127.0.0.1', port: 3181, path: '/api/mcp', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 30000 }, function (resp) {
      var b = ''; resp.on('data', function (d) { b += d; }); resp.on('end', function () {
        var j = null; try { j = JSON.parse(b); } catch (e) {}
        if (j && j.error) return res.json({ ok: false, error: j.error, url: null });
        res.json({ ok: true, url: '/scenes/fidelity/' + id + '.png?t=' + Date.now(), relay: j && j.result });
      });
    });
    r.on('timeout', function () { r.destroy(); res.status(504).json({ ok: false, error: 'relay timeout (desktop capturing?)' }); });
    r.on('error', function (e) { res.status(502).json({ ok: false, error: 'relay unreachable: ' + e.message }); });
    r.write(payload); r.end();
  });

  // ── MCP FORWARD (the write half of the Blender ⇄ web round-trip) ─────────────
  // Generic JSON-RPC forward to the desktop BLEEVR addon through the relay. The web
  // asks the addon to DO something (set_material_slot = bind a material to a slot, etc.)
  // and the addon replies. Graceful when the desktop is away. The capture endpoint above
  // is the read half; this is the write half.
  app.post('/api/bleevr/mcp', function (req, res) {
    const method = String((req.body && req.body.method) || '').slice(0, 64);
    if (!/^[a-z_][a-z0-9_]*$/.test(method)) return res.status(400).json({ ok: false, error: 'method must be snake_case' });
    const params = (req.body && req.body.params) || {};
    const payload = JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params });
    const http = require('http');
    const r = http.request({ hostname: '127.0.0.1', port: 3181, path: '/api/mcp', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 30000 }, function (resp) {
      var b = ''; resp.on('data', function (d) { b += d; }); resp.on('end', function () {
        var j = null; try { j = JSON.parse(b); } catch (e) {}
        if (j && j.error) {
          const em = (typeof j.error === 'string') ? j.error : (j.error.message || j.error.code || 'mcp error');
          return res.json({ ok: false, error: em, relay: j });
        }
        const result = j && j.result;
        // the addon's own handler returns {ok:false, error} for a hard miss (unknown material/object)
        // — flatten it to the top level so the web side reads ONE error shape, not two nested oks.
        if (result && result.ok === false) return res.json({ ok: false, error: result.error || 'addon rejected', method: method, result: result });
        res.json({ ok: true, method: method, result: result });
      });
    });
    r.on('timeout', function () { r.destroy(); res.status(504).json({ ok: false, error: 'relay timeout (desktop busy?)' }); });
    r.on('error', function (e) { res.status(502).json({ ok: false, error: 'relay unreachable: ' + e.message }); });
    r.write(payload); r.end();
  });

  // Convert .blend → glTF
  app.post('/api/bleevr/convert', uploadMiddleware || require('multer')({
    storage: require('multer').memoryStorage(),
    limits: { fileSize: 200 * 1024 * 1024 } // 200MB limit
  }).single('blend'), function(req, res) {
    if (!req.file) {
      return res.status(400).json({ error: 'No .blend file uploaded' });
    }

    var file = req.file;
    var ext = (file.originalname || '').split('.').pop().toLowerCase();
    if (ext !== 'blend') {
      return res.status(400).json({ error: 'Only .blend files are supported. Got: .' + ext });
    }

    console.log('[BLEEVR] Converting: ' + file.originalname + ' (' + (file.size / 1024 / 1024).toFixed(1) + 'MB)');

    convertBlend(file.buffer, file.originalname, {
      format: req.body.format || 'glb',
      optimize: req.body.optimize !== 'false',
    }, function(err, result) {
      if (err) {
        console.error('[BLEEVR] Conversion failed:', err.message);
        return res.status(500).json({ error: err.message });
      }
      console.log('[BLEEVR] ✓ Converted: ' + result.originalName + ' → ' + (result.size / 1024).toFixed(1) + 'KB ' + result.stats.compression);
      res.json(result);
    });
  });

  console.log('[BLEEVR] Bridge routes registered — /api/bleevr/health, /api/bleevr/bridge-status, /api/bleevr/convert');
};

module.exports.convertBlend = convertBlend;
