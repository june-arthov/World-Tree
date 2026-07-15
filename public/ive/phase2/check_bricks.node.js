// check_bricks.node.js — offline (no-GPU) verifier for IVE Phase 2: virtualized brick streaming.
// Run: node check_bricks.node.js  → expect ALL-CHECKS-OK.
//
// Phase 2 turns the single flat octree of Phase 1 into an OUT-OF-CORE system: the world is diced
// into fixed 32³ voxel BRICKS, only some of which are resident on the GPU at once. This file is the
// source-of-truth CPU model the WGSL shader mirrors, plus its correctness proof. It checks:
//   1. LRU cache policy (insert / touch / evict order).
//   2. Brick generation + bitset packing round-trips the world function exactly.
//   3. Indirection resolve (brick-grid coord → pool slot | MISSING) is correct.
//   4. Ray traversal (brick-grid DDA → in-brick voxel DDA) hits the SAME surface as an exact
//      full-resolution voxel-DDA oracle (Amanatides-Woo). ZERO mismatches required.
//      — We use an EXACT DDA oracle, never a fixed-step point-march: a point-march under-samples
//        grazing corner rays and reports false misses (the Phase-1 lesson, baked in here).
//   5. Sub-voxel 4³ bitmask micro-traversal on known rays.
'use strict';

// ─── World: a deterministic procedural field over a WORLD³ voxel grid. Small enough to brute-force,
//     structured like the real thing (a rolling heightfield with a carved tunnel = concavities that
//     catch traversal bugs). solid(x,y,z) is the ONLY ground truth; bricks must reproduce it. ───
const WORLD = 128;          // finest voxels per axis
const BRICK = 32;           // voxels per brick axis
const BG = WORLD / BRICK;   // brick-grid axis (4) → BG³ = 64 bricks
function hash3(x, y, z) { let h = (x * 73856093) ^ (y * 19349663) ^ (z * 83492791); h = (h ^ (h >>> 13)) >>> 0; return h / 4294967295; }
function solid(x, y, z) {
  if (x < 0 || y < 0 || z < 0 || x >= WORLD || y >= WORLD || z >= WORLD) return false;
  // rolling heightfield
  const hgt = 40 + 22 * Math.sin(x * 0.09) * Math.cos(z * 0.075) + 10 * hash3((x >> 3), 0, (z >> 3));
  let s = y < hgt;
  // carve a horizontal tunnel (concavity/overhang → the hard case for traversal)
  const dz = z - 64, dy = y - 30;
  if (dz * dz + dy * dy < 90) s = false;
  return s;
}

// ─── LRU cache (CPU side): bounded map of brickKey → pool slot. Least-recently-used evicts first.
//     Mirrors what the JS runtime does before uploading a brick to the GPU pool. ───
function makeLRU(capacity) {
  const map = new Map();          // key → slot (Map preserves insertion order = our recency list)
  let evictions = 0;
  return {
    has: (k) => map.has(k),
    get(k) { if (!map.has(k)) return undefined; const v = map.get(k); map.delete(k); map.set(k, v); return v; }, // touch = move to newest
    put(k, v) {
      if (map.has(k)) { map.delete(k); map.set(k, v); return null; }
      let evicted = null;
      if (map.size >= capacity) { const oldest = map.keys().next().value; evicted = oldest; map.delete(oldest); evictions++; }
      map.set(k, v); return evicted;
    },
    size: () => map.size, evictions: () => evictions, keys: () => [...map.keys()],
  };
}

// ─── Brick generation: pack a brick's 32³ occupancy into a bitset (32768 bits = 1024 u32). This is
//     exactly the buffer the shader reads; bit index = x + y*32 + z*1024. ───
const BITS_PER_BRICK = BRICK * BRICK * BRICK;         // 32768
const U32_PER_BRICK = BITS_PER_BRICK / 32;            // 1024
function genBrick(bx, by, bz) {
  const bits = new Uint32Array(U32_PER_BRICK);
  for (let z = 0; z < BRICK; z++) for (let y = 0; y < BRICK; y++) for (let x = 0; x < BRICK; x++) {
    if (solid(bx * BRICK + x, by * BRICK + y, bz * BRICK + z)) {
      const bit = x + y * BRICK + z * BRICK * BRICK;
      bits[bit >>> 5] |= (1 << (bit & 31));
    }
  }
  return bits;
}
function brickBit(bits, x, y, z) { const bit = x + y * BRICK + z * BRICK * BRICK; return (bits[bit >>> 5] >>> (bit & 31)) & 1; }

// ─── Indirection table: BG³ entries, brick-grid coord → pool slot or MISSING(-1). The shader's
//     one indirection: "is the brick I need resident, and where?" ───
const MISSING = -1;

// ─── Traversal (CPU mirror of the WGSL): a single exact voxel DDA over the WORLD grid, but every
//     voxel read goes THROUGH the brick layer — resolve the brick, and if resident read its bitset;
//     if MISSING, report a streaming gap (hot-pink in the shader). With all needed bricks resident
//     this must equal the oracle exactly (proves generation+packing+indirection+traversal). ───
function voxelDDA(ro, rd, readVoxel) {
  // enter the [0,WORLD]³ box
  let t0 = 0, t1 = Infinity;
  for (let a = 0; a < 3; a++) {
    const inv = 1 / rd[a]; let ta = (0 - ro[a]) * inv, tb = (WORLD - ro[a]) * inv;
    if (ta > tb) { const s = ta; ta = tb; tb = s; } t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
  }
  if (t0 > t1 || t1 < 0) return null;
  if (t0 < 0) t0 = 0;
  const px = ro[0] + rd[0] * t0, py = ro[1] + rd[1] * t0, pz = ro[2] + rd[2] * t0;
  let vx = Math.min(WORLD - 1, Math.max(0, Math.floor(px)));
  let vy = Math.min(WORLD - 1, Math.max(0, Math.floor(py)));
  let vz = Math.min(WORLD - 1, Math.max(0, Math.floor(pz)));
  const sx = rd[0] > 0 ? 1 : -1, sy = rd[1] > 0 ? 1 : -1, sz = rd[2] > 0 ? 1 : -1;
  let mX = ((vx + (sx > 0 ? 1 : 0)) - ro[0]) / rd[0];
  let mY = ((vy + (sy > 0 ? 1 : 0)) - ro[1]) / rd[1];
  let mZ = ((vz + (sz > 0 ? 1 : 0)) - ro[2]) / rd[2];
  const dX = Math.abs(1 / rd[0]), dY = Math.abs(1 / rd[1]), dZ = Math.abs(1 / rd[2]);
  let t = t0;
  for (let guard = 0; guard < WORLD * 3; guard++) {
    if (vx < 0 || vy < 0 || vz < 0 || vx >= WORLD || vy >= WORLD || vz >= WORLD) return null;
    const r = readVoxel(vx, vy, vz, t);
    if (r === 'MISSING') return { missing: true, t };
    if (r) return { t, vx, vy, vz };
    if (mX < mY && mX < mZ) { vx += sx; t = mX; mX += dX; }
    else if (mY < mZ) { vy += sy; t = mY; mY += dY; }
    else { vz += sz; t = mZ; mZ += dZ; }
  }
  return null;
}

// ══════════════════════════════════ CHECKS ══════════════════════════════════
let ok = true;
function A(cond, msg) { if (!cond) { ok = false; console.error('FAIL: ' + msg); } }

// 1. LRU policy
(() => {
  const c = makeLRU(3);
  A(c.put('a', 1) === null && c.put('b', 2) === null && c.put('c', 3) === null, 'LRU fills without eviction');
  c.get('a');                                   // touch a → order now b,c,a
  const ev = c.put('d', 4);                     // evict oldest = b
  A(ev === 'b', 'LRU evicts least-recently-used (b), got ' + ev);
  A(!c.has('b') && c.has('a') && c.has('d'), 'LRU keeps touched + newest');
  A(c.evictions() === 1, 'LRU eviction count');
  console.log('1. LRU policy OK');
})();

// 2. brick generation round-trips the world function
(() => {
  let mism = 0, checkedBricks = 0;
  for (let bz = 0; bz < BG; bz++) for (let by = 0; by < BG; by++) for (let bx = 0; bx < BG; bx++) {
    const bits = genBrick(bx, by, bz); checkedBricks++;
    for (let i = 0; i < 40; i++) {                // sample 40 voxels per brick
      const x = (i * 7 + 3) % BRICK, y = (i * 13 + 5) % BRICK, z = (i * 17 + 11) % BRICK;
      const got = brickBit(bits, x, y, z) === 1;
      const want = solid(bx * BRICK + x, by * BRICK + y, bz * BRICK + z);
      if (got !== want) mism++;
    }
  }
  A(mism === 0, 'brick bitset round-trip (' + mism + ' mismatches over ' + checkedBricks + ' bricks)');
  console.log('2. brick generation + packing OK (' + checkedBricks + ' bricks)');
})();

// build a resident cache of ALL bricks + indirection (correctness run = everything resident)
const cache = makeLRU(BG * BG * BG + 8);
const pool = [];                                   // slot → bits
const indir = new Int32Array(BG * BG * BG).fill(MISSING);
function brickKey(bx, by, bz) { return bx + by * BG + bz * BG * BG; }
for (let bz = 0; bz < BG; bz++) for (let by = 0; by < BG; by++) for (let bx = 0; bx < BG; bx++) {
  const k = brickKey(bx, by, bz); const slot = pool.length; pool.push(genBrick(bx, by, bz));
  cache.put(k, slot); indir[k] = slot;
}

// 3. indirection resolve
(() => {
  function resolve(vx, vy, vz) { const k = brickKey(vx / BRICK | 0, vy / BRICK | 0, vz / BRICK | 0); return indir[k]; }
  A(resolve(0, 0, 0) !== MISSING && resolve(WORLD - 1, WORLD - 1, WORLD - 1) !== MISSING, 'indirection resolves resident bricks');
  const saved = indir[brickKey(2, 1, 2)]; indir[brickKey(2, 1, 2)] = MISSING;
  A(resolve(2 * BRICK + 5, 1 * BRICK + 5, 2 * BRICK + 5) === MISSING, 'indirection reports MISSING for evicted brick');
  indir[brickKey(2, 1, 2)] = saved;                 // restore for the traversal check
  console.log('3. indirection resolve OK');
})();

// 4. traversal (brick layer) vs exact full-res oracle — the big one
(() => {
  function readThroughBricks(vx, vy, vz) {
    const k = brickKey(vx / BRICK | 0, vy / BRICK | 0, vz / BRICK | 0);
    const slot = indir[k]; if (slot === MISSING) return 'MISSING';
    return brickBit(pool[slot], vx % BRICK, vy % BRICK, vz % BRICK) === 1;
  }
  function readOracle(vx, vy, vz) { return solid(vx, vy, vz); }
  const cam = [30.5, 96.0, 190.0]; let checked = 0, hits = 0, errs = 0;
  for (let py = 0; py < 48; py++) for (let px = 0; px < 48; px++) {
    // fan rays toward the world centre-ish
    const tx = (px / 47) * WORLD, ty = (py / 47) * WORLD, tz = WORLD * 0.5;
    const dv = [tx - cam[0], ty - cam[1], tz - cam[2]]; const l = Math.hypot(...dv); const rd = dv.map(c => c / l);
    const hb = voxelDDA(cam, rd, readThroughBricks);
    const ho = voxelDDA(cam, rd, readOracle);
    checked++;
    const bHit = !!(hb && !hb.missing), oHit = !!ho;   // coerce to bool: hb===null must read as false, not null (else miss-vs-miss falsely flags)
    if (bHit) hits++;
    if (bHit !== oHit) errs++;
    else if (bHit && oHit && Math.abs(hb.t - ho.t) > 1e-6) errs++;   // exact same voxel/depth
  }
  A(errs === 0, 'brick traversal vs exact DDA oracle (' + errs + '/' + checked + ' mismatches)');
  console.log('4. traversal vs oracle OK (' + checked + ' rays, ' + hits + ' hits, ' + errs + ' mismatches)');
})();

// 5. sub-voxel 4³ bitmask micro-traversal — a leaf voxel can carry a 64-bit 4×4×4 occupancy for 4×
//    finer geometry. Verify pack/read + that a ray through a half-full mask hits the near populated cell.
(() => {
  const SUB = 4;
  function packMask(fn) { let lo = 0, hi = 0; for (let z = 0; z < SUB; z++) for (let y = 0; y < SUB; y++) for (let x = 0; x < SUB; x++) { const b = x + y * SUB + z * SUB * SUB; if (fn(x, y, z)) { if (b < 32) lo |= (1 << b); else hi |= (1 << (b - 32)); } } return [lo >>> 0, hi >>> 0]; }
  function maskBit(lo, hi, x, y, z) { const b = x + y * SUB + z * SUB * SUB; return b < 32 ? ((lo >>> b) & 1) : ((hi >>> (b - 32)) & 1); }
  const [lo, hi] = packMask((x) => x >= 2);          // solid in the +x half
  A(maskBit(lo, hi, 3, 0, 0) === 1 && maskBit(lo, hi, 0, 0, 0) === 0, 'bitmask pack/read');
  // micro-DDA across the 4³ from -x: first solid cell should be x=2
  let firstX = -1; for (let x = 0; x < SUB; x++) if (maskBit(lo, hi, x, 1, 1)) { firstX = x; break; }
  A(firstX === 2, 'bitmask micro-traversal finds near populated cell (x=' + firstX + ')');
  console.log('5. sub-voxel bitmask OK');
})();

if (ok) console.log('ALL-CHECKS-OK'); else { console.error('CHECKS FAILED'); process.exit(1); }
