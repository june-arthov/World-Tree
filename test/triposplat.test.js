// test/triposplat.test.js — the image→splat generation service, WITHOUT hitting HF.
// Covers the gates (missing image, oversize, bad format, rate-limit) + the output-dir
// wiring. The real Zero-GPU round-trip is a live check (slow + non-deterministic), not
// a `npm test` unit — see the opt-in HH test below (skipped unless TRIPOSPLAT_LIVE=1).
'use strict';

const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const fs = require('fs');
const path = require('path');

const express = require('express');

function mount() {
  const app = express();
  app.use(express.json({ limit: '30mb' }));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'triposplat-'));
  require('../server/services/triposplat')(app, dir);
  return { app, dir };
}

function post(app, body) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, async () => {
      const port = server.address().port;
      try {
        const r = await fetch('http://127.0.0.1:' + port + '/api/triposplat/generate', {
          method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}),
        });
        resolve({ status: r.status, body: await r.json().catch(() => ({})) });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

// a tiny valid 1×1 PNG (base64) — just enough to pass the size/format gates without HF
const TINY_PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

test('triposplat: missing image → 400', async () => {
  const { app, dir } = mount();
  const r = await post(app, {});
  assert.strictEqual(r.status, 400);
  assert.match(r.body.error, /imageDataBase64 required/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('triposplat: oversize image → 413', async () => {
  const { app, dir } = mount();
  const big = 'A'.repeat(21 * 1024 * 1024);
  const r = await post(app, { imageDataBase64: big, mime: 'image/jpeg' });
  assert.strictEqual(r.status, 413);
  assert.match(r.body.error, /too large/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('triposplat: bad output_format → 400', async () => {
  const { app, dir } = mount();
  const r = await post(app, { imageDataBase64: TINY_PNG, mime: 'image/png', output_format: 'glb' });
  assert.strictEqual(r.status, 400);
  assert.match(r.body.error, /output_format/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('triposplat: 3/hour rate limit → 429 on 4th', async () => {
  const { app, dir } = mount();
  // empty bodies still fill the bucket (rate-limit check runs before validation)
  await post(app, {});
  await post(app, {});
  await post(app, {});
  const r = await post(app, {});
  assert.strictEqual(r.status, 429);
  assert.match(r.body.error, /rate limit/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// Opt-in LIVE test: TRIPOSPLAT_LIVE=1 npm test — proves the real Zero-GPU round-trip.
// Slow (cold start) and shared-resource; off by default so the gate stays fast + hermetic.
test('triposplat: LIVE HF round-trip (opt-in)', { skip: process.env.TRIPOSPLAT_LIVE !== '1' }, async () => {
  const { app, dir } = mount();
  const r = await post(app, { imageDataBase64: TINY_PNG, mime: 'image/png', steps: 10, num_gaussians: 4096 });
  assert.strictEqual(r.status, 200, JSON.stringify(r.body));
  assert.strictEqual(r.body.ok, true);
  assert.match(r.body.url, /^\/uploads\/triposplat\//);
  assert.ok(r.body.count > 0, 'should report a vertex count');
  assert.ok(fs.existsSync(path.join(dir, 'uploads', 'triposplat', path.basename(r.body.url))), 'ply written to disk');
  fs.rmSync(dir, { recursive: true, force: true });
});
