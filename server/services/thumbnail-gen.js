#!/usr/bin/env node
/**
 * Thumbnail generator — creates placeholder thumbnails for GLB scenes.
 * Uses GLB metadata + procedural canvas generation (no Blender needed).
 */
const fs = require('fs');
const path = require('path');
const { createCanvas } = require('canvas');

const SCENES_DIR = '/var/www/scenes';
const THUMBS_DIR = path.join(SCENES_DIR, 'thumbnails');

if (!fs.existsSync(THUMBS_DIR)) {
  fs.mkdirSync(THUMBS_DIR, { recursive: true });
}

function readGLBHeader(filepath) {
  try {
    const buf = fs.readFileSync(filepath);
    if (buf.length < 12) return null;
    const magic = buf.readUInt32LE(0);
    if (magic !== 0x676C5446) return null;
    const version = buf.readUInt32LE(4);
    const totalLength = buf.readUInt32LE(8);
    
    // Read JSON chunk for mesh count
    let offset = 12;
    let jsonData = null;
    while (offset < buf.length - 8) {
      const chunkLength = buf.readUInt32LE(offset);
      const chunkType = buf.readUInt32LE(offset + 4);
      if (chunkType === 0x4E4F534A) { // JSON
        jsonData = JSON.parse(buf.slice(offset + 8, offset + 8 + chunkLength).toString());
        break;
      }
      offset += 8 + chunkLength;
    }
    
    let meshCount = 0;
    if (jsonData) {
      if (jsonData.meshes) meshCount = jsonData.meshes.length;
      if (jsonData.nodes) {
        for (const node of jsonData.nodes) {
          if (node.mesh !== undefined) meshCount++;
        }
      }
    }
    
    return { version, size: buf.length, meshCount };
  } catch (e) {
    return null;
  }
}

function generateThumbnail(sceneName, metadata) {
  const w = 512, h = 320;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#08090a');
  grad.addColorStop(0.5, '#1a1a2e');
  grad.addColorStop(1, '#16213e');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Grid pattern
  ctx.strokeStyle = '#ffffff08';
  ctx.lineWidth = 1;
  for (let x = 0; x < w; x += 32) {
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let y = 0; y < h; y += 32) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // Center hexagon
  const cx = w / 2, cy = h / 2 - 20;
  ctx.fillStyle = '#7170ff33';
  ctx.strokeStyle = '#7170ff88';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3 - Math.PI / 2;
    const x = cx + 40 * Math.cos(angle);
    const y = cy + 40 * Math.sin(angle);
    i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill(); ctx.stroke();

  // Scene name
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 18px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sceneName.substring(0, 30), cx, cy + 80);

  // Metadata
  if (metadata) {
    const sizeMB = (metadata.size / 1024 / 1024).toFixed(1);
    ctx.fillStyle = '#888';
    ctx.font = '12px Inter, sans-serif';
    ctx.fillText(`${metadata.meshCount || '?'} meshes · ${sizeMB} MB · GLB v${metadata.version}`, cx, cy + 100);
  }

  // Corner badge
  ctx.fillStyle = '#7170ff44';
  ctx.fillRect(w - 60, 8, 52, 20);
  ctx.fillStyle = '#a78bfa';
  ctx.font = '9px monospace';
  ctx.fillText('BLEEVR', w - 30, 22);

  return canvas.toBuffer('image/png');
}

// Generate for all GLBs without existing thumbnails
function processAll() {
  if (!fs.existsSync(SCENES_DIR)) return;
  
  const files = fs.readdirSync(SCENES_DIR).filter(f => f.endsWith('.glb'));
  let generated = 0;
  
  for (const f of files) {
    const thumbName = f.replace(/\.glb$/, '.png');
    const thumbPath = path.join(THUMBS_DIR, thumbName);
    
    if (fs.existsSync(thumbPath)) continue; // Skip existing
    
    const glbPath = path.join(SCENES_DIR, f);
    const meta = readGLBHeader(glbPath);
    const sceneName = f.replace(/\.glb$/, '').replace(/_/g, ' ');
    
    console.log(`[thumbnails] Generating: ${sceneName} (${meta ? meta.meshCount + ' meshes' : 'unknown'})`);
    
    const png = generateThumbnail(sceneName, meta);
    fs.writeFileSync(thumbPath, png);
    generated++;
  }
  
  if (generated > 0) {
    console.log(`[thumbnails] Generated ${generated} thumbnails`);
  }

  // Update manifest with thumbnail URLs
  const manifestPath = path.join(SCENES_DIR, 'scenes.json');
  if (fs.existsSync(manifestPath)) {
    try {
      const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
      let updated = false;
      for (const scene of manifest.scenes) {
        const glbFile = scene.url?.split('/').pop();
        if (!glbFile) continue;
        const thumbFile = glbFile?.replace(/\.(glb|gltf)$/, '.png');
        const thumbUrl = `/scenes/thumbnails/${thumbFile}`;
        if (scene.thumbnail !== thumbUrl && fs.existsSync(path.join(THUMBS_DIR, thumbFile || ''))) {
          scene.thumbnail = thumbUrl;
          updated = true;
        }
      }
      if (updated) {
        fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
        console.log('[thumbnails] Manifest updated with thumbnail URLs');
      }
    } catch (e) {
      console.error('[thumbnails] Manifest update failed:', e.message);
    }
  }
}

// Run
console.log('[thumbnails] Starting thumbnail generator...');
processAll();

// Watch for new files every 30s
setInterval(processAll, 30000);
