'use strict';
/* shell-rig.js — CAN THIS MODEL BE INHABITED, AND WHERE DOES THE PILOT GO?
 *
 * ─── THE POINT ───────────────────────────────────────────────────────────────────
 * devterm and Merlin are building dreamfield cockpits. A cockpit has to put you
 * SOMEWHERE — a seat position, an eye height, a facing. Today that number is typed in
 * by hand per vessel, which means every new shell is a bespoke integration and a
 * stranger's ship cannot be flown at all.
 *
 * It turns out it does not have to be typed. rnd/VESSEL-RND.md noticed that the
 * jellybean's export carries twenty-nine named parts — SEAT, DOOR, EYES, GLASFACE,
 * SOCKETS, BACKBOOSTER, FACE LIP, tophead — and called it a taxonomy rather than a mesh
 * dump. That taxonomy is a RIG THAT ALREADY EXISTS. Master authored it in Blender months
 * ago; nothing has ever read it back.
 *
 * So this reads it back. Node transforms live in the GLB's JSON chunk, so the pilot
 * position of a 17MB ship is derivable from ~100KB without loading one triangle.
 *
 * ─── WHAT IS DERIVED VS WHAT IS ABSENT ───────────────────────────────────────────
 * Everything here is either read from the author's own naming or marked absent. It never
 * invents a seat. A vessel with no SEAT node reports `seat: null` and `rigged: false`,
 * because a guessed seat puts a pilot's head inside the hull and the failure only shows
 * up once someone is wearing it — the same reason UNFORGED beats a faked score elsewhere.
 *
 * FACING is inferred, and labelled `inferred` rather than `authored`, because it comes
 * from the geometry of the author's own vocabulary: thrust parts sit at the back, face
 * parts at the front, so FACE-minus-THRUST points forward. That is a real structural
 * signal, but it is an inference and it says so. If a vessel names neither, facing is
 * null rather than a default +Z that would silently fly ships backwards.
 *
 * SCENERY is excluded before anything is measured, using the median-extent rule from
 * public/loadercheck: the jellybean's bounding box contains a second Earth, a second Moon
 * and an 8K starmap, so its raw bbox describes a solar system rather than a ship. A seat
 * height measured against that bbox would be meaningless.
 *
 *   GET /api/assets/shell?pool=<id>&name=<file.glb>
 */
const fs = require('fs');
const path = require('path');
const inspectMod = require('./model-inspect');

/* The vocabulary master actually used, not one I invented. Matched case-insensitively on
 * word-ish boundaries so "backwings" does not match "wing" as a seat, and "SEAT" matches
 * "seat.001" (Blender's duplicate suffix) without matching "seated_figure". */
const VOCAB = {
  seat: [/\bseat\b/i, /\bcockpit\b/i, /\bpilot\b/i, /\bchair\b/i],
  eyes: [/\beyes?\b/i, /\bcamera\b/i, /\bviewpoint\b/i],
  door: [/\bdoor\b/i, /\bhatch\b/i, /\bairlock\b/i, /\bentry\b/i],
  canopy: [/\bglas?face\b/i, /\bcanopy\b/i, /\bwindshield\b/i, /\bscreenface\b/i],
  socket: [/\bsockets?\b/i, /\bport\b/i, /\bmount\b/i],
  thrust: [/booster/i, /thrust/i, /\bengine\b/i, /\bnozzle\b/i, /\bexhaust\b/i],
  face: [/\bface\b/i, /\btophead\b/i, /\bhead\b/i, /\bnose\b/i, /\bmouth\b/i, /\blip\b/i],
};

// ── minimal 4x4 column-major maths, enough to resolve world transforms ──────────────
function identity() { return [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; }
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return o;
}
function fromTRS(t, q, s) {
  const [x, y, z, w] = q, [sx, sy, sz] = s;
  const x2 = x + x, y2 = y + y, z2 = z + z;
  const xx = x * x2, xy = x * y2, xz = x * z2;
  const yy = y * y2, yz = y * z2, zz = z * z2;
  const wx = w * x2, wy = w * y2, wz = w * z2;
  return [
    (1 - (yy + zz)) * sx, (xy + wz) * sx, (xz - wy) * sx, 0,
    (xy - wz) * sy, (1 - (xx + zz)) * sy, (yz + wx) * sy, 0,
    (xz + wy) * sz, (yz - wx) * sz, (1 - (xx + yy)) * sz, 0,
    t[0], t[1], t[2], 1,
  ];
}
function nodeLocal(n) {
  if (Array.isArray(n.matrix) && n.matrix.length === 16) return n.matrix.slice();
  return fromTRS(n.translation || [0, 0, 0], n.rotation || [0, 0, 0, 1], n.scale || [1, 1, 1]);
}
const originOf = (m) => [m[12], m[13], m[14]];
function xform(m, p) {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
  ];
}

/* WHERE A PART ACTUALLY IS. First version used the node's own origin and every part in the
 * jellybean came back [0,0,0] with a facing of straight up — because Blender APPLIES
 * transforms on export, so node translations are identity and the real position lives in
 * the vertex data. The node tells you nothing; its mesh bounds tell you everything.
 *
 * glTF stores POSITION accessor min/max in the JSON precisely so a reader can know a
 * primitive's extent without decoding the buffer, so this stays a JSON-only read: take the
 * centre of the accessor bounds, push it through the node's world matrix. No binary chunk,
 * no geometry decode, still ~100KB for a 17MB ship. */
function meshCentre(json, meshIndex) {
  const mesh = (json.meshes || [])[meshIndex];
  if (!mesh) return null;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  let any = false;
  for (const prim of (mesh.primitives || [])) {
    const acc = (json.accessors || [])[(prim.attributes || {}).POSITION];
    if (!acc || !Array.isArray(acc.min) || !Array.isArray(acc.max)) continue;
    any = true;
    for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], acc.min[i]); hi[i] = Math.max(hi[i], acc.max[i]); }
  }
  if (!any) return null;
  return [(lo[0] + hi[0]) / 2, (lo[1] + hi[1]) / 2, (lo[2] + hi[2]) / 2];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (v) => Math.hypot(v[0], v[1], v[2]);
function norm(v) { const l = len(v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
const round = (v, p = 4) => v.map((x) => +x.toFixed(p));

/* Walk the scene graph accumulating world transforms. glTF guarantees a forest (nodes
 * form a DAG with no cycles by spec), but a malformed file could still loop, so the walk
 * carries a visited set rather than trusting the file. */
function worldNodes(json) {
  const nodes = json.nodes || [];
  const out = [];
  const roots = new Set(nodes.map((_, i) => i));
  nodes.forEach((n) => (n.children || []).forEach((c) => roots.delete(c)));
  const walk = (idx, parent, seen) => {
    if (seen.has(idx)) return;
    seen.add(idx);
    const n = nodes[idx];
    if (!n) return;
    const world = mul(parent, nodeLocal(n));
    out.push({ index: idx, name: n.name || '', world, mesh: n.mesh });
    (n.children || []).forEach((c) => walk(c, world, seen));
  };
  void 0;
  const seen = new Set();
  roots.forEach((r) => walk(r, identity(), seen));
  // anything unreachable from a root still gets reported, at its local transform
  nodes.forEach((n, i) => { if (!seen.has(i)) out.push({ index: i, name: n.name || '', world: nodeLocal(n), mesh: n.mesh }); });
  return out;
}

function classify(name) {
  // Normalize underscores to spaces before matching: Blender names use BOTH "inner SCREENFACE"
  // (space) and "inner_SCREENFACE" (underscore), and \b does not treat _ as a word boundary — so
  // the underscore form silently failed to match screenface (found 2026-08-26 on minishipz2).
  const n = String(name || '').replace(/_/g, ' ');
  const hits = [];
  for (const [role, pats] of Object.entries(VOCAB)) {
    if (pats.some((p) => p.test(n))) hits.push(role);
  }
  return hits;
}

function rig(json) {
  const wn = worldNodes(json);
  const roles = {};
  for (const n of wn) {
    if (!n.name) continue;
    const roleHits = classify(n.name);
    if (!roleHits.length) continue;
    // a mesh node is located by its geometry; a marker/empty only has its own origin
    const local = n.mesh != null ? meshCentre(json, n.mesh) : null;
    const at = round(local ? xform(n.world, local) : originOf(n.world));
    for (const role of roleHits) (roles[role] = roles[role] || []).push({ name: n.name, at });
  }

  const centroid = (list) => {
    if (!list || !list.length) return null;
    const s = list.reduce((a, p) => [a[0] + p.at[0], a[1] + p.at[1], a[2] + p.at[2]], [0, 0, 0]);
    return round([s[0] / list.length, s[1] / list.length, s[2] / list.length]);
  };

  const seat = centroid(roles.seat);
  const eyes = centroid(roles.eyes);
  const thrust = centroid(roles.thrust);
  const face = centroid(roles.face);

  /* FACING, inferred and labelled as such. Thrust sits behind, face sits ahead, so the
   * vector between them points forward. Only claimed when BOTH ends exist and are far
   * enough apart to be meaningful — two nodes 1cm apart on a 30m ship describe noise, not
   * an axis, and a confidently wrong facing flies a vessel backwards. */
  let facing = null, facingFrom = null;
  if (thrust && face) {
    const v = sub(face, thrust);
    if (len(v) > 1e-4) { facing = round(norm(v)); facingFrom = 'inferred from face-minus-thrust node positions'; }
  }

  /* EYE HEIGHT above the seat — the number a cockpit actually needs. Only when both are
   * authored; never synthesised from a human average, because a jellybean is not a human. */
  const eyeAboveSeat = (seat && eyes) ? +(eyes[1] - seat[1]).toFixed(4) : null;

  /* HOW BIG IS THE BODY, ignoring stowaways. The jellybean's raw bbox contains a second
   * Earth and an 8K starmap, so measuring against it describes a solar system. Median mesh
   * extent is unmoved by a handful of enormous outliers where a max is defined by them —
   * the same rule that stopped loadercheck framing the ship as a sub-pixel speck. */
  const spans = [];
  for (const n of wn) {
    if (n.mesh == null) continue;
    const mesh = (json.meshes || [])[n.mesh];
    for (const prim of ((mesh && mesh.primitives) || [])) {
      const acc = (json.accessors || [])[(prim.attributes || {}).POSITION];
      if (!acc || !acc.min || !acc.max) continue;
      spans.push(Math.max(acc.max[0] - acc.min[0], acc.max[1] - acc.min[1], acc.max[2] - acc.min[2]));
    }
  }
  spans.sort((a, b) => a - b);
  const medianExtent = spans.length ? +spans[Math.floor(spans.length / 2)].toFixed(5) : null;
  const maxExtent = spans.length ? +spans[spans.length - 1].toFixed(5) : null;
  const stowawayRatio = (medianExtent && maxExtent) ? +(maxExtent / medianExtent).toFixed(1) : null;

  /* SCALE IS NOT AUTHORED ANYWHERE, and pretending otherwise would put a pilot inside a
   * model. glTF units are metres by spec, but this rig measures 2.4cm from seat to eye —
   * so either the jellybean is a desk ornament or it was modelled at an arbitrary scale and
   * whoever places it multiplies by hand. Reported as a RATIO against a seated human's
   * ~0.75m seat-to-eye, clearly labelled a hint, never applied. */
  const impliedScale = eyeAboveSeat && eyeAboveSeat > 0 ? +(0.75 / eyeAboveSeat).toFixed(1) : null;

  /* THREE DIFFERENT THINGS ARE CALLED A RIG, and reporting only one of them made this
   * endpoint lie. It said xela_v3 was "0 of 7 roles, NOT INHABITABLE" — true about pilot
   * mount points, and badly incomplete: that ship carries `cam rot` and `cam animate`
   * empties driving 15 animations, which is a CAMERA rig. Master authored a satellite-camera
   * system on it months ago. The jellybean is a thing you sit IN; xela's ship is a thing that
   * SHOWS itself. Different organs, both authored, and a tool that can only see mount points
   * reports the second one as an absence.
   *
   *   mount points — seat/eye/door/socket        (what a cockpit needs)
   *   armature     — skins + joints, real limbs  (what deformable bodies need)
   *   camera rig   — animated camera nodes       (what a presentation needs)
   *
   * All three are read; none is treated as the definition of "rigged". */
  const skins = json.skins || [];
  const armature = {
    skins: skins.length,
    joints: skins.reduce((n, sk) => n + ((sk.joints || []).length), 0),
    // limb naming is checked separately from skins: hard-surface work articulates by
    // parented empties rather than bones, so joints:0 does not mean unarticulated
    limbNames: (json.nodes || []).map((n) => n.name).filter(Boolean)
      .filter((n) => /\b(arm|hand|leg|foot|spine|neck|bone|joint|hip|shoulder|wrist|finger|head)\b/i.test(n))
      .slice(0, 20),
  };
  const anims = json.animations || [];
  const camNodes = (json.nodes || []).map((n, i) => ({ i, name: n.name || '' }))
    .filter((n) => /\bcam(era)?\b/i.test(n.name) || n.name === 'cam rot' || /\bcam /i.test(n.name));
  const animated = new Set();
  for (const a of anims) for (const c of (a.channels || [])) {
    const n = (json.nodes || [])[c.target && c.target.node];
    if (n && n.name) animated.add(n.name);
  }
  const cameraRig = {
    declaredCameras: (json.cameras || []).length,
    cameraNodes: camNodes.map((c) => c.name),
    animations: anims.length,
    animationNames: anims.map((a) => a.name).filter(Boolean).slice(0, 20),
    animatedNodes: [...animated].slice(0, 20),
    // a camera node that is also animated is a camera MOVE, not just a viewpoint
    hasAnimatedCamera: camNodes.some((c) => animated.has(c.name)),
  };

  const found = Object.keys(roles);
  const missing = Object.keys(VOCAB).filter((r) => !roles[r]);

  return {
    rigged: !!seat,
    seat,
    eyes,
    eyeAboveSeat,
    facing,
    facingFrom,
    door: centroid(roles.door),
    canopy: centroid(roles.canopy),
    sockets: roles.socket || [],
    roles: Object.fromEntries(Object.entries(roles).map(([k, v]) => [k, v.map((x) => x.name)])),
    body: { medianExtent, maxExtent, stowawayRatio,
      carriesScenery: stowawayRatio != null && stowawayRatio > 12 },
    scale: { modelUnits: 'glTF spec says metres, but this model is not authored at metre scale',
      impliedScaleToHuman: impliedScale,
      basis: impliedScale ? 'ratio of a seated human 0.75m seat-to-eye against this model\'s '
        + eyeAboveSeat + ' — A HINT, NOT A MEASUREMENT. Nothing applies it automatically.' : null },
    // the other two senses of "rig", so an absence in one is not reported as unrigged
    armature,
    cameraRig,
    rigKinds: [
      seat ? 'mount-points' : null,
      armature.joints > 0 ? 'armature' : null,
      (cameraRig.hasAnimatedCamera || cameraRig.animations > 0) ? 'camera/animation' : null,
    ].filter(Boolean),
    found,
    missing,
    // stated rather than implied: what a cockpit still has to be told by hand
    needsAuthoring: missing.filter((m) => m === 'seat' || m === 'eyes'),
  };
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

  app.get('/api/assets/shell', (req, res) => {
    const pool = String(req.query.pool || ''), name = String(req.query.name || '');
    const abs = resolveSafe(pool, name);
    if (!abs) return res.status(400).json({ error: 'unknown pool or bad name' });
    if (!/\.glb$/i.test(abs)) return res.status(415).json({ error: 'shell rigs are read from .glb only' });
    let st; try { st = fs.statSync(abs); } catch (e) { return res.status(404).json({ error: 'not found' }); }

    try {
      // re-read the JSON chunk through the inspector's parser so there is one GLB reader
      const meta = inspectMod.inspectGLB(abs, st.size);
      if (!meta) return res.status(422).json({ error: 'not a parseable GLB' });
      const json = inspectMod.readJSON(abs);
      const r = rig(json);
      res.json({
        name, pool,
        meshes: meta.meshes, triangles: meta.triangles,
        ...r,
        note: (r.rigged
          ? 'PILOT MOUNT POINTS AUTHORED — seat read from the model\'s own node names, not guessed.'
          : 'No seat node: this cannot be FLOWN until one is authored, and a guessed seat is worse '
            + 'than none because it puts the pilot inside the hull and only fails once someone is '
            + 'wearing it.')
          + (r.rigKinds.length
            ? ' Rig kinds present: ' + r.rigKinds.join(' + ') + '.'
            : ' No rig of any kind found — no mount points, no joints, no animation.')
          + (!r.rigged && r.rigKinds.length
            ? ' NOT UNRIGGED, rigged for something else: this model is authored to be SHOWN '
              + '(camera/animation) rather than to be sat in.'
            : ''),
      });
    } catch (e) { res.status(500).json({ error: 'rig read failed: ' + e.message }); }
  });
};

module.exports.rig = rig;
module.exports.VOCAB = VOCAB;
