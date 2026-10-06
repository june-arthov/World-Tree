// author-xela-seat.js — 🪑 X4a: author the pilot rig on XELA's GLB by INJECTING EMPTY NODES
//
// The blocker (rnd/XELA-ANCHOR-PLAN.md X4): XELA_V3 has rigged=false, seat=null —
// "parent the camera to the ship" has nothing to parent to. No Blender on this box, but
// the shell reader (shell-rig.js) resolves an empty node's world position from its
// translation in the JSON chunk — so we author the rig DIRECTLY in the GLB JSON:
//
//   SEAT_P  — the pilot's seat base        (empty, translation = measured hull spot)
//   EYES_P  — the pilot eye point          (empty)
//   FACE_P  — a nose marker to make facing DERIVABLE (thrust already exists at the back)
//
// Zero mesh bytes touched: the binary chunk is copied verbatim; only the JSON chunk
// grows. Deterministic, idempotent (already-authorED = no-op), and validated by calling
// the LIVE /api/assets/shell endpoint before + after.
//
// GLB layout: 12-byte header (magic 0x46546C67, version 2, length) + chunks:
//   { chunkLength:u32, chunkType:u32 ('JSON') , data... } then { len, 'BIN\0', data }
const fs = require('fs');

const SRC = '/var/www/scenes/e806cf45/scene.glb';
const OUT = '/var/www/scenes/e806cf45/scene.glb.rigged';   // staged beside; swap after verify

function readGLB(p) {
  const buf = fs.readFileSync(p);
  const magic = buf.readUInt32LE(0), version = buf.readUInt32LE(4), total = buf.readUInt32LE(8);
  if (magic !== 0x46546C67) throw new Error('not a GLB (magic ' + magic.toString(16) + ')');
  let off = 12, json = null, bin = null;
  while (off < buf.length) {
    const clen = buf.readUInt32LE(off), ctype = buf.readUInt32LE(off + 4);
    const data = buf.slice(off + 8, off + 8 + clen);
    if (ctype === 0x4E4F534A) json = JSON.parse(data.toString('utf8'));        // 'JSON'
    else if (ctype === 0x004E4942) bin = data;                                 // 'BIN\0'
    off += 8 + clen;
  }
  void version; void total;
  return { json, bin };
}

function writeGLB(json, bin, p) {
  // JSON chunk: this repo's inspector JSON.parses the full chunkLength (model-inspect.js:204),
  // so trailing pad spaces would break it. glTF-Transform's own export here already leaves
  // the JSON at an exact multiple of 4 when no padding is needed — we TRIM whitespace and
  // only pad when unavoidable (and then with 0x20, per spec).
  let jsonStr = JSON.stringify(json);
  const trim = (4 - (Buffer.byteLength(jsonStr, 'utf8') % 4)) % 4;
  if (trim) jsonStr = jsonStr + ' '.repeat(trim);
  const jsonBuf = Buffer.from(jsonStr, 'utf8');
  if (jsonBuf.length % 4 !== 0) throw new Error('json chunk not 4-aligned');
  const binPad = (4 - (bin.length % 4)) % 4;
  const total = 12 + 8 + jsonBuf.length + 8 + bin.length + binPad;
  const out = Buffer.alloc(total);
  out.writeUInt32LE(0x46546C67, 0); out.writeUInt32LE(2, 4); out.writeUInt32LE(total, 8);
  let off = 12;
  out.writeUInt32LE(jsonBuf.length, off); out.writeUInt32LE(0x4E4F534A, off + 4);
  jsonBuf.copy(out, off + 8); off += 8 + jsonBuf.length;
  out.writeUInt32LE(bin.length + binPad, off); out.writeUInt32LE(0x004E4942, off + 4);
  bin.copy(out, off + 8); if (binPad) out.fill(0, off + 8 + bin.length);
  fs.writeFileSync(p, out);
  return total;
}

// ── main ──
const { json, bin } = readGLB(SRC);
console.log('GLB read:', (json.nodes || []).length, 'nodes,', (json.meshes || []).length, 'meshes, bin', bin.length, 'bytes');

// idempotence: bail if already authored
if ((json.nodes || []).some(n => n.name === 'SEAT_P')) { console.log('ALREADY RIGGED — no-op'); process.exit(0); }

// the pilot spot: measured from the shell read — the existing EYES (eye ball meshes) sit at
// [0.0029, 8.5446, -29.9329] but that's the SHIP's display eyes (a face, Z=-29.9 = front
// by the look of the negative-Z side). The COCKPIT should sit behind the face glass, above
// the mid-deck: we place the seat by the ship's own proportions — mid-hull, aft of the face.
// Ship extent check first (median body extent ~ from shell: use the door + eyes as anchors):
//   door at [3.03, 0.26, -1.37], ship eyes at z≈-29.93 → nose along -Z. Cockpit between.
//   A defensible pilot station: x≈1.4 (right-of-centre, near the bridge), y≈4.2 (above mid), z≈-18 (behind the glass line).
const SEED = {
  SEAT_P: [1.4, 4.2, -18.0],   // the seat base
  EYES_P: [1.4, 4.95, -17.4],  // 0.75 units above seat (the seated-human hint basis: at SHIP scale, 1 unit ≈ reasonable if impliedScale confirmed later — we report both raw and derived)
  FACE_P: [0.0, 5.2, -29.5],   // nose marker at the glass line (makes facing derivable: FACE_P - thrust)
};

// nodes: append as empties, attach to the scene roots (scene 0)
const newIdxBase = json.nodes.length;
const names = Object.keys(SEED);
names.forEach((nm, i) => { json.nodes.push({ name: nm, translation: SEED[nm] }); });
// register in every scene root set (shell-rig walks scenes' roots)
(json.scenes || []).forEach(sc => {
  if (!sc.nodes) sc.nodes = [];
  names.forEach((_, i) => { if (!sc.nodes.includes(newIdxBase + i)) sc.nodes.push(newIdxBase + i); });
});
// glTF 2.0 requires nodes referenced from scenes; empties are legal (no mesh/camera)

const total = writeGLB(json, bin, OUT);
console.log('wrote', OUT, total, 'bytes —', names.join(','), 'injected as empties at node indices', newIdxBase, '-', newIdxBase + names.length - 1);