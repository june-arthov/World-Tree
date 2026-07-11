// Module-load smoke test. Requires every server module EXCEPT the entrypoints
// (index.js / server.js call server.listen and would bind :3000). Catches the
// crash-loop class of bug: missing requires, out-of-scope vars, syntax/scope
// errors that only surface when the file is evaluated. (See past incident:
// `app`/`DATA_DIR` left out of scope in index.js -> crash-loop -> rooms dead.)
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
// Entrypoints + standalone daemons: these call server.listen()/setInterval() at top level, so
// require()-ing them binds ports / starts timers and keeps the test process alive forever (hang).
// They're run as `node <file>` (pm2), not imported — exclude like the main entrypoints.
const ENTRYPOINTS = new Set([
  'server/index.js', 'server.js',
  'server/services/scene-watcher.js', 'server/services/percy-bridge.js', 'server/services/ambient-agent.js',
  'server/services/thumbnail-gen.js',
  'server/services/webrtc-signaling.js',   // standalone daemon: httpServer.listen(3190) + setInterval at top level
]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

const modules = walk(path.join(ROOT, 'server'))
  .map((p) => path.relative(ROOT, p))
  .filter((rel) => !ENTRYPOINTS.has(rel));

for (const rel of modules) {
  test(`loads ${rel}`, () => {
    assert.doesNotThrow(() => require(path.join(ROOT, rel)), `require failed: ${rel}`);
  });
}

test('found a meaningful number of server modules', () => {
  assert.ok(modules.length >= 15, `only found ${modules.length} modules`);
});
