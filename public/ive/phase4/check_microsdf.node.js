// check_microsdf.node.js — offline (no-GPU) verifier for IVE Phase 4 (the SLICE): procedural
// neural-SDF micro-detail. Run: node check_microsdf.node.js → ALL-CHECKS-OK.
//
// Phase 4's honest slice: ONE surface you can zoom into forever. A base SDF (a boulder) carries a
// NEURAL MICRO-DISPLACEMENT: an Instant-NGP-style multi-level HASH-GRID positional encoding feeds a
// tiny MLP whose output displaces the surface — non-periodic, resolution-independent, fully 3-D
// (true overhangs, not a heightfield). This file is the CPU source of truth the WGSL mirrors:
//   1. hash-grid encoding — deterministic, non-periodic (adjacent cells decorrelate), trilinear-
//      smooth (continuous across cell boundaries).
//   2. the micro-SDF — base + bounded neural displacement is a valid distance bound (march-safe:
//      |disp| ≤ D and lipschitz-tamed step factor), and sphere-marching CONVERGES onto the zero set.
//   3. normals — central-difference gradient of the composed field is unit-length and, on the
//      undisplaced base sphere, points radially (sanity anchor).
//   4. LOD — the displacement amplitude fades with a cone/footprint parameter, so far away the
//      boulder is smooth (cheap) and close up detail emerges (the cone-traced LOD fable idea).
'use strict';

// ─── hash-grid encoding (2 levels × 4 features — small enough for a per-step WGSL eval) ─────────
const LEVELS = [8, 32];           // grid resolutions (cells per unit) per level
const FEAT = 4;                   // features per corner
const TABLE_SIZE = 4096;          // hash table entries per level (power of two)

function h3(x, y, z, level) {     // spatial hash (Instant-NGP primes) → table index
  let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791) ^ (level * 2654435761);
  h = (h ^ (h >>> 13)) >>> 0;
  return h % TABLE_SIZE;
}
// deterministic feature table (seeded — a trained table drops in byte-identically)
function makeTable(seed) {
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s / 4294967296) * 2 - 1; };
  const t = new Float32Array(LEVELS.length * TABLE_SIZE * FEAT);
  for (let i = 0; i < t.length; i++) t[i] = rnd();
  return t;
}
function encode(table, p) {       // p in world units → LEVELS*FEAT features (trilinear per level)
  const out = new Float32Array(LEVELS.length * FEAT);
  for (let L = 0; L < LEVELS.length; L++) {
    const res = LEVELS[L];
    const gx = p[0] * res, gy = p[1] * res, gz = p[2] * res;
    const x0 = Math.floor(gx), y0 = Math.floor(gy), z0 = Math.floor(gz);
    const fx = gx - x0, fy = gy - y0, fz = gz - z0;
    for (let c = 0; c < 8; c++) {
      const cx = x0 + (c & 1), cy = y0 + ((c >> 1) & 1), cz = z0 + ((c >> 2) & 1);
      const w = ((c & 1) ? fx : 1 - fx) * (((c >> 1) & 1) ? fy : 1 - fy) * (((c >> 2) & 1) ? fz : 1 - fz);
      const base = (L * TABLE_SIZE + h3(cx, cy, cz, L)) * FEAT;
      for (let f = 0; f < FEAT; f++) out[L * FEAT + f] += w * table[base + f];
    }
  }
  return out;
}

// ─── tiny displacement MLP: 8 features → 16 → 1, tanh-bounded ───────────────────────────────────
const IN = LEVELS.length * FEAT;  // 8
const MLP2_LEN = 16 * IN + 16 + 1 * 16 + 1;   // 161
function makeMlp(seed) {
  let s = seed >>> 0; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s / 4294967296) * 2 - 1; };
  const w = new Float32Array(MLP2_LEN); for (let i = 0; i < w.length; i++) w[i] = rnd() * 0.6; return w;
}
function dispMlp(w, feats) {
  const h = new Float32Array(16);
  for (let o = 0; o < 16; o++) { let s = 0; for (let i = 0; i < IN; i++) s += w[o * IN + i] * feats[i]; s += w[16 * IN + o]; h[o] = Math.max(0, s); }
  let s2 = 0; const off = 16 * IN + 16;
  for (let i = 0; i < 16; i++) s2 += w[off + i] * h[i];
  s2 += w[off + 16];
  return Math.tanh(s2);           // bounded (−1, 1)
}

// ─── the composed micro-SDF: boulder (sphere r=1) + neural displacement, LOD-faded ──────────────
const AMP = 0.08;                 // max displacement (world units) — the march-safety bound
function microSDF(table, mlp, p, lod) {   // lod 0=full detail … 1=smooth
  const r = Math.hypot(p[0], p[1], p[2]);
  const base = r - 1.0;
  const amp = AMP * (1 - Math.min(1, Math.max(0, lod)));
  if (amp === 0) return base;
  const d = dispMlp(mlp, encode(table, p));
  return base + amp * d;
}
// sphere-march with a lipschitz safety factor (displacement steepens the field ≤ ~(1+k)) —
// step = sdf/(1+k) keeps the march from overshooting the true surface.
const SAFETY = 1.9;
function march(table, mlp, ro, rd, lod, maxSteps) {
  let t = 0, tPrev = 0;
  const at = (tt) => { const p = [ro[0] + rd[0] * tt, ro[1] + rd[1] * tt, ro[2] + rd[2] * tt]; return microSDF(table, mlp, p, lod); };
  for (let i = 0; i < (maxSteps || 200); i++) {
    const d = at(t);
    if (d < 1e-4) {
      // the safety factor bounds MOST steps, but a steep neural gradient can still overshoot into
      // the interior (d < 0). BISECT between the last outside point and here — 12 halvings land the
      // hit on the zero set to ~2^-12 of a step, killing the interior-residual class of error.
      if (d < 0) { let lo = tPrev, hi = t; for (let b = 0; b < 12; b++) { const mid = (lo + hi) / 2; if (at(mid) < 0) hi = mid; else lo = mid; } t = (lo + hi) / 2; }
      return { hit: true, t, steps: i };
    }
    tPrev = t;
    t += Math.max(d / SAFETY, 1e-4);
    if (t > 12) break;
  }
  return { hit: false, t, steps: maxSteps || 200 };
}
function normalAt(table, mlp, p, lod) {
  const e = 1e-3;
  const g = [0, 1, 2].map(a => {
    const pp = p.slice(); pp[a] += e; const pm = p.slice(); pm[a] -= e;
    return (microSDF(table, mlp, pp, lod) - microSDF(table, mlp, pm, lod)) / (2 * e);
  });
  const l = Math.hypot(...g) || 1; return g.map(v => v / l);
}

// ══════════════════════ CHECKS ══════════════════════
let ok = true; const A = (c, m) => { if (!c) { ok = false; console.error('FAIL: ' + m); } };
const table = makeTable(99), mlp = makeMlp(77);

// 1. encoding: deterministic · continuous across a cell boundary · decorrelated between far cells
(() => {
  const a = encode(table, [0.31, 0.72, 0.55]), a2 = encode(table, [0.31, 0.72, 0.55]);
  A(a.every((v, i) => v === a2[i]), 'encoding deterministic');
  const eps = 1e-5, b1 = encode(table, [0.5 - eps, 0.3, 0.3]), b2 = encode(table, [0.5 + eps, 0.3, 0.3]);
  let jump = 0; for (let i = 0; i < b1.length; i++) jump = Math.max(jump, Math.abs(b1[i] - b2[i]));
  A(jump < 1e-3, 'trilinear continuity across cell boundary (jump=' + jump.toExponential(1) + ')');
  const c1 = encode(table, [0.2, 0.2, 0.2]), c2 = encode(table, [5.2, 3.7, 8.9]);
  let diff = 0; for (let i = 0; i < c1.length; i++) diff += Math.abs(c1[i] - c2[i]);
  A(diff > 0.1, 'far cells decorrelate (non-periodic), diff=' + diff.toFixed(3));
  console.log('1. hash-grid encoding OK');
})();

// 2. march converges onto the displaced surface from many directions, and the hit is genuinely on it
(() => {
  let hits = 0, worstResidual = 0, sumSteps = 0;
  for (let k = 0; k < 64; k++) {
    const th = (k / 64) * Math.PI * 2, ph = Math.acos(((k * 7) % 64) / 32 - 1);
    const dir = [Math.sin(ph) * Math.cos(th), Math.cos(ph), Math.sin(ph) * Math.sin(th)];
    const ro = dir.map(v => v * 4), rd = dir.map(v => -v);      // shoot inward at the boulder
    const m = march(table, mlp, ro, rd, 0, 400);
    if (m.hit) {
      hits++; sumSteps += m.steps;
      const p = [ro[0] + rd[0] * m.t, ro[1] + rd[1] * m.t, ro[2] + rd[2] * m.t];
      worstResidual = Math.max(worstResidual, Math.abs(microSDF(table, mlp, p, 0)));
    }
  }
  A(hits === 64, 'march hits from all 64 directions (' + hits + ')');
  A(worstResidual < 5e-4, 'hits land ON the surface (worst |sdf|=' + worstResidual.toExponential(1) + ')');
  console.log('2. sphere-march convergence OK (avg ' + (sumSteps / 64).toFixed(1) + ' steps)');
})();

// 3. normals: unit length everywhere; radial on the smooth (lod=1) sphere
(() => {
  const p = [0.6, 0.64, 0.48];   // ≈ on the unit sphere
  const nSmooth = normalAt(table, mlp, p, 1);
  const radial = p.map(v => v / Math.hypot(...p));
  const dot = nSmooth[0] * radial[0] + nSmooth[1] * radial[1] + nSmooth[2] * radial[2];
  A(dot > 0.9999, 'lod=1 normal is radial (dot=' + dot.toFixed(5) + ')');
  const nD = normalAt(table, mlp, p, 0);
  A(Math.abs(Math.hypot(...nD) - 1) < 1e-6, 'displaced normal unit length');
  let bend = 0; for (let i = 0; i < 3; i++) bend += Math.abs(nD[i] - nSmooth[i]);
  A(bend > 1e-4, 'displacement genuinely bends normals (bend=' + bend.toFixed(4) + ')');
  console.log('3. normals OK');
})();

// 4. LOD: displacement magnitude fades with the cone parameter (far = smooth = cheap)
(() => {
  const p = [0.62, 0.6, 0.51];
  const d0 = Math.abs(microSDF(table, mlp, p, 0) - (Math.hypot(...p) - 1));
  const dHalf = Math.abs(microSDF(table, mlp, p, 0.5) - (Math.hypot(...p) - 1));
  const d1 = Math.abs(microSDF(table, mlp, p, 1) - (Math.hypot(...p) - 1));
  A(d0 > dHalf && dHalf > d1 - 1e-12 && d1 === 0, 'LOD fades displacement (|' + d0.toFixed(4) + '|>|' + dHalf.toFixed(4) + '|>0)');
  console.log('4. cone-LOD fade OK');
})();

if (ok) console.log('ALL-CHECKS-OK'); else { console.error('CHECKS FAILED'); process.exit(1); }
module.exports = { encode, makeTable, makeMlp, dispMlp, microSDF, march, normalAt, LEVELS, FEAT, TABLE_SIZE, MLP2_LEN, AMP, SAFETY };
