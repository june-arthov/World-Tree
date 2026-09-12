// triposplat schema — the self-upgrade contract. The forge renders its studio from
// GET /api/triposplat/schema; this test pins the schema SHAPE (params valid, backends
// declared) and the backend-availability resolver, so adding a param/backend can't
// silently break the client renderer.
const { test } = require('node:test');
const assert = require('node:assert');

const svc = require('../server/services/triposplat.js');
const { TOOL_SCHEMA, backendAvailable } = (svc && svc._test) || {};

test('triposplat schema declares valid params + backends', () => {
  assert.ok(TOOL_SCHEMA, 'schema present');
  assert.ok(Array.isArray(TOOL_SCHEMA.params) && TOOL_SCHEMA.params.length >= 3);
  for (const p of TOOL_SCHEMA.params) {
    assert.ok(p.id && p.type && p.default !== undefined, 'param ' + JSON.stringify(p) + ' needs id/type/default');
    if (p.type === 'range') assert.ok(p.min < p.max, 'range param ' + p.id + ' needs min<max');
    if (p.type === 'select') assert.ok(Array.isArray(p.options) && p.options.length, 'select param ' + p.id + ' needs options');
  }
  assert.ok(TOOL_SCHEMA.backends.some((b) => b.id === 'hf-zerogpu'));
  assert.ok(TOOL_SCHEMA.backends.some((b) => b.id === 'custom-gpu'));
  assert.ok(TOOL_SCHEMA.backends.some((b) => b.id === 'mjolnir-worker'));
});

test('advanced self-host params declare a backends whitelist (gate contract)', () => {
  const byId = Object.fromEntries(TOOL_SCHEMA.params.map((p) => [p.id, p]));
  const advanced = ['shift', 'erode_radius'];
  for (const id of advanced) {
    assert.ok(byId[id], id + ' present');
    assert.ok(Array.isArray(byId[id].backends) && byId[id].backends.length, id + ' declares backends');
    assert.ok(byId[id].backends.includes('custom-gpu') && byId[id].backends.includes('mjolnir-worker'), id + ' is self-host-only');
    assert.ok(!byId[id].backends.includes('hf-zerogpu'), id + ' not on the shared HF space');
  }
  // common params omit `backends` = all backends
  assert.strictEqual(byId.seed.backends, undefined, 'common param has no whitelist');
});

test('defaults + ranges match the upstream TripoSplat pipeline (verified vs source)', () => {
  const byId = Object.fromEntries(TOOL_SCHEMA.params.map((p) => [p.id, p]));
  assert.strictEqual(byId.shift.default, 3, 'shift default 3.0');
  assert.ok(byId.shift.min > 0, 'shift min > 0 (0 is degenerate)');
  assert.strictEqual(byId.erode_radius.default, 1, 'erode_radius default 1');
  assert.ok(byId.num_gaussians.options.every((o) => o >= 32768), 'num_gaussians options all >= 32768 (pipeline asserts)');
  assert.strictEqual(byId.num_gaussians.default, 262144);
  assert.strictEqual(byId.guidance_scale.default, 3);
  assert.strictEqual(byId.steps.default, 20);
});

test('backend availability resolves hf always-on, self-host slots env-gated', () => {
  assert.strictEqual(backendAvailable('hf-zerogpu'), true);
  // the self-host slots are provisioned iff their URL env is set
  assert.strictEqual(backendAvailable('custom-gpu'), !!process.env.TRIPOSPLAT_CUSTOM_URL);
  assert.strictEqual(backendAvailable('mjolnir-worker'), !!process.env.TRIPOSPLAT_MJOLNIR_URL);
  assert.strictEqual(backendAvailable('nonsense'), false);
});
