// SplatCanvas exportPLY / exportPLY4D — pure .ply serialisation, no THREE needed (THREE is passed to
// the constructor, never imported). A fake `this` carrying the raw attribute arrays drives the two
// export methods directly, so the 3DGS header + tau-bucketing stay regression-tested in the gate.
const { test } = require('node:test');
const assert = require('node:assert');

function fakeCanvas() {
  // 5 splats, tau spread 0 → 1, each a single colour + live alpha
  const aOff = new Float32Array(15), aCol = new Float32Array(15), aSA = new Float32Array(10), aTau = new Float32Array(10);
  for (let k = 0; k < 5; k++) {
    aOff[k * 3] = k; aOff[k * 3 + 1] = 0; aOff[k * 3 + 2] = 0;
    aCol[k * 3] = k / 4; aCol[k * 3 + 1] = 0.5; aCol[k * 3 + 2] = 0.5;
    aSA[k * 2] = 0.05; aSA[k * 2 + 1] = 0.9;
    aTau[k * 2] = k / 4; aTau[k * 2 + 1] = 0.06;
  }
  return { n: 5, aOff: { array: aOff }, aCol: { array: aCol }, aSA: { array: aSA }, aTau: { array: aTau } };
}

test('exportPLY4D buckets splats into nFrames by tau and emits valid 3DGS .ply frames', async () => {
  const { SplatCanvas } = await import('../public/farmforge/lib/splatcanvas.js');
  const fake = fakeCanvas();
  fake._plyBlob = SplatCanvas.prototype._plyBlob;

  const blobs = SplatCanvas.prototype.exportPLY4D.call(fake, 4);   // tau slots 0, 0.25, 0.5, 0.75, 1 → 4 frames
  assert.strictEqual(blobs.length, 4);

  const heads = await Promise.all(blobs.map(async b => await b.text()));
  for (const h of heads) {
    assert.match(h, /^ply\nformat binary_little_endian 1\.0/);
    assert.match(h, /comment worldtree_sizeM/);
    assert.match(h, /property float f_dc_0/);      // 3DGS SH-DC layout, not bare xyz
  }
  // tau → nearest slot: 0→0, 0.25→1, 0.5→2 (round(0.5*3)=2), 0.75→2 (round(0.75*3)=2), 1→3
  const counts = heads.map(h => Number((h.match(/element vertex (\d+)/) || [])[1]));
  assert.deepStrictEqual(counts, [1, 1, 2, 1]);
});

test('exportPLY emits a single .ply with every live splat', async () => {
  const { SplatCanvas } = await import('../public/farmforge/lib/splatcanvas.js');
  const fake = fakeCanvas();
  fake._plyBlob = SplatCanvas.prototype._plyBlob;

  const blob = SplatCanvas.prototype.exportPLY.call(fake);
  const text = await blob.text();
  assert.match(text, /element vertex 5/);
  assert.match(text, /property float rot_3/);      // identity quaternion tail present
});
