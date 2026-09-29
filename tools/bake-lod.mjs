#!/usr/bin/env node
// bake-lod.mjs — offline LOD baker (RENDER-X10-RND.md R1). The ACTUATOR for the numbers the
// forge already measures: renderer.info reports draw calls / triangles, but the measurement
// layer can only report. This welds + simplifies a GLB into N LOD levels via gltf-transform
// (meshoptimizer under the hood) — fully offline, no main-thread stall — and writes lodN.glb
// files + a manifest THREE.LOD can consume. Verifiable by running it and reading the counts.
//
//   node tools/bake-lod.mjs <input.glb> <outDir> [r1 r2 ...]     (default ratios 0.5 0.25 0.1)
//
// Emits: <name>.lod0.glb (original, full res), <name>.lodN.glb (simplified), <name>.lod-manifest.json
import { NodeIO } from '@gltf-transform/core';
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { basename, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const io = new NodeIO();
const CLI = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', '.bin', 'gltf-transform');

function countTriangles(doc) {
  let tris = 0;
  for (const mesh of doc.getRoot().listMeshes()) {
    for (const prim of mesh.listPrimitives()) {
      const idx = prim.getIndices();
      const pos = prim.getAttribute('POSITION');
      const n = idx ? idx.getCount() : (pos ? pos.getCount() : 0);
      tris += Math.floor(n / 3);
    }
  }
  return tris;
}
const load = (p) => io.read(p);   // io.read() takes a path/URI string and reads it itself
const run = (cmd) => execSync(cmd, { stdio: 'ignore', timeout: 180000 });

// ── selftest ──
if (process.argv.includes('--selftest')) {
  const assert = (await import('node:assert')).default;
  assert.strictEqual(typeof countTriangles, 'function');
  assert.strictEqual(typeof io.writeBinary, 'function');
  assert.ok(CLI.endsWith('gltf-transform'), 'CLI path resolves');
  console.log('bake-lod self-test: OK');
  process.exit(0);
}

const [input, outDir, ...ratioArgs] = process.argv.slice(2);
if (!input || !outDir) {
  console.error('usage: node tools/bake-lod.mjs <input.glb> <outDir> [r1 r2 ...]');
  process.exit(1);
}
const ratios = ratioArgs.length ? ratioArgs.map(Number).filter((n) => n > 0 && n < 1) : [0.5, 0.25, 0.1];
if (!ratios.length) { console.error('no valid ratios (must be 0 < r < 1)'); process.exit(1); }
const base = basename(input, '.glb');
mkdirSync(outDir, { recursive: true });

const src = await load(input);
const fullTris = countTriangles(src);
// LOD 0 = the original, byte-for-byte (no weld — keep the source pristine)
writeFileSync(join(outDir, base + '.lod0.glb'), readFileSync(input));
const levels = [{ level: 0, ratio: 1, triangles: fullTris, file: base + '.lod0.glb' }];
console.log(`${base}: full res = ${fullTris.toLocaleString()} tris`);

for (let i = 0; i < ratios.length; i++) {
  const ratio = ratios[i];
  const file = base + '.lod' + (i + 1) + '.glb';
  const outFile = join(outDir, file);
  const welded = join(tmpdir(), `lod-${process.pid}-${i}-w.glb`);
  try {
    run(`"${CLI}" weld "${input}" "${welded}"`);            // weld first — split verts limit the simplifier
    // --error is a fraction of mesh radius; the CLI default (0.0001) is so tight it quits before
    // reaching the ratio. 0.1 (10% of radius) lets the ratio actually land while keeping shape.
    run(`"${CLI}" simplify "${welded}" "${outFile}" --ratio ${ratio} --error 0.1`);
  } finally {
    try { rmSync(welded, { force: true }); } catch (e) {}
  }
  const tris = countTriangles(await load(outFile));
  levels.push({ level: i + 1, ratio, triangles: tris, file });
  console.log(`  lod${i + 1} (ratio ${ratio}) → ${tris.toLocaleString()} tris  (${(tris / fullTris * 100).toFixed(1)}% of full)`);
}

const manifest = { name: base, source: input, generatedAt: new Date().toISOString(), fullTriangles: fullTris, levels };
writeFileSync(join(outDir, base + '.lod-manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`\n✓ baked ${base} → ${levels.length} LOD levels in ${outDir}  (manifest: ${base}.lod-manifest.json)`);
