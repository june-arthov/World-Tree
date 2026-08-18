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

function budgetOf(json) {
  /* DRAW CALLS — the number that decides whether a vessel is flyable, and nobody had asked.
   * I flagged "1,356 meshes is ~1,356 draw calls unless merged or instanced" twice and never
   * measured it. Now that these ships are about to be inhabited, guessing is not good enough.
   *
   * A draw call is issued per PRIMITIVE, not per mesh, and consecutive primitives sharing a
   * material can be merged into one. So the useful pair is: what it costs now, and what it
   * would cost merged by material. The gap between them is the win available without
   * touching the art.
   *
   * Counted from the JSON chunk, so this stays a ~100KB read. It is a STRUCTURAL estimate,
   * not a frame capture: the renderer may batch further, and skinned or transparent parts
   * break batching in ways this cannot see. Labelled an estimate for that reason — a
   * confident wrong number here would send someone optimising the wrong model. */
  /* MERGING IS NOT FREE, AND SAYING "SAVABLE" WITHOUT THIS WOULD BE THE SAME LIE AGAIN.
   * Merging meshes fuses their transforms, so anything that MOVES INDEPENDENTLY cannot be
   * merged: animation targets, and their ancestors, must stay separate. xela_v3 carries 15
   * animations, so a flat "1,336 savable" would have sent someone to destroy a working
   * camera rig in pursuit of a number I printed. Animated nodes are excluded and counted
   * separately, so the figure is what is ACTUALLY safe to merge. */
  const animatedNodes = new Set();
  for (const a of (json.animations || [])) {
    for (const c of (a.channels || [])) {
      const t = c.target && c.target.node;
      if (t != null) animatedNodes.add(t);
    }
  }
  // an ancestor of an animated node also moves it, so it cannot be merged away either
  const parentOf = {};
  (json.nodes || []).forEach((n, i) => (n.children || []).forEach((c) => { parentOf[c] = i; }));
  for (const start of [...animatedNodes]) {
    let cur = parentOf[start];
    let guard = 0;
    while (cur != null && guard++ < 64) { animatedNodes.add(cur); cur = parentOf[cur]; }
  }

  const byMaterial = {};
  let drawCalls = 0, animatedDraws = 0;
  (json.nodes || []).forEach((node, idx) => {
    if (node.mesh == null) return;
    const mesh = (json.meshes || [])[node.mesh];
    const moves = animatedNodes.has(idx);
    for (const p of ((mesh && mesh.primitives) || [])) {
      drawCalls++;
      if (moves) { animatedDraws++; return; }          // must stay its own draw call
      const k = p.material == null ? 'none' : String(p.material);
      byMaterial[k] = (byMaterial[k] || 0) + 1;
    }
  });
  /* ONE TRANSMISSION MATERIAL DOUBLES THE WHOLE SCENE, and no manifest arithmetic can see it.
   * Measured against three r168's own renderer.info — ground truth, not my estimate:
   *
   *   xela_v3  manifest 1,357 draw calls  ->  ACTUAL 2,712  (573,253 triangles, also 2x)
   *   joined   manifest    43 draw calls  ->  ACTUAL    84
   *
   * Exactly 2x in both cases, caused by ONE material out of twenty carrying
   * KHR_materials_transmission: three.js renders a separate full-scene pass into a
   * transmission render target, so every object is drawn twice. The jellybean has THREE such
   * materials, one literally named "glass".
   *
   * This is what the "structural estimate, not a frame capture" caveat was protecting against.
   * The caveat was right; now the mechanism and the magnitude are known, so it can be REPORTED
   * rather than merely disclaimed. A glass canopy on a cockpit ship costs the entire scene
   * twice, which is something whoever builds the cockpit has to know before they ship it. */
  const mats = json.materials || [];
  const transmissive = mats.filter((mt) => (mt.extensions || {}).KHR_materials_transmission);
  const doublesScene = transmissive.length > 0;

  const distinctMaterials = Object.keys(byMaterial).length;
  const actual = doublesScene ? drawCalls * 2 : drawCalls;
  const mergeable = Object.values(byMaterial).filter((n) => n > 1)
    .reduce((sum, n) => sum + (n - 1), 0);
  const budget = {
    drawCallsEstimated: drawCalls,
    ifMergedByMaterial: distinctMaterials + animatedDraws,
    savableByMerging: mergeable,
    mustStaySeparate: animatedDraws,
    distinctMaterials,
    // the honest verdict band, from mobile-first budgets — this is a game-dev call, so it
    // is stated rather than left for the reader to guess at
    // the honest number a GPU will actually issue, not the manifest's arithmetic
    drawCallsActual: doublesScene ? drawCalls * 2 : drawCalls,
    transmission: { materials: transmissive.length,
      named: transmissive.map((mt) => mt.name).filter(Boolean).slice(0, 6),
      doublesScene,
      note: doublesScene
        ? 'One or more materials use KHR_materials_transmission, so three.js renders a SECOND '
          + 'full-scene pass into a transmission target — every draw call and triangle counts '
          + 'twice. Verified against renderer.info: xela_v3 measured 2,712 calls where the '
          + 'manifest implies 1,357.'
        : 'No transmission — one pass.' },
    // bands judged on the ACTUAL number, or a glass-canopy ship reads as half its true cost
    verdict: actual <= 100 ? 'comfortable on mobile'
      : actual <= 300 ? 'workable; watch it on mobile'
        : actual <= 800 ? 'heavy — merge before shipping to a headset'
          : 'very heavy — this will cost frames on any device',
    basis: 'One draw call per primitive; primitives sharing a material can merge, EXCEPT '
      + 'animated nodes and their ancestors, which move independently and are excluded from '
      + 'the savable figure (' + animatedDraws + ' here). STRUCTURAL ESTIMATE from the glTF '
      + 'manifest, not a frame capture — the renderer may batch further, and skinning or '
      + 'transparency can break batching in ways this cannot see.',
  };
  return budget;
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

    const budget = budgetOf(json);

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
      budget,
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

module.exports.budgetOf = budgetOf;
module.exports.readJSON = readJSON;
module.exports.inspectGLB = inspectGLB;
module.exports.LOADERS = LOADERS;
