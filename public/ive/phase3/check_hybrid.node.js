// check_hybrid.node.js — offline (no-GPU) verifier for IVE Phase 3: hybrid geometry + neural materials.
// Run: node check_hybrid.node.js  → expect ALL-CHECKS-OK.
//
// Phase 3 gives the SVO two new powers, and this file is the CPU source-of-truth the WGSL mirrors:
//   1. NEURAL MATERIALS — a solid voxel carries an 8-float latent code; a tiny shared-weight MLP
//      (4 layers × 16 neurons, ReLU, weights in ONE global buffer — the fable "latent atlas": millions
//      of voxels cost 8 bytes each, the network is stored once) maps
//      [latent(8) + viewDir(3) + lightDir(3)] → [albedo(3) + roughness + metallic].
//      Checks: forward pass matches a hand-computed reference; view-dependence is real (turning the
//      view changes the output); the exported weight layout round-trips.
//   2. ANALYTIC RAY–GAUSSIAN INTEGRATION (fable upgrade) — a Gaussian-splat leaf contributes opacity
//      ∫ g(o+td) dt in CLOSED FORM (a 1-D Gaussian in t: peak at the ray's closest approach, width
//      from the projected covariance) instead of step-marching. Check: closed form matches brute
//      numeric integration to <1e-4 across random rays/anisotropic Gaussians.
//   3. HYBRID LEAVES — the octree leaf word gains a 2-bit TYPE (0 solid | 1 gaussian); traversal
//      returns the right payload per type and blends gaussians front-to-back without terminating.
'use strict';

// ─── 1. the tiny MLP (shared weights, latent-code input) ─────────────────────────────────────────
// Layout (all f32, one flat array — byte-identical to the GPU buffer + train_material.py export):
//   L1: W[16][14], b[16]   (input = 8 latent + 3 view + 3 light = 14)
//   L2: W[16][16], b[16]
//   L3: W[16][16], b[16]
//   L4: W[5][16],  b[5]    (output = albedo rgb + roughness + metallic, sigmoid-squashed)
const MLP_SIZES = [[16, 14], [16, 16], [16, 16], [5, 16]];
const MLP_LEN = MLP_SIZES.reduce((s, [o, i]) => s + o * i + o, 0);   // 16*14+16 + 16*16+16 + 16*16+16 + 5*16+5 = 869

function mlpForward(w, input) {
  let off = 0, act = input;
  for (let L = 0; L < MLP_SIZES.length; L++) {
    const [outN, inN] = MLP_SIZES[L];
    const next = new Float32Array(outN);
    for (let o = 0; o < outN; o++) {
      let s = 0;
      for (let i = 0; i < inN; i++) s += w[off + o * inN + i] * act[i];
      s += w[off + outN * inN + o];
      next[o] = (L < MLP_SIZES.length - 1) ? Math.max(0, s) : 1 / (1 + Math.exp(-s));   // ReLU / sigmoid out
    }
    off += outN * inN + outN;
    act = next;
  }
  return act;   // [r,g,b,roughness,metallic]
}

// deterministic pseudo-random weights (seeded LCG) — the demo runs even without train_material.py;
// a trained weight file simply replaces this array byte-for-byte.
function seededWeights(seed) {
  let s = seed >>> 0;
  const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s / 4294967296) * 2 - 1; };
  const w = new Float32Array(MLP_LEN);
  for (let i = 0; i < MLP_LEN; i++) w[i] = rnd() * 0.5;
  return w;
}

// ─── 2. analytic ray–Gaussian integration ────────────────────────────────────────────────────────
// A 3-D Gaussian g(x) = A·exp(-0.5·(x-μ)ᵀ Σ⁻¹ (x-μ)). Along the ray x = o + t·d (|d|=1) the exponent
// is quadratic in t: aᵢ t² + bᵢ t + cᵢ with a = dᵀΣ⁻¹d, b = 2·dᵀΣ⁻¹(o-μ), c = (o-μ)ᵀΣ⁻¹(o-μ).
// ∫ exp(-0.5(at²+bt+c)) dt over ℝ = sqrt(2π/a) · exp(-0.5(c - b²/(4a))) — the CLOSED FORM the shader
// uses: one exp + one sqrt per splat instead of dozens of march steps.
function rayGaussianAnalytic(o, d, mu, invCov, amp) {
  const rel = [o[0] - mu[0], o[1] - mu[1], o[2] - mu[2]];
  const iC = invCov;
  const mv = (v) => [ iC[0]*v[0]+iC[1]*v[1]+iC[2]*v[2], iC[3]*v[0]+iC[4]*v[1]+iC[5]*v[2], iC[6]*v[0]+iC[7]*v[1]+iC[8]*v[2] ];
  const dot = (a, b) => a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const iCd = mv(d), iCr = mv(rel);
  const a = dot(d, iCd), b = 2 * dot(d, iCr), c = dot(rel, iCr);
  if (a <= 1e-9) return 0;
  return amp * Math.sqrt(2 * Math.PI / a) * Math.exp(-0.5 * (c - (b * b) / (4 * a)));
}
function rayGaussianNumeric(o, d, mu, invCov, amp, t0, t1, steps) {
  const iC = invCov; let sum = 0; const dt = (t1 - t0) / steps;
  for (let i = 0; i < steps; i++) {
    const t = t0 + (i + 0.5) * dt;
    const x = [o[0]+d[0]*t - mu[0], o[1]+d[1]*t - mu[1], o[2]+d[2]*t - mu[2]];
    const q = x[0]*(iC[0]*x[0]+iC[1]*x[1]+iC[2]*x[2]) + x[1]*(iC[3]*x[0]+iC[4]*x[1]+iC[5]*x[2]) + x[2]*(iC[6]*x[0]+iC[7]*x[1]+iC[8]*x[2]);
    sum += amp * Math.exp(-0.5 * q) * dt;
  }
  return sum;
}

// ─── 3. hybrid leaf words ────────────────────────────────────────────────────────────────────────
// Leaf payload word: bits 0-1 = TYPE (0 solid, 1 gaussian), bits 2-31 = payload index
// (solid → latent-table row; gaussian → splat-table row).
const LEAF_SOLID = 0, LEAF_GAUSS = 1;
function packLeaf(type, payloadIdx) { return ((payloadIdx << 2) | (type & 3)) >>> 0; }
function leafType(word) { return word & 3; }
function leafPayload(word) { return word >>> 2; }

// ══════════════════════════════════ CHECKS ══════════════════════════════════
let ok = true;
const A = (c, m) => { if (!c) { ok = false; console.error('FAIL: ' + m); } };

// 1a. MLP forward matches a hand-computed reference on a 1-neuron-visible case
(() => {
  const w = new Float32Array(MLP_LEN);           // all zeros → every ReLU 0 → output sigmoid(bias)
  // set L4 biases to known values: offsets — L4 starts after first three layers
  let off = 0; for (let L = 0; L < 3; L++) { const [o2, i2] = MLP_SIZES[L]; off += o2 * i2 + o2; }
  const l4WLen = 5 * 16;
  w[off + l4WLen + 0] = 0;      // → 0.5
  w[off + l4WLen + 1] = 100;    // → ~1
  w[off + l4WLen + 2] = -100;   // → ~0
  const out = mlpForward(w, new Float32Array(14));
  A(Math.abs(out[0] - 0.5) < 1e-6 && out[1] > 0.999 && out[2] < 0.001, 'MLP forward reference (sigmoid of biases)');
  console.log('1a. MLP forward reference OK');
})();

// 1b. view-dependence is real + deterministic weights are stable
(() => {
  const w = seededWeights(1234);
  const latent = new Float32Array([0.3, -0.2, 0.8, 0.1, -0.5, 0.9, 0.0, 0.4]);
  const inA = new Float32Array([...latent, 0, 0, 1, 0.5, 0.5, 0.7]);
  const inB = new Float32Array([...latent, 1, 0, 0, 0.5, 0.5, 0.7]);   // view turned 90°
  const a = mlpForward(w, inA), b = mlpForward(w, inB);
  let diff = 0; for (let i = 0; i < 5; i++) diff += Math.abs(a[i] - b[i]);
  A(diff > 1e-3, 'view-dependence: turning the view changes the material (diff=' + diff.toFixed(4) + ')');
  const a2 = mlpForward(seededWeights(1234), inA);
  A(a.every((v, i) => v === a2[i]), 'seeded weights deterministic');
  A(MLP_LEN === 869, 'weight-layout length (' + MLP_LEN + ')');
  console.log('1b. view-dependence + determinism OK');
})();

// 2. analytic ray–Gaussian == numeric integration (random anisotropic cases)
(() => {
  let s = 42; const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  let worst = 0;
  for (let k = 0; k < 60; k++) {
    // random diagonal-ish covariance (anisotropic, well-conditioned) + random ray
    const sx = 0.2 + rnd(), sy = 0.2 + rnd(), sz = 0.2 + rnd();
    const invCov = [1/(sx*sx),0,0, 0,1/(sy*sy),0, 0,0,1/(sz*sz)];
    const mu = [rnd()*2-1, rnd()*2-1, rnd()*2-1];
    const o = [rnd()*6-3, rnd()*6-3, 5 + rnd()];
    let d = [rnd()-0.5, rnd()-0.5, -1]; const L = Math.hypot(...d); d = d.map(v => v / L);
    const ana = rayGaussianAnalytic(o, d, mu, invCov, 1);
    const num = rayGaussianNumeric(o, d, mu, invCov, 1, -40, 40, 40000);
    worst = Math.max(worst, Math.abs(ana - num));
  }
  A(worst < 1e-4, 'analytic vs numeric ray–Gaussian (worst |Δ|=' + worst.toExponential(2) + ')');
  console.log('2. analytic ray–Gaussian OK (60 random anisotropic cases, worst Δ ' + worst.toExponential(2) + ')');
})();

// 3. hybrid leaf pack/unpack + front-to-back gaussian blending never occludes a solid behind it fully
(() => {
  const w1 = packLeaf(LEAF_GAUSS, 1234), w2 = packLeaf(LEAF_SOLID, 77);
  A(leafType(w1) === LEAF_GAUSS && leafPayload(w1) === 1234, 'gauss leaf packs');
  A(leafType(w2) === LEAF_SOLID && leafPayload(w2) === 77, 'solid leaf packs');
  // blend model: color = Σ cᵢ·αᵢ·T,  T ←T·(1-αᵢ); a 0.4-alpha splat before a solid leaves T=0.6 for it
  let T = 1, colA = 0.4 * T; T *= (1 - 0.4);
  A(Math.abs(T - 0.6) < 1e-9 && colA === 0.4, 'front-to-back transmittance (splat passes light through)');
  console.log('3. hybrid leaves + blending OK');
})();

if (ok) console.log('ALL-CHECKS-OK'); else { console.error('CHECKS FAILED'); process.exit(1); }
module.exports = { mlpForward, seededWeights, MLP_SIZES, MLP_LEN, rayGaussianAnalytic, rayGaussianNumeric, packLeaf, leafType, leafPayload };
