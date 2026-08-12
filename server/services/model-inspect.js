'use strict';
/* model-inspect.js — look INSIDE a 3D model, not just at its size.
 *
 * ─── WHY ─────────────────────────────────────────────────────────────────────────
 * The asset system knows every model's bytes and nothing about its contents. That is
 * how jelbean_ship.glb sat here as "17.8 MB" until someone read it by hand and found
 * it was 25,548 triangles of ship plus AN ENTIRE SECOND SOLAR SYSTEM — a second Earth,
 * a second Moon and an 8K starmap — which is where the 17.8 MB actually went
 * (field-jelbean.js, and rnd/VESSEL-RND.md for what it implies). A number cannot tell
 * you that. A parse can.
 *
 * ─── HOW, AND WHY IT IS CHEAP ────────────────────────────────────────────────────
 * GLB is a documented container: a 12-byte header, then chunks. Chunk 0 is JSON — the
 * whole scene graph, materials, extensions and image references — and chunk 1 is the
 * binary payload, which is nearly all of the file. So a full structural read only needs
 * the header plus the JSON chunk. Inspecting a 17.8 MB model reads about 100 KB and
 * never touches the geometry. No three.js, no GPU, no full read.
 *
 * ─── WHAT IT ANSWERS THAT SIZE CANNOT ────────────────────────────────────────────
 *   · is the payload GEOMETRY or TEXTURES?  (the jellybean's bulk was textures)
 *   · which material extensions each SURFACE's loader silently ignores — reported per
 *     loader, because "unsupported" means nothing without saying by whom. field-jelbean.js
 *     recorded this by hand for r128 (clearcoat and transmission survive; anisotropy, ior,
 *     specular and emissive_strength do not). Now it is automatic, and it also shows that
 *     the forge's newer loader drops NONE of them — so the same model renders differently
 *     in the two surfaces, which nothing else on this box states.
 *   · how many meshes, materials, nodes, images
 *   · does one file contain several unrelated scenes
 *
 * It REPORTS. It never rewrites a model, because a lossy "optimisation" of someone
 * else's export is not ours to make silently.
 *
 *   GET /api/assets/inspect?pool=<id>&name=<file.glb|gltf>
 */
const fs = require('fs');
const path = require('path');

const HEAD = 12;
const JSON_CHUNK = 0x4e4f534a;          // 'JSON'
const MAX_JSON = 32 * 1024 * 1024;      // a manifest larger than this is not a manifest

/* SUPPORT IS PER-LOADER, and the two vendored loaders on this box differ a lot. My first
 * pass had one list called R128_SUPPORTED and it was WRONG in both directions: it omitted
 * EXT_texture_webp, which BOTH loaders support, so the fleet scan reported 22 models as
 * losing their textures when nothing was lost. A tool that cries wolf 22 times gets
 * ignored the once it is right. Measured by grepping the actual vendored files:
 *
 *   public/farmforge/lib/vendor/GLTFLoader.js          (r128 — dreamfield)
 *   public/vendor/three168/addons/loaders/GLTFLoader.js (0.168 — forge)
 *
 * The consequence is worth stating plainly, because nothing else here says it: THE SAME
 * MODEL RENDERS DIFFERENTLY IN THE TWO SURFACES. The forge's loader is ~40 versions newer
 * and understands the modern PBR material set; the dreamfield's r128 parses those
 * extensions and ignores them, so an export authored with specular/ior/emissive strength
 * looks flatter there and it is a loader limit, not a lost export. */
const LOADERS = {
  // both
  KHR_materials_clearcoat: ['r128', '0.168'],
  KHR_materials_transmission: ['r128', '0.168'],
  EXT_texture_webp: ['r128', '0.168'],
  EXT_meshopt_compression: ['r128', '0.168'],
  KHR_draco_mesh_compression: ['r128', '0.168'],
  KHR_texture_basisu: ['r128', '0.168'],
  KHR_texture_transform: ['r128', '0.168'],
  KHR_lights_punctual: ['r128', '0.168'],
  KHR_materials_unlit: ['r128', '0.168'],
  KHR_mesh_quantization: ['r128', '0.168'],
  // 0.168 only — the modern PBR set the dreamfield's r128 silently drops
  KHR_materials_emissive_strength: ['0.168'],
  KHR_materials_specular: ['0.168'],
  KHR_materials_ior: ['0.168'],
  KHR_materials_anisotropy: ['0.168'],
  KHR_materials_volume: ['0.168'],
  KHR_materials_sheen: ['0.168'],
  KHR_materials_iridescence: ['0.168'],
};
const supportedBy = (ext, loader) => (LOADERS[ext] || []).indexOf(loader) !== -1;

function readChunk(fd, offset, length) {
  const buf = Buffer.alloc(length);
  fs.readSync(fd, buf, 0, length, offset);
  return buf;
}

/* Parse a GLB far enough to describe it. Returns null for anything that is not a GLB. */
function inspectGLB(abs, fileSize) {
  const fd = fs.openSync(abs, 'r');
  try {
    const head = readChunk(fd, 0, HEAD);
    if (head.toString('ascii', 0, 4) !== 'glTF') return null;
    const version = head.readUInt32LE(4);

    // chunk 0 must be JSON per the spec; refuse to guess if it is not
    const c0 = readChunk(fd, HEAD, 8);
    const jsonLen = c0.readUInt32LE(0);
    const jsonType = c0.readUInt32LE(4);
    if (jsonType !== JSON_CHUNK || jsonLen > MAX_JSON) return null;

    const json = JSON.parse(readChunk(fd, HEAD + 8, jsonLen).toString('utf8'));
    const binLen = Math.max(0, fileSize - (HEAD + 8 + jsonLen + 8));

    // triangles, from accessor counts rather than a guess
    let tris = 0, prims = 0;
    for (const mesh of (json.meshes || [])) {
      for (const p of (mesh.primitives || [])) {
        prims++;
        const mode = p.mode == null ? 4 : p.mode;          // 4 = TRIANGLES
        if (mode !== 4) continue;
        const acc = p.indices != null ? (json.accessors || [])[p.indices]
          : (json.accessors || [])[(p.attributes || {}).POSITION];
        if (acc && acc.count) tris += Math.floor(acc.count / 3);
      }
    }

    // where the bytes actually went: embedded images vs everything else
    let imageBytes = 0;
    const views = json.bufferViews || [];
    for (const img of (json.images || [])) {
      if (img.bufferView != null && views[img.bufferView]) imageBytes += views[img.bufferView].byteLength || 0;
    }

    const used = json.extensionsUsed || [];
    // reported per loader, because "unsupported" has no meaning without saying by whom
    const droppedByR128 = used.filter((e) => !supportedBy(e, 'r128'));
    const droppedBy168 = used.filter((e) => !supportedBy(e, '0.168'));
    const unknown = used.filter((e) => !LOADERS[e]);

    return {
      format: 'glb', version,
      nodes: (json.nodes || []).length,
      meshes: (json.meshes || []).length,
      primitives: prims,
      materials: (json.materials || []).length,
      images: (json.images || []).length,
      scenes: (json.scenes || []).length,
      animations: (json.animations || []).length,
      triangles: tris,
      bytes: { total: fileSize, json: jsonLen, binary: binLen, images: imageBytes },
      // THE JELLYBEAN QUESTION, answered automatically
      payload: imageBytes > binLen * 0.5 ? 'mostly textures' : 'mostly geometry',
      extensionsUsed: used,
      // the same model, seen by each surface's own loader
      dropped: { 'r128 (dreamfield)': droppedByR128, '0.168 (forge)': droppedBy168 },
      unknownToThisTool: unknown,
      rendersDifferentlyAcrossSurfaces: droppedByR128.length !== droppedBy168.length,
      nodeNames: (json.nodes || []).map((n) => n.name).filter(Boolean).slice(0, 60),
    };
  } finally { fs.closeSync(fd); }
}

module.exports = function (app, WORKSPACE_DIR) {
  const POOLS = {
    library: path.join(WORKSPACE_DIR, 'library-uploads'),
    uploads: path.join(WORKSPACE_DIR, 'uploads'),
    assets: path.join(WORKSPACE_DIR, 'assets'),
    scenes: '/var/www/scenes',
  };

  function resolveSafe(pool, name) {
    const dir = POOLS[pool];
    if (!dir) return null;
    const parts = String(name || '').split('/').filter(Boolean).map((p) => path.basename(p));
    if (!parts.length || parts.length > 2) return null;
    const abs = path.join(dir, ...parts);
    if (!abs.startsWith(dir + path.sep)) return null;
    return abs;
  }

  app.get('/api/assets/inspect', (req, res) => {
    const abs = resolveSafe(String(req.query.pool || ''), String(req.query.name || ''));
    if (!abs) return res.status(400).json({ error: 'unknown pool or bad name' });
    let st;
    try { st = fs.statSync(abs); } catch (e) { return res.status(404).json({ error: 'not found' }); }
    if (!st.isFile()) return res.status(400).json({ error: 'not a file' });
    if (!/\.(glb|gltf)$/i.test(abs)) return res.status(415).json({ error: 'only .glb / .gltf can be inspected' });

    try {
      const out = inspectGLB(abs, st.size);
      if (!out) return res.status(422).json({ error: 'not a parseable GLB (a .gltf with external buffers is not supported yet)' });
      res.json(out);
    } catch (e) { res.status(500).json({ error: 'inspect failed: ' + e.message }); }
  });
};

/* Exposed so shell-rig can read node transforms without a SECOND GLB parser. Two readers
 * of the same container is how they drift apart — the asset-hash/gallery pair computed the
 * same sha256 in two encodings for a month without recognising each other. */
function readJSON(abs) {
  const fd = fs.openSync(abs, 'r');
  try {
    if (readChunk(fd, 0, HEAD).toString('ascii', 0, 4) !== 'glTF') return null;
    const c0 = readChunk(fd, HEAD, 8);
    const jsonLen = c0.readUInt32LE(0);
    if (c0.readUInt32LE(4) !== JSON_CHUNK || jsonLen > MAX_JSON) return null;
    return JSON.parse(readChunk(fd, HEAD + 8, jsonLen).toString('utf8'));
  } finally { fs.closeSync(fd); }
}

module.exports.readJSON = readJSON;
module.exports.inspectGLB = inspectGLB;
module.exports.LOADERS = LOADERS;
