/* Two dreamfield lines now develop in parallel: /dreamfield1/ (V01, this dev line) and /dreamfield/ (the
   live one). They do NOT share module files — each folder owns its own — but /dreamfield1/ loads 28 modules
   from /farmforge/lib/ that BOTH lines share with the rest of the site. So an edit made for the live field
   can change V01 underneath you, silently, without a single file in public/dreamfield1/ being touched.

   This gate does not prevent that. Forking 28 files to prevent it would be worse: it would freeze V01 out of
   every genuine shared improvement and quietly rot. What it does is make the change VISIBLE the moment it
   happens, so the decision is deliberate — adopt it, or pin that one file.

   Run: node tools/check-dreamfield1-deps.mjs
   After deliberately adopting a change: node tools/check-dreamfield1-deps.mjs --accept

   Note what this gate does NOT cover (FOUNDATIONS-BUILD-PHASES P6.1 rule 4): it compares bytes, not
   behaviour. An adopted change with an identical hash-to-manifest update can still break V01 at runtime —
   the page checks (check-dreamfield-live, check-field-buttons) are what catch that. This only answers
   "did the ground move?", never "does it still work?". */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const MANIFEST = 'rnd/dreamfield1/shared-deps.manifest';
// EVERY page under the line, not just the entry point. The Compass sub-app added two shared deps
// (identikey.js, hypersigil.js) that a single-page scan would have missed entirely — the gate would
// have reported DEPS-OK while two files it never looked at drifted underneath.
const PAGE_GLOB = 'public/dreamfield1';
const accept = process.argv.includes('--accept');

const hash = (p) => execFileSync('git', ['hash-object', p], { encoding: 'utf8' }).trim();

// what the pages load TODAY, straight from the pages — not a list typed into this file that could drift
function htmlFilesUnder(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = dir + '/' + e.name;
    if (e.isDirectory()) { if (e.name !== 'text') out.push(...htmlFilesUnder(p)); }
    else if (e.name.endsWith('.html')) out.push(p);
  }
  return out;
}
const pages = htmlFilesUnder(PAGE_GLOB);
const refSet = new Set();
for (const f of pages) {
  const html = readFileSync(f, 'utf8');
  for (const m of html.matchAll(/src="\/(farmforge\/lib\/[^"?]*)/g)) refSet.add(m[1]);
}
const referenced = [...refSet].sort();

const recorded = new Map();
for (const line of readFileSync(MANIFEST, 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [h, p] = line.split(/\s+/);
  recorded.set(p, h);
}

const drifted = [], added = [], dropped = [], missing = [];
for (const p of referenced) {
  let now;
  try { now = hash('public/' + p); } catch { missing.push(p); continue; }
  if (!recorded.has(p)) { added.push(p); continue; }
  if (recorded.get(p) !== now) drifted.push(p);
}
for (const p of recorded.keys()) if (!referenced.includes(p)) dropped.push(p);

console.log(`shared deps referenced by /dreamfield1/: ${referenced.length}` + ` across ${pages.length} page(s)`);
if (missing.length) {
  console.log(`\n── GONE (referenced but no longer on disk — V01 would 404) ── ${missing.length}`);
  missing.forEach((p) => console.log('   ✗ ' + p));
}
if (drifted.length) {
  console.log(`\n── DRIFTED (the other line changed these; V01 is running the new code) ── ${drifted.length}`);
  drifted.forEach((p) => {
    let when = '';
    try {
      when = execFileSync('git', ['log', '-1', '--format=%ad %s', '--date=format:%m-%d %H:%M', '--', 'public/' + p],
        { encoding: 'utf8' }).trim().slice(0, 74);
    } catch { /* untracked or never committed — the hash mismatch is still the finding */ }
    console.log(`   ⚠ ${p}${when ? '\n       last change: ' + when : ''}`);
  });
  console.log('\n   Decide per file, do not blanket-accept:');
  console.log('     · the change is good for V01 too  → --accept (records the new hash)');
  console.log('     · V01 needs the old behaviour     → copy the old blob into public/dreamfield1/pinned/');
  console.log('                                          and repoint that one <script src>, then --accept');
}
if (added.length)   console.log(`\n── NEW references not yet in the manifest ── ${added.length}\n   ` + added.join('\n   '));
if (dropped.length) console.log(`\n── in the manifest but no longer referenced ── ${dropped.length}\n   ` + dropped.join('\n   '));

if (accept) {
  const lines = ['# shared dependency manifest for /dreamfield1/ — accepted ' + new Date().toISOString(),
    '# format: <sha1> <path>    regenerate with: node tools/check-dreamfield1-deps.mjs --accept'];
  for (const p of referenced) {
    try { lines.push(`${hash('public/' + p)} ${p}`); } catch { /* skip the missing; they are reported above */ }
  }
  writeFileSync(MANIFEST, lines.join('\n') + '\n');
  console.log(`\naccepted — manifest rewritten with ${referenced.length - missing.length} entries`);
  console.log(missing.length ? 'STILL BROKEN: ' + missing.length + ' referenced file(s) do not exist' : 'DEPS-ACCEPTED');
} else {
  const bad = drifted.length + missing.length + added.length;
  console.log('\n' + (bad === 0 ? 'DEPS-OK — V01 is running exactly the shared code it was pinned against'
    : `DEPS-DRIFTED — ${bad} item(s) need a decision`));
}
