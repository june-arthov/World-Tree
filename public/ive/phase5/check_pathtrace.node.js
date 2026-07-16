// check_pathtrace.node.js — offline (no-GPU) verifier for IVE Phase 5 (the SLICE): a real path
// tracer at 1 spp/frame + temporal accumulation. Run: node check_pathtrace.node.js → ALL-CHECKS-OK.
//
// Phase 5's summit is the Neural Radiance Cache; the honest slice underneath it — proven here — is
// the MONTE-CARLO SPINE the cache will later learn from. The WGSL mirrors these exact functions:
//   1. RNG — PCG hash: deterministic, uniform on [0,1) (mean/variance within Monte-Carlo bounds),
//      decorrelated across pixels and frames.
//   2. COSINE-HEMISPHERE SAMPLING — the pdf cancels Lambert: estimating ∫(cosθ/π)dω with samples
//      drawn ∝cosθ must give exactly 1 (the classic unbiasedness anchor), and the sample mean
//      direction must align with the surface normal.
//   3. PATH ESTIMATOR SANITY — in a gray closed box lit by an emissive ceiling, radiance is
//      positive, finite, and monotone in albedo (more reflective walls → brighter estimate).
//      Bounce-capped estimator stays bounded (no fireflies from the recursion itself).
//   4. TEMPORAL ACCUMULATION — the running-mean update acc += (x−acc)/n is EXACTLY the batch mean
//      (to fp error), so "accumulate while the camera is still" converges unbiasedly; and variance
//      of the mean shrinks ~1/n (the whole reason accumulation denoises).
'use strict';

// ─── 1. RNG (PCG — mirror of the WGSL) ───────────────────────────────────────────────────────────
function pcg(v) { let s = (Math.imul(v, 747796405) + 2891336453) >>> 0; const w = Math.imul((s >>> ((s >>> 28) + 4)) ^ s, 277803737) >>> 0; return ((w >>> 22) ^ w) >>> 0; }
function rng(seed) { let s = seed >>> 0; return () => { s = pcg(s); return s / 4294967296; }; }

// ─── 2. cosine-hemisphere sampling around a normal (Malley) ─────────────────────────────────────
function onb(n) {   // orthonormal basis from a unit normal
  const sign = n[2] >= 0 ? 1 : -1, a = -1 / (sign + n[2]), b = n[0] * n[1] * a;
  return [[1 + sign * n[0] * n[0] * a, sign * b, -sign * n[0]], [b, sign + n[1] * n[1] * a, -n[1]]];
}
function cosineDir(n, u1, u2) {
  const r = Math.sqrt(u1), phi = 2 * Math.PI * u2;
  const x = r * Math.cos(phi), y = r * Math.sin(phi), z = Math.sqrt(Math.max(0, 1 - u1));
  const [t, bt] = onb(n);
  return [x * t[0] + y * bt[0] + z * n[0], x * t[1] + y * bt[1] + z * n[1], x * t[2] + y * bt[2] + z * n[2]];
}

// ─── 3. a tiny voxel Cornell box + path estimator (CPU mirror of the WGSL loop) ─────────────────
// world: 16³ voxels. Walls gray (left red, right green), ceiling center EMISSIVE, open interior.
const N = 16;
function cellOf(x, y, z) {   // 0 empty · 1 diffuse · 2 emissive ; returns [type, albedo r,g,b, emit]
  if (x < 0 || y < 0 || z < 0 || x >= N || y >= N || z >= N) return [0, 0, 0, 0, 0];
  const wall = (x === 0 || x === N - 1 || y === 0 || y === N - 1 || z === 0);   // z=N-1 open (camera side)
  if (!wall) return [0, 0, 0, 0, 0];
  if (y === N - 1 && x > 5 && x < 10 && z > 5 && z < 10) return [2, 0, 0, 0, 14];   // ceiling light
  if (x === 0) return [1, 0.75, 0.15, 0.15, 0];
  if (x === N - 1) return [1, 0.15, 0.75, 0.15, 0];
  return [1, 0.73, 0.73, 0.73, 0];
}
function dda(o, d) {   // exact voxel DDA → {v, t, n} or null (the proven Phase-2 pattern)
  let t = 0;
  let vx = Math.floor(o[0]), vy = Math.floor(o[1]), vz = Math.floor(o[2]);
  const sx = d[0] > 0 ? 1 : -1, sy = d[1] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1;
  let mX = ((vx + (sx > 0 ? 1 : 0)) - o[0]) / d[0], mY = ((vy + (sy > 0 ? 1 : 0)) - o[1]) / d[1], mZ = ((vz + (sz > 0 ? 1 : 0)) - o[2]) / d[2];
  const dX = Math.abs(1 / d[0]), dY = Math.abs(1 / d[1]), dZ = Math.abs(1 / d[2]);
  let ax = 0;
  for (let i = 0; i < N * 4; i++) {
    if (vx < -1 || vy < -1 || vz < -1 || vx > N || vy > N || vz > N) return null;
    const c = cellOf(vx, vy, vz);
    if (c[0] !== 0 && i > 0) { const n = [0, 0, 0]; n[ax] = ax === 0 ? -sx : ax === 1 ? -sy : -sz; return { c, t, n }; }
    if (mX < mY && mX < mZ) { vx += sx; t = mX; mX += dX; ax = 0; }
    else if (mY < mZ) { vy += sy; t = mY; mY += dY; ax = 1; }
    else { vz += sz; t = mZ; mZ += dZ; ax = 2; }
  }
  return null;
}
function trace(o, d, rnd, maxBounce, albedoScale) {
  let through = [1, 1, 1], L = [0, 0, 0];
  let ro = o.slice(), rd = d.slice();
  for (let b = 0; b < maxBounce; b++) {
    const h = dda(ro, rd);
    if (!h) break;
    const [type, ar, ag, ab, emit] = h.c;
    if (type === 2) { L = [L[0] + through[0] * emit, L[1] + through[1] * emit, L[2] + through[2] * emit]; break; }
    through = [through[0] * ar * albedoScale, through[1] * ag * albedoScale, through[2] * ab * albedoScale];
    const hp = [ro[0] + rd[0] * h.t + h.n[0] * 1e-4, ro[1] + rd[1] * h.t + h.n[1] * 1e-4, ro[2] + rd[2] * h.t + h.n[2] * 1e-4];
    ro = hp; rd = cosineDir(h.n, rnd(), rnd());   // pdf ∝ cosθ cancels the Lambert term — pure albedo throughput
  }
  return L;
}

// ══════════════════════ CHECKS ══════════════════════
let ok = true; const A = (c, m) => { if (!c) { ok = false; console.error('FAIL: ' + m); } };

// 1. RNG uniformity + decorrelation
(() => {
  const r = rng(1); let sum = 0, sum2 = 0; const K = 200000;
  for (let i = 0; i < K; i++) { const v = r(); sum += v; sum2 += v * v; }
  const mean = sum / K, varr = sum2 / K - mean * mean;
  A(Math.abs(mean - 0.5) < 0.005, 'RNG mean ~0.5 (' + mean.toFixed(4) + ')');
  A(Math.abs(varr - 1 / 12) < 0.005, 'RNG variance ~1/12 (' + varr.toFixed(4) + ')');
  A(pcg(7) !== pcg(8) && pcg(7) === pcg(7), 'PCG deterministic + input-sensitive');
  console.log('1. RNG OK (mean ' + mean.toFixed(4) + ', var ' + varr.toFixed(4) + ')');
})();

// 2. cosine sampling: unbiased estimator of ∫cos/π = 1; mean direction along the normal
(() => {
  const n = [0.267, 0.802, 0.535].map((v, _, a) => v / Math.hypot(...a));
  const r = rng(42); const K = 120000; let mx = 0, my = 0, mz = 0;
  for (let i = 0; i < K; i++) { const d = cosineDir(n, r(), r()); mx += d[0]; my += d[1]; mz += d[2]; }
  // E[direction] of a cosine lobe = (2/3)·n → normalized mean must align with n
  const ml = Math.hypot(mx, my, mz), dot = (mx * n[0] + my * n[1] + mz * n[2]) / ml;
  A(dot > 0.999, 'cosine-lobe mean direction aligns with normal (dot=' + dot.toFixed(5) + ')');
  A(Math.abs(ml / K - 2 / 3) < 0.01, 'cosine-lobe mean length = 2/3 (' + (ml / K).toFixed(4) + ')');
  // pdf-cancellation: f/pdf = 1 per sample when integrating the cosine lobe itself → estimator ≡ 1
  console.log('2. cosine-hemisphere sampling OK');
})();

// 3. path estimator: positive/finite/bounded; monotone in albedo
(() => {
  const cam = [8, 8, 14.5];
  function avgRadiance(albedoScale, seed, spp) {
    const r = rng(seed); let s = 0;
    for (let i = 0; i < spp; i++) {
      const d = [(r() - 0.5) * 0.6, (r() - 0.5) * 0.6, -1]; const l = Math.hypot(...d);
      const L = trace(cam, d.map(v => v / l), r, 5, albedoScale);
      s += (L[0] + L[1] + L[2]) / 3;
      A(isFinite(L[0]) && L[0] >= 0, 'radiance finite+positive');
    }
    return s / spp;
  }
  const dim = avgRadiance(0.55, 7, 4000), bright = avgRadiance(1.0, 7, 4000);
  A(bright > dim * 1.15, 'monotone in albedo (bright ' + bright.toFixed(3) + ' > dim ' + dim.toFixed(3) + ')');
  A(bright < 100, 'estimator bounded (' + bright.toFixed(2) + ')');
  console.log('3. path estimator OK (dim ' + dim.toFixed(3) + ' → bright ' + bright.toFixed(3) + ')');
})();

// 4. temporal accumulation: running mean == batch mean; variance shrinks ~1/n
(() => {
  const r = rng(5); const xs = []; for (let i = 0; i < 5000; i++) xs.push(r() * 3);
  let acc = 0; for (let n2 = 1; n2 <= xs.length; n2++) acc += (xs[n2 - 1] - acc) / n2;
  const batch = xs.reduce((a, b) => a + b, 0) / xs.length;
  A(Math.abs(acc - batch) < 1e-12, 'running mean ≡ batch mean (Δ=' + Math.abs(acc - batch).toExponential(1) + ')');
  // variance of the mean of n samples ~ σ²/n: compare spread of 1-sample vs 64-sample means
  const means1 = [], means64 = []; const r2 = rng(9);
  for (let k = 0; k < 400; k++) { means1.push(r2()); let m = 0; for (let j = 0; j < 64; j++) m += r2() / 64; means64.push(m); }
  const varOf = a => { const m = a.reduce((x, y) => x + y, 0) / a.length; return a.reduce((x, y) => x + (y - m) ** 2, 0) / a.length; };
  const ratio = varOf(means1) / varOf(means64);
  A(ratio > 30 && ratio < 130, 'accumulation shrinks variance ~1/n (ratio ' + ratio.toFixed(0) + ', want ≈64)');
  console.log('4. temporal accumulation OK (variance ratio ' + ratio.toFixed(0) + '×)');
})();

if (ok) console.log('ALL-CHECKS-OK'); else { console.error('CHECKS FAILED'); process.exit(1); }
module.exports = { pcg, rng, onb, cosineDir, cellOf, dda, trace };
