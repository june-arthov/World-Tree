// Tests for server/services/poem-dreamball.js
// Mocks jelly-server so the suite stays fast and dependency-free.

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert');
const express = require('express');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

const ROOT = path.resolve(__dirname, '..');

// Helper: create a temp DATA_DIR and mount the service.
async function makeApp() {
  const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'poem-dreamball-test-'));
  const app = express();
  app.use(express.json());
  require(path.join(ROOT, 'server/services/identikey'))(app, DATA_DIR);
  require(path.join(ROOT, 'server/services/tree-trunk'))(app, DATA_DIR);
  require(path.join(ROOT, 'server/services/poem-dreamball'))(app, DATA_DIR);
  return { app, DATA_DIR };
}

function cleanup(dir) {
  try { fs.rmSync(dir, { recursive: true, force: true }); } catch (_) {}
}

function request(app, method, url, body) {
  return new Promise((resolve, reject) => {
    const req = { method, url, headers: { 'content-type': 'application/json' } };
    const res = {
      statusCode: 200,
      headers: {},
      body: null,
      status(n) { this.statusCode = n; return this; },
      setHeader(k, v) { this.headers[k] = v; },
      json(o) { this.body = o; resolve(this); },
      send(o) { this.body = o; resolve(this); }
    };
    app(req, res, (err) => { if (err) reject(err); });
    if (body) req.body = body;
  });
}

// A tiny in-process Express-like router handler, because app(req,res) only works
// after routes are registered but does not parse the URL path for params nicely.
// Instead we use supertest-style by binding to a random port.
function fetchLocal(app, method, path, body) {
  return new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', async () => {
      const port = server.address().port;
      try {
        const init = { method, headers: { 'content-type': 'application/json' } };
        if (body) init.body = JSON.stringify(body);
        const r = await fetch(`http://127.0.0.1:${port}${path}`, init);
        const text = await r.text();
        let json = null;
        try { json = JSON.parse(text); } catch (_) { json = text; }
        resolve({ status: r.status, body: json });
      } catch (e) {
        reject(e);
      } finally {
        server.close();
      }
    });
  });
}

describe('poem-dreamball service', () => {
  let originalFetch;
  let jellyCalls = [];

  before(() => {
    originalFetch = global.fetch;
    global.fetch = async (url, init) => {
      // Let the test's own local HTTP requests pass through to the real fetch.
      if (String(url).startsWith('http://127.0.0.1')) return originalFetch(url, init);
      jellyCalls.push({ url, init });
      if (url.includes('/dreamballs') && init && init.method === 'POST') {
        const body = JSON.parse(init.body);
        assert.strictEqual(body.type, 'agent');
        assert.ok(body.slots.memory);
        assert.ok(body.slots['knowledge-graph']);
        assert.ok(body.slots['emotional-register']);
        assert.ok(body.slots['interaction-set']);
        return {
          ok: true,
          status: 200,
          text: async () => '',
          json: async () => ({ fingerprint: 'testfingerprint123456789', dreamball: { name: body.name } })
        };
      }
      if (url.includes('/worldtree/announce')) {
        return { ok: true, status: 200, text: async () => '', json: async () => ({ ok: true }) };
      }
      if (url.includes('/dreamballs/') && url.includes('/slots')) {
        return {
          ok: true,
          status: 200,
          text: async () => '',
          json: async () => ({ memory: { nodes: [] }, 'knowledge-graph': [] })
        };
      }
      if (url.includes('/dreamballs/') && url.includes('/verify')) {
        return { ok: true, status: 200, text: async () => '', json: async () => ({ ok: true }) };
      }
      return { ok: false, status: 404, text: async () => 'not found', json: async () => ({}) };
    };
  });

  after(() => {
    global.fetch = originalFetch;
  });

  test('seals the POEM corpus into an agent DreamBall', async () => {
    const { app, DATA_DIR } = await makeApp();
    try {
      jellyCalls = [];
      const res = await fetchLocal(app, 'POST', '/api/poem/seal', {});
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.success);
      assert.strictEqual(res.body.fingerprint, 'testfingerprint123456789');
      assert.ok(res.body.nodes > 0);
      assert.ok(res.body.links >= 0);

      // worldtree announce should have been called
      const announce = jellyCalls.find((c) => c.url.includes('/worldtree/announce'));
      assert.ok(announce, 'worldtree announce was called');
      const announceBody = JSON.parse(announce.init.body);
      assert.strictEqual(announceBody.kind, 'room');
      assert.ok(announceBody.tags.includes('poem'));

      // index should record the agent
      const idx = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'poem-dreamballs.json'), 'utf8'));
      assert.strictEqual(idx.agents[0].fingerprint, 'testfingerprint123456789');

      // tree-trunk should have a poem-sealed leaf
      const leaves = fs.readFileSync(path.join(DATA_DIR, 'tree-leaves.jsonl'), 'utf8').split('\n').filter(Boolean);
      const last = JSON.parse(leaves[leaves.length - 1]);
      assert.strictEqual(last.what.kind, 'poem-sealed');
      assert.strictEqual(last.what.ref, 'testfingerprint123456789');
    } finally {
      cleanup(DATA_DIR);
    }
  });

  test('rehydrates a poem DreamBall', async () => {
    const { app, DATA_DIR } = await makeApp();
    try {
      const res = await fetchLocal(app, 'GET', '/api/poem/dreamball/testfingerprint123456789');
      assert.strictEqual(res.status, 200);
      assert.ok(res.body.success);
      assert.ok(res.body.slots);
    } finally {
      cleanup(DATA_DIR);
    }
  });

  test('lists sealed poem agents', async () => {
    const { app, DATA_DIR } = await makeApp();
    try {
      await fetchLocal(app, 'POST', '/api/poem/seal', {});
      const res = await fetchLocal(app, 'GET', '/api/poem/dreamballs');
      assert.strictEqual(res.status, 200);
      assert.strictEqual(res.body.count, 1);
      assert.strictEqual(res.body.agents[0].fingerprint, 'testfingerprint123456789');
    } finally {
      cleanup(DATA_DIR);
    }
  });
});
