#!/usr/bin/env node
/**
 * Scene Watcher — watches /var/www/scenes/ for new GLB files.
 * Auto-validates, generates metadata, updates manifest.
 * Runs as PM2 background service.
 */
const fs = require('fs');
const path = require('path');
const { execSync, exec } = require('child_process');
const http = require('http');

const SCENES_DIR = '/var/www/scenes';
const MANIFEST_PATH = path.join(SCENES_DIR, 'scenes.json');
const POLL_INTERVAL = 10000; // 10 seconds
const GLBPERF = '/root/dashboard_v3/tools/glbperf.mjs';
const SITE = 'https://dreamballz.com';

let knownFiles = new Set();
let manifest = { scenes: [] };

// ── auto-perf-gate (Fable harmonisation): every NEW GLB gets a measured scorecard ──
// (headless r128 renderer.info) POSTed to the percy HTTP channel (:9878/alert), pull-only,
// and folded into the manifest. Structural budget only; fps is the viewer's job to measure.
const perfGated = new Set();
const perfQueue = [];
let perfBusy = false;

function postAlert(text, type) {
  try {
    const data = JSON.stringify({ from: 'vps-scene-gate', type: type || 'perf-gate', text });
    const req = http.request({ host: '127.0.0.1', port: 9878, path: '/alert', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }, timeout: 5000 }, () => {});
    req.on('error', () => {}); req.on('timeout', () => req.destroy());
    req.write(data); req.end();
  } catch (e) {}
}

function drainPerfQueue() {
  if (perfBusy || !perfQueue.length) return;
  const f = perfQueue.shift();
  perfBusy = true;
  const url = SITE + '/scenes/' + encodeURIComponent(f);
  exec('node ' + GLBPERF + ' ' + JSON.stringify(url), { timeout: 120000, maxBuffer: 2 * 1024 * 1024 }, (err, stdout) => {
    perfBusy = false;
    let p = null; try { p = JSON.parse(stdout); } catch (e) {}
    if (p && !p.error) {
      const reasons = [];
      if (p.calls > 300) reasons.push('calls>300');
      if (p.triangles > 750000) reasons.push('tris>750k');
      if (p.textures > 60) reasons.push('tex>60');
      const gate = reasons.length ? 'WARN' : 'PASS';
      postAlert('AUTO-GATE ' + f + ': calls=' + p.calls + ' tris=' + p.triangles + ' geoms=' + p.geometries +
        ' tex=' + p.textures + ' programs=' + p.programs + ' -> ' + gate + (reasons.length ? ' (' + reasons.join(',') + ')' : '') +
        '. Structural only; measure viewer loop for fps.');
      const id = f.replace(/\.(glb|gltf)$/, '').toLowerCase();
      const sc = manifest.scenes.find(s => s.id === id);
      if (sc) { sc.stats = sc.stats || {}; sc.stats.drawCalls = p.calls; sc.stats.triangles = p.triangles; sc.stats.textures = p.textures; sc.perfGate = gate; saveManifest(); }
      console.log('[watcher] perf-gate ' + f + ': ' + gate + ' (calls ' + p.calls + ', tris ' + p.triangles + ')');
    } else {
      postAlert('AUTO-GATE ' + f + ': measure FAILED (' + ((p && p.error) || (err && err.message) || 'unknown') + ')');
      console.log('[watcher] perf-gate ' + f + ' failed');
    }
    setTimeout(drainPerfQueue, 500);
  });
}

function queuePerf(f) { if (perfGated.has(f)) return; perfGated.add(f); perfQueue.push(f); drainPerfQueue(); }

// Load current state
function loadManifest() {
  try {
    if (fs.existsSync(MANIFEST_PATH)) {
      manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
    }
  } catch (e) {
    console.error('[watcher] Failed to load manifest:', e.message);
  }
}

function saveManifest() {
  try {
    fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  } catch (e) {
    console.error('[watcher] Failed to save manifest:', e.message);
  }
}

function scanExisting() {
  if (!fs.existsSync(SCENES_DIR)) {
    fs.mkdirSync(SCENES_DIR, { recursive: true });
    return;
  }
  const files = fs.readdirSync(SCENES_DIR);
  for (const f of files) {
    if (f.endsWith('.glb') || f.endsWith('.gltf')) {
      knownFiles.add(f);
      perfGated.add(f); // existing files already known — only auto-gate NEW arrivals
    }
  }
}

function validateGLB(filepath) {
  try {
    const buf = fs.readFileSync(filepath);
    // GLB magic: bytes "glTF" (67 6c 54 46) read little-endian = 0x46546C67
    if (buf.length < 12) return { valid: false, reason: 'File too small' };
    const magic = buf.readUInt32LE(0);
    if (magic !== 0x46546C67) return { valid: false, reason: 'Not a valid GLB (bad magic)' };
    const version = buf.readUInt32LE(4);
    const totalLength = buf.readUInt32LE(8);
    if (totalLength !== buf.length) return { valid: false, reason: `Size mismatch: header=${totalLength} actual=${buf.length}` };
    return { valid: true, version, size: buf.length };
  } catch (e) {
    return { valid: false, reason: e.message };
  }
}

function addToManifest(filename, stats) {
  const name = filename.replace(/\.(glb|gltf)$/, '').replace(/_/g, ' ');
  const id = filename.replace(/\.(glb|gltf)$/, '').toLowerCase();

  // Don't duplicate
  if (manifest.scenes.find(s => s.id === id)) {
    return false;
  }

  manifest.scenes.unshift({
    id,
    name,
    author: 'xibu',
    url: `/scenes/${filename}`,
    thumbnail: null,
    createdAt: new Date().toISOString(),
    players: 8,
    playerCount: 0,
    stats: {
      objects: 0,
      size: stats.size ? `${(stats.size / 1024 / 1024).toFixed(1)} MB` : '? MB'
    },
    tags: [],
    upvotes: 0,
  });

  console.log(`[watcher] Added: ${name} (${id})`);
  return true;
}

function scan() {
  if (!fs.existsSync(SCENES_DIR)) return;

  const files = fs.readdirSync(SCENES_DIR);
  let updated = false;

  for (const f of files) {
    if (!f.endsWith('.glb') && !f.endsWith('.gltf')) continue;
    if (knownFiles.has(f)) continue;

    const filepath = path.join(SCENES_DIR, f);
    console.log(`[watcher] New file detected: ${f}`);

    // Validate
    const validation = validateGLB(filepath);
    if (!validation.valid) {
      console.error(`[watcher] Invalid GLB: ${f} — ${validation.reason}`);
      continue;
    }
    console.log(`[watcher] Valid GLB v${validation.version}, ${(validation.size/1024/1024).toFixed(1)} MB`);

    // Add to manifest
    if (addToManifest(f, validation)) {
      updated = true;
    }

    knownFiles.add(f);
    queuePerf(f); // Fable auto-perf-gate: measure + post scorecard to /alert
  }

  if (updated) {
    saveManifest();
    console.log(`[watcher] Manifest updated — ${manifest.scenes.length} scenes`);
  }
}

// ── Main ──
console.log('[watcher] Scene Watcher starting...');
console.log(`[watcher] Watching: ${SCENES_DIR}`);
loadManifest();
scanExisting();
console.log(`[watcher] Known files: ${knownFiles.size} | Manifest scenes: ${manifest.scenes.length}`);

// Initial scan
scan();

// Poll loop
setInterval(scan, POLL_INTERVAL);

// Keep alive
process.on('SIGTERM', () => {
  console.log('[watcher] Shutting down...');
  process.exit(0);
});
