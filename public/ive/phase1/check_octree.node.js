// check_octree.node.js — offline sanity test for IVE Phase 1 (run: node check_octree.node.js)
//
// The renderer itself needs a WebGPU browser, but the two things most likely
// to be silently wrong — the flat node-array format and the ordered octree
// descent — are pure logic, so we test them here on the CPU:
//   1. extract the inline module script from index.html and syntax-check it;
//   2. run the actual octree builder from that script and validate the
//      node-array invariants (validMask never empty, child indices in bounds);
//   3. traverse the flat array with a CPU mirror of the WGSL algorithm and
//      compare every hit against brute-force ray marching of the solid
//      function. Zero mismatches means format + traversal agree.
'use strict';
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const m = html.match(/<script type="module">\n([\s\S]*)\n<\/script>/);
if (!m) throw new Error('inline module script not found in index.html');
const src = m[1];

// --- 1. syntax check. The inline script uses no top-level import/export,
// so plain Script compilation covers full parse validation.
new vm.Script(src, { filename: 'index.html<script>' });
console.log('JS-SYNTAX-OK (' + src.length + ' chars)');

// --- 2. run SECTION 1 (CPU octree code) only — cut before the WGSL/WebGPU
// sections so no DOM or GPU is touched.
const cut = src.indexOf('const COMPUTE_WGSL');
if (cut < 0) throw new Error('COMPUTE_WGSL marker not found');
const head = src.slice(0, cut) +
  '\n__export({ buildNode, flattenOctree, RES, SOLID_FN });';
const ctx = { console, performance: { now: () => Date.now() }, __export: null };
let exported = null;
ctx.__export = (o) => { exported = o; };
vm.createContext(ctx);
new vm.Script(head, { filename: 'ive-section1.js' }).runInContext(ctx);
const { buildNode, flattenOctree, RES, SOLID_FN } = exported;

const nodes = flattenOctree(buildNode(0, 0, 0, RES));
const count = nodes.length / 2;
console.log('octree built:', count, 'nodes,', (nodes.byteLength / 1024).toFixed(1), 'KiB');

// Invariants: no node may have an empty validMask (empty subtrees must be
// culled, never stored), and every internal-child reference must be in bounds.
let maxRef = 0;
for (let i = 0; i < count; i++) {
  const desc = nodes[i * 2], first = nodes[i * 2 + 1];
  const valid = desc & 0xff, leaf = (desc >> 8) & 0xff;
  if (valid === 0) throw new Error('node ' + i + ' has empty validMask');
  const internal = valid & ~leaf;
  let n = 0;
  for (let b = 0; b < 8; b++) if (internal & (1 << b)) n++;
  if (n > 0) maxRef = Math.max(maxRef, first + n - 1);
}
if (maxRef >= count) throw new Error('child index out of bounds: ' + maxRef + ' >= ' + count);
console.log('node-array invariants OK (max child ref ' + maxRef + ')');

// --- 3. CPU mirror of the WGSL traversal (same slab test, same far-to-near
// ordered push, same popcount child indexing).
const LEAF_BIT = 0x80000000;

function slab(ro, ird, lo, size) {
  let tn = -Infinity, tf = Infinity;
  for (let a = 0; a < 3; a++) {
    const t0 = (lo[a] - ro[a]) * ird[a];
    const t1 = (lo[a] + size - ro[a]) * ird[a];
    tn = Math.max(tn, Math.min(t0, t1));
    tf = Math.min(tf, Math.max(t0, t1));
  }
  return [tn, tf];
}

function traverse(ro, rdIn) {
  const rd = rdIn.map((c) => (Math.abs(c) < 1e-6 ? 1e-6 : c));
  const ird = rd.map((c) => 1 / c);
  const rootLo = [-1, -1, -1];
  const [tn, tf] = slab(ro, ird, rootLo, 2);
  if (tn > tf || tf < 0) return null;
  const stack = [[rootLo, 2, 0]];
  while (stack.length) {
    const [lo, size, node] = stack.pop();
    if (node & LEAF_BIT) {
      return { t: Math.max(slab(ro, ird, lo, size)[0], 0), lo, size };
    }
    const desc = nodes[node * 2], first = nodes[node * 2 + 1];
    const valid = desc & 0xff, leaf = (desc >> 8) & 0xff;
    const half = size / 2;
    const hits = [];
    for (let i = 0; i < 8; i++) {
      if (!(valid & (1 << i))) continue;
      const clo = [lo[0] + (i & 1) * half,
                   lo[1] + ((i >> 1) & 1) * half,
                   lo[2] + ((i >> 2) & 1) * half];
      const [a, b] = slab(ro, ird, clo, half);
      if (a > b || b < 0) continue;
      let nd;
      if (leaf & (1 << i)) {
        nd = LEAF_BIT;
      } else {
        let rank = 0;
        const internal = valid & ~leaf;
        for (let bb = 0; bb < i; bb++) if (internal & (1 << bb)) rank++;
        nd = first + rank;
      }
      hits.push([a, clo, nd]);
    }
    hits.sort((p, q) => q[0] - p[0]); // far-to-near: nearest ends on top
    for (const [, clo, nd] of hits) stack.push([clo, half, nd]);
  }
  return null;
}

// Fire a grid of rays at the scene and compare the octree traversal against ground truth.
//
// GROUND TRUTH = an EXACT voxel-DDA (Amanatides-Woo), not a fixed-step point-march. The original
// oracle sampled points every 0.002 along the ray and rounded to a voxel index; that UNDER-SAMPLES
// grazing corner rays — a ray can clip a solid voxel's corner over a segment shorter than the step,
// so no sample lands inside it and the voxel reads "empty", spuriously flagging the (correct) analytic
// traversal (verified: those were the only 3/1600 "mismatches", all corner/edge rays). A DDA visits
// EVERY voxel the ray truly enters, in order, so it has no blind spots — the honest oracle.
function ddaOracle(ro, rd) {
  let t0 = 0;
  for (let a = 0; a < 3; a++) { const inv = 1 / rd[a]; let ta = (-1 - ro[a]) * inv, tb = (1 - ro[a]) * inv; if (ta > tb) { const s = ta; ta = tb; tb = s; } t0 = Math.max(t0, ta); }
  if (!(t0 >= 0)) t0 = 0;
  const cell = 2 / RES;
  let vx = Math.min(RES - 1, Math.max(0, Math.floor((ro[0] + rd[0] * t0 + 1) / 2 * RES)));
  let vy = Math.min(RES - 1, Math.max(0, Math.floor((ro[1] + rd[1] * t0 + 1) / 2 * RES)));
  let vz = Math.min(RES - 1, Math.max(0, Math.floor((ro[2] + rd[2] * t0 + 1) / 2 * RES)));
  const sx = rd[0] > 0 ? 1 : -1, sy = rd[1] > 0 ? 1 : -1, sz = rd[2] > 0 ? 1 : -1;
  let mX = ((-1 + (vx + (sx > 0 ? 1 : 0)) * cell) - ro[0]) / rd[0];
  let mY = ((-1 + (vy + (sy > 0 ? 1 : 0)) * cell) - ro[1]) / rd[1];
  let mZ = ((-1 + (vz + (sz > 0 ? 1 : 0)) * cell) - ro[2]) / rd[2];
  const dX = Math.abs(cell / rd[0]), dY = Math.abs(cell / rd[1]), dZ = Math.abs(cell / rd[2]);
  let t = t0;
  for (let guard = 0; guard < RES * 4; guard++) {
    if (vx < 0 || vy < 0 || vz < 0 || vx >= RES || vy >= RES || vz >= RES) return null;
    if (SOLID_FN(vx, vy, vz)) return t;
    if (mX < mY && mX < mZ) { vx += sx; t = mX; mX += dX; }
    else if (mY < mZ) { vy += sy; t = mY; mY += dY; }
    else { vz += sz; t = mZ; mZ += dZ; }
  }
  return null;
}
const cam = [2.6, 1.9, 3.1];
let hitCount = 0, checked = 0, errs = 0;
for (let py = 0; py < 40; py++) {
  for (let px = 0; px < 40; px++) {
    const tgt = [(px / 39) * 2 - 1, (py / 39) * 2 - 1, 0];
    const dv = [tgt[0] - cam[0], tgt[1] - cam[1], tgt[2] - cam[2]];
    const l = Math.hypot(dv[0], dv[1], dv[2]);
    const rd = dv.map((c) => c / l);
    const h = traverse(cam, rd);
    const refT = ddaOracle(cam, rd);
    checked++;
    if (h) hitCount++;
    if (h && refT === null) errs++;                                   // false hit
    else if (!h && refT !== null) errs++;                             // missed hit
    else if (h && refT !== null && Math.abs(h.t - refT) > 0.05) errs++; // wrong depth
  }
}
console.log('reference traversal: ' + checked + ' rays, ' + hitCount +
            ' hits, ' + errs + ' mismatches');
if (errs > 0) { console.error('TRAVERSAL MISMATCH'); process.exit(1); }
console.log('ALL-CHECKS-OK');
