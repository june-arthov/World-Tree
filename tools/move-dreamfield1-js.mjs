#!/usr/bin/env node
// move-dreamfield1-js.mjs — Phase 5 execution: move the dreamfield1-ONLY /js/ modules into
// dreamfield1/lib/ so the field is self-contained (its UI lives in its own dir, not the shared
// /js/ dump). Updates index.html script tags (preserving ?v=) + the two stale path comments.
// The 5 genuinely-shared /js/ files (ui-kit, identity-resolve, call-pulse, living-poem,
// ambient-sound) STAY in /js/. Idempotent: skips files already moved. Run once; verify with
// golden-thread + smoke + `node tools/gen-dreamfield-manifest.mjs`.
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const JS = path.join(ROOT, 'public', 'js');
const DEST = path.join(ROOT, 'public', 'dreamfield1', 'lib');
const HTML = path.join(ROOT, 'public', 'dreamfield1', 'index.html');
const MANIFEST = path.join(ROOT, 'public', 'dreamfield1', 'modules.json');

const SHARED = new Set(['ui-kit.js', 'identity-resolve.js', 'call-pulse.js', 'living-poem.js', 'ambient-sound.js']);

function main() {
  const m = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  const files = m.order.filter((o) => /\/js\//.test(o.src)).map((o) => o.src.split('/').pop()).filter((f) => !SHARED.has(f));

  fs.mkdirSync(DEST, { recursive: true });
  let moved = 0;
  const edits = [];
  for (const f of files) {
    const from = path.join(JS, f);
    if (!fs.existsSync(from)) { console.log('SKIP (already moved / missing): ' + f); continue; }
    fs.renameSync(from, path.join(DEST, f));
    edits.push([`src="/js/${f}`, `src="/dreamfield1/lib/${f}`]);
    moved++;
  }

  // update index.html script tags (preserve the ?v= cache-buster)
  let html = fs.readFileSync(HTML, 'utf8');
  for (const [a, b] of edits) html = html.split(a).join(b);
  fs.writeFileSync(HTML, html);

  // refresh the two stale path comments (no runtime effect, just keeps the docs honest)
  const tc = path.join(DEST, 'three-cameras.js');
  if (fs.existsSync(tc)) {
    let s = fs.readFileSync(tc, 'utf8');
    s = s.replace(/public\/js\/sovereign-core\.js/g, 'dreamfield1/lib/sovereign-core.js');
    fs.writeFileSync(tc, s);
  }
  const fd = path.join(ROOT, 'public', 'dreamfield1', 'field-dreams.js');
  if (fs.existsSync(fd)) {
    let s = fs.readFileSync(fd, 'utf8');
    s = s.replace(/public\/js\/earth-layers\.js/g, 'dreamfield1/lib/earth-layers.js');
    fs.writeFileSync(fd, s);
  }

  console.log('🟢 move-dreamfield1-js PASS — moved ' + moved + ' files → dreamfield1/lib/, ' + edits.length + ' tag updates, 2 stale comments refreshed');
  console.log('  next: node tools/gen-dreamfield-manifest.mjs && npm run golden-thread && npm run smoke');
}

main();
