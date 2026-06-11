// AI scene generator — POST /api/ai/scene
// Claude designs a primitive-object spec (structured outputs), we convert it to
// Three.js ObjectLoader JSON and persist it per-room in ai-scene.json. This file
// is deliberately SEPARATE from the editor scene.json (often 100MB+) so this
// path never has to read or parse that file. Clients apply both on load.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Anthropic = require('@anthropic-ai/sdk');
const { rateLimit } = require('../auth');

const MODEL = 'claude-opus-4-8';
const MAX_GROUPS = 12;           // generations kept per room (oldest dropped)
const MAX_OBJECTS_PER_GEN = 40;
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];

const GEOMETRY_DEFS = {
  box:      { type: 'BoxGeometry', width: 1, height: 1, depth: 1 },
  sphere:   { type: 'SphereGeometry', radius: 0.5, widthSegments: 24, heightSegments: 16 },
  cylinder: { type: 'CylinderGeometry', radiusTop: 0.5, radiusBottom: 0.5, height: 1, radialSegments: 24 },
  cone:     { type: 'ConeGeometry', radius: 0.5, height: 1, radialSegments: 24 },
  torus:    { type: 'TorusGeometry', radius: 0.5, tube: 0.2, radialSegments: 16, tubularSegments: 32 },
  plane:    { type: 'PlaneGeometry', width: 1, height: 1 }
};

const SPEC_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['objects'],
  properties: {
    objects: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['shape', 'name', 'position', 'rotation', 'scale', 'color'],
        properties: {
          shape: { type: 'string', enum: ['box', 'sphere', 'cylinder', 'cone', 'torus', 'plane'] },
          name: { type: 'string' },
          position: { type: 'array', items: { type: 'number' } },
          rotation: { type: 'array', items: { type: 'number' } },
          scale: { type: 'array', items: { type: 'number' } },
          color: { type: 'string' },
          roughness: { type: 'number' },
          metalness: { type: 'number' },
          emissive: { type: 'boolean' }
        }
      }
    }
  }
};

const SYSTEM_PROMPT = [
  'You are the scene generator for World-Tree OS, a multiplayer 3D world built on Three.js.',
  'Given a user request, design a set of primitive objects that build the described scene.',
  'World rules:',
  '- Units are meters. The ground plane is at y=0. Players are ~1.7m tall and spawn at (0, 1, 6) facing -Z, toward the origin.',
  '- Place the composition around the origin within a 25m radius. Keep the spawn area near (0, 0, 6) clear.',
  '- An object resting on the ground needs position.y equal to half its final height (scale.y/2 for a box, scale.y*0.5 for a sphere of base radius 0.5).',
  '- Base geometry sizes before scale: box 1x1x1, sphere radius 0.5, cylinder radius 0.5 height 1, cone radius 0.5 height 1, torus radius 0.5 tube 0.2, plane 1x1 vertical (rotate x by -1.5708 for a floor).',
  '- rotation is Euler XYZ in radians. position/rotation/scale are arrays of exactly 3 numbers.',
  '- color is a hex string like "#8a5a2b". roughness and metalness are 0..1. emissive true makes the object glow in its color (lamps, fires, crystals, screens).',
  '- Use at most ' + MAX_OBJECTS_PER_GEN + ' objects. Build recognizable structures by combining primitives: walls from stretched boxes, trees from cylinder trunks + cone or sphere canopies, lamps from a cylinder post + emissive sphere.',
  'Compose with care: vary sizes, overlap parts slightly so structures look connected, keep a coherent palette.'
].join('\n');

// ── helpers ────────────────────────────────────────────────────────────────

function num(v, def, min, max) {
  const n = typeof v === 'number' && isFinite(v) ? v : def;
  return Math.min(max, Math.max(min, n));
}

function vec3(v, def, min, max) {
  const a = Array.isArray(v) ? v : [];
  return [num(a[0], def, min, max), num(a[1], def, min, max), num(a[2], def, min, max)];
}

function colorInt(hex) {
  const m = typeof hex === 'string' && hex.match(/^#?([0-9a-f]{6})$/i);
  return m ? parseInt(m[1], 16) : 0x9ca3af;
}

// Equivalent of THREE.Matrix4.compose(position, quatFromEulerXYZ, scale).toArray()
function composeMatrix(p, r, s) {
  const c1 = Math.cos(r[0] / 2), s1 = Math.sin(r[0] / 2);
  const c2 = Math.cos(r[1] / 2), s2 = Math.sin(r[1] / 2);
  const c3 = Math.cos(r[2] / 2), s3 = Math.sin(r[2] / 2);
  const x = s1 * c2 * c3 + c1 * s2 * s3;
  const y = c1 * s2 * c3 - s1 * c2 * s3;
  const z = c1 * c2 * s3 + s1 * s2 * c3;
  const w = c1 * c2 * c3 - s1 * s2 * s3;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * s[0], (xy + wz) * s[0], (xz - wy) * s[0], 0,
    (xy - wz) * s[1], (1 - (xx + zz)) * s[1], (yz + wx) * s[1], 0,
    (xz + wy) * s[2], (yz - wx) * s[2], (1 - (xx + yy)) * s[2], 0,
    p[0], p[1], p[2], 1
  ];
}

// Convert a validated spec into ObjectLoader-format pieces.
function specToGroup(spec, prompt) {
  const geometries = [];
  const geoBy = {};
  const materials = [];
  const children = [];
  const objects = (spec.objects || []).slice(0, MAX_OBJECTS_PER_GEN);

  for (const o of objects) {
    const def = GEOMETRY_DEFS[o.shape];
    if (!def) continue;
    if (!geoBy[o.shape]) {
      geoBy[o.shape] = crypto.randomUUID();
      geometries.push(Object.assign({ uuid: geoBy[o.shape] }, def));
    }
    const matUuid = crypto.randomUUID();
    const mat = {
      uuid: matUuid,
      type: 'MeshStandardMaterial',
      color: colorInt(o.color),
      roughness: num(o.roughness, 0.7, 0, 1),
      metalness: num(o.metalness, 0.1, 0, 1)
    };
    if (o.shape === 'plane') mat.side = 2; // DoubleSide
    if (o.emissive === true) {
      mat.emissive = mat.color;
      mat.emissiveIntensity = 1.2;
    }
    materials.push(mat);
    children.push({
      uuid: crypto.randomUUID(),
      type: 'Mesh',
      name: String(o.name || o.shape).slice(0, 64),
      layers: 1,
      matrix: composeMatrix(
        vec3(o.position, 0, -100, 100),
        vec3(o.rotation, 0, -Math.PI * 4, Math.PI * 4),
        vec3(o.scale, 1, 0.01, 60)
      ),
      castShadow: true,
      receiveShadow: true,
      geometry: geoBy[o.shape],
      material: matUuid
    });
  }

  const group = {
    uuid: crypto.randomUUID(),
    type: 'Group',
    name: ('AI · ' + String(prompt).slice(0, 48)).trim(),
    layers: 1,
    matrix: IDENTITY,
    userData: { aiPrompt: String(prompt).slice(0, 500), aiCreatedAt: new Date().toISOString() },
    children
  };
  return { geometries, materials, group };
}

function emptyAiScene() {
  return {
    format: 'threejs-editor-scene',
    generator: 'worldtree-ai',
    scene: {
      metadata: { version: 4.5, type: 'Object', generator: 'WorldTree.AI' },
      geometries: [],
      materials: [],
      object: { uuid: crypto.randomUUID(), type: 'Group', name: 'AI-Objects', layers: 1, matrix: IDENTITY, children: [] }
    }
  };
}

function loadAiScene(file) {
  if (!fs.existsSync(file)) return emptyAiScene();
  try {
    const data = JSON.parse(fs.readFileSync(file, 'utf8'));
    if (data && data.scene && data.scene.object) return data;
  } catch (e) { /* corrupted — start fresh */ }
  return emptyAiScene();
}

function saveAiScene(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf8');
  fs.renameSync(tmp, file);
}

// Drop oldest generations over the cap, then garbage-collect geometries and
// materials no longer referenced by any remaining mesh.
function pruneAiScene(scene) {
  const root = scene.object;
  while (root.children.length > MAX_GROUPS) root.children.shift();
  const usedGeo = new Set();
  const usedMat = new Set();
  for (const g of root.children) {
    for (const m of (g.children || [])) {
      usedGeo.add(m.geometry);
      usedMat.add(m.material);
    }
  }
  scene.geometries = scene.geometries.filter(g => usedGeo.has(g.uuid));
  scene.materials = scene.materials.filter(m => usedMat.has(m.uuid));
}

// Exposed for direct testing: prompt -> validated spec from Claude.
async function generateSpec(prompt) {
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const response = await client.messages.create({
    model: MODEL,
    max_tokens: 16000,
    thinking: { type: 'adaptive' },
    system: SYSTEM_PROMPT,
    messages: [{ role: 'user', content: prompt }],
    output_config: { format: { type: 'json_schema', schema: SPEC_SCHEMA } }
  });
  if (response.stop_reason === 'refusal') {
    const err = new Error('The AI declined this request.');
    err.statusCode = 422;
    throw err;
  }
  if (response.stop_reason === 'max_tokens') {
    const err = new Error('AI output was truncated — try a simpler description.');
    err.statusCode = 502;
    throw err;
  }
  const text = (response.content.find(b => b.type === 'text') || {}).text || '';
  const spec = JSON.parse(text);
  spec._usage = response.usage;
  return spec;
}

module.exports = function (app, ROOMS_DIR, rooms, broadcastToRoom) {
  const aiLimiter = rateLimit({ windowMs: 60 * 1000, max: 5 });

  const aiScenePath = (slug) => path.join(ROOMS_DIR, slug, 'ai-scene.json');

  // Generate objects from a prompt and add them to the room's AI scene
  app.post('/api/ai/scene', aiLimiter, async (req, res) => {
    const { slug, prompt } = req.body || {};
    if (!rooms[slug]) return res.status(404).json({ error: 'Room not found' });
    if (typeof prompt !== 'string' || prompt.trim().length < 4 || prompt.length > 500) {
      return res.status(400).json({ error: 'Prompt must be 4-500 characters.' });
    }
    if (!process.env.ANTHROPIC_API_KEY) {
      return res.status(503).json({ error: 'AI is not configured on this server.' });
    }
    try {
      const spec = await generateSpec(prompt.trim());
      const pieces = specToGroup(spec, prompt.trim());
      if (!pieces.group.children.length) {
        return res.status(502).json({ error: 'AI returned no usable objects — try rephrasing.' });
      }
      const file = aiScenePath(slug);
      const data = loadAiScene(file);
      data.scene.geometries.push(...pieces.geometries);
      data.scene.materials.push(...pieces.materials);
      data.scene.object.children.push(pieces.group);
      pruneAiScene(data.scene);
      data.updatedAt = new Date().toISOString();
      const roomDir = path.join(ROOMS_DIR, slug);
      if (!fs.existsSync(roomDir)) fs.mkdirSync(roomDir, { recursive: true });
      saveAiScene(file, data);
      broadcastToRoom(slug, { type: 'room-scene-refresh', slug });
      res.json({
        success: true,
        objectCount: pieces.group.children.length,
        groupName: pieces.group.name,
        usage: spec._usage ? { input: spec._usage.input_tokens, output: spec._usage.output_tokens } : null
      });
    } catch (e) {
      const status = e.statusCode || e.status || 500;
      console.error('[ai] scene generation failed:', e.message);
      res.status(status >= 400 && status < 600 ? status : 500).json({ error: 'AI generation failed: ' + e.message });
    }
  });

  // Fetch a room's AI scene (small file — safe to send directly)
  app.get('/api/ai/scene/:slug', (req, res) => {
    if (!rooms[req.params.slug]) return res.status(404).json({ error: 'Room not found' });
    const file = aiScenePath(req.params.slug);
    if (!fs.existsSync(file)) return res.json({ scene: null });
    res.type('application/json');
    res.sendFile(file, (e) => {
      if (e && !res.headersSent) res.status(500).json({ error: 'Failed to read AI scene: ' + e.message });
    });
  });

  // Clear a room's AI objects
  app.delete('/api/ai/scene/:slug', (req, res) => {
    if (!rooms[req.params.slug]) return res.status(404).json({ error: 'Room not found' });
    const file = aiScenePath(req.params.slug);
    try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (e) {
      return res.status(500).json({ error: 'Failed to clear: ' + e.message });
    }
    broadcastToRoom(req.params.slug, { type: 'room-scene-refresh', slug: req.params.slug });
    res.json({ success: true });
  });
};

module.exports.generateSpec = generateSpec;
module.exports.specToGroup = specToGroup;
