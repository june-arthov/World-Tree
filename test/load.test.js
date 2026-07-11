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
// These use setInterval/fs.watch at top level (no port to auto-detect) so they stay listed by hand.
const ENTRYPOINTS = new Set([
  'server/index.js', 'server.js',
  'server/services/scene-watcher.js', 'server/services/percy-bridge.js', 'server/services/ambient-agent.js',
  'server/services/thumbnail-gen.js',
  'server/services/harvest-close-loop.js',   // standalone daemon: top-level fs.watch(/var/www/scenes) keeps the loop alive
]);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : p.endsWith('.js') ? [p] : [];
  });
}

// AUTO-DETECT standalone daemons so a newly-added one can't silently hang this suite (and thus the
// whole commit gate) again — the recurring webrtc-signaling / consistency-monitor class. A mount
// module receives `app`/`wss` and NEVER calls .listen() itself; only a `node <file>` daemon binds a
// port at TOP LEVEL (≤3-space indent). Requiring such a file keeps the event loop alive forever.
function bindsPortAtTopLevel(rel) {
  try { return /^\s{0,3}[\w.$]*\.listen\s*\(/m.test(fs.readFileSync(path.join(ROOT, rel), 'utf8')); }
  catch (e) { return false; }
}

const modules = walk(path.join(ROOT, 'server'))
  .map((p) => path.relative(ROOT, p))
  .filter((rel) => !ENTRYPOINTS.has(rel) && !bindsPortAtTopLevel(rel));

for (const rel of modules) {
  test(`loads ${rel}`, () => {
    assert.doesNotThrow(() => require(path.join(ROOT, rel)), `require failed: ${rel}`);
  });
}

test('found a meaningful number of server modules', () => {
  assert.ok(modules.length >= 15, `only found ${modules.length} modules`);
});
