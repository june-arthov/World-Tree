// V01 (public/dreamfield1/) has two gates that were only ever run by hand: the shared-dependency drift
// check and the Codex index freshness check. Both were proven to fail correctly when built, and both were
// therefore useless — a gate nobody runs is a decoration. bd dashboard_v3-l2th. This puts them in
// `node --test test/`, which the pre-commit hook runs for every agent and the auto-committer.
//
// THE SPLIT, and why it is not "fail on everything":
//
//   CODEX STALENESS → HARD FAIL. codex.json is a COMMITTED ARTEFACT generated from rnd/dreamfield1/**.
//   If a doc changed and the index did not, the repo contains two versions of the same truth. That is a
//   lockfile-style inconsistency, it is nobody's judgement call, and the fix is one command.
//
//   SHARED-DEP DRIFT → REPORT, DO NOT FAIL. V01 loads 30 modules from /farmforge/lib/ that other lines
//   own. Drift means somebody made a legitimate change to shared code. Blocking every commit in the repo
//   until V01 "accepts" it would be hostile to the other lines and would train people to --no-verify,
//   which is exactly how the mayhem started. It prints, loudly, and lets the commit through.
//
//   A REFERENCED FILE THAT NO LONGER EXISTS → HARD FAIL. That is not drift, that is V01 404ing.
//
// Neither test needs a server or a browser: both are filesystem + git only, so they cost the commit
// almost nothing.
const { test } = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const V01 = path.join(ROOT, 'public', 'dreamfield1');
const MANIFEST = path.join(ROOT, 'rnd', 'dreamfield1', 'shared-deps.manifest');

function haveGit() {
  const r = spawnSync('git', ['--version'], { cwd: ROOT, encoding: 'utf8' });
  return r.status === 0;
}

test('V01 Codex index is in step with rnd/dreamfield1 (bd l2th)', () => {
  if (!fs.existsSync(V01)) return;                       // line not present in this checkout — nothing to check
  const r = spawnSync('node', ['tools/build-codex-index.mjs', '--check'],
    { cwd: ROOT, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  assert.ok(!/CODEX-STALE/.test(out) && r.status === 0,
    'codex.json no longer matches rnd/dreamfield1/ — a doc changed and the committed index did not.\n'
    + 'Fix, one command:  node tools/build-codex-index.mjs\n\n' + out.trim());
});

test('V01 references no shared module that has gone missing (bd l2th)', () => {
  if (!fs.existsSync(V01) || !fs.existsSync(MANIFEST) || !haveGit()) return;
  const r = spawnSync('node', ['tools/check-dreamfield1-deps.mjs'], { cwd: ROOT, encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');

  // GONE is a real breakage: V01 asks for a file the server cannot serve.
  assert.ok(!/── GONE/.test(out),
    'V01 references a /farmforge/lib/ module that no longer exists — the page would 404.\n' + out.trim());

  // DRIFT is somebody else's legitimate change. Report it; do not block their commit.
  if (/DEPS-DRIFTED/.test(out)) {
    const drifted = out.split('\n').filter((l) => l.trim().startsWith('⚠')).join('\n');
    console.log('\n  ⚠ V01 shared-dep drift (not a failure — a decision for whoever owns dreamfield1):\n'
      + drifted + '\n    adopt:  node tools/check-dreamfield1-deps.mjs --accept'
      + '\n    or pin: copy the old blob into public/dreamfield1/pinned/ and repoint that <script src>\n');
  }
});

test('every V01 module with a self-test still passes it', () => {
  if (!fs.existsSync(V01)) return;
  // The scale work put real astronomy behind self-tests — Meeus-checked lunar theory, the scale ladder's
  // mutually-consistent constants, libration that must actually rock. Those tests only ever ran when
  // somebody typed the filename. Running them here means a change that breaks the maths cannot be
  // committed quietly. Only files that ANNOUNCE a self-test are run, so this cannot pick up a page module
  // and try to execute a renderer.
  const selfTested = fs.readdirSync(V01)
    .filter((f) => f.endsWith('.js'))
    .filter((f) => {
      const src = fs.readFileSync(path.join(V01, f), 'utf8');
      return src.includes('require.main === module') && /Node self-test|node self-test/i.test(src);
    });
  assert.ok(selfTested.length >= 3, 'expected V01 to carry several self-tested modules, found '
    + selfTested.length);

  const failed = [];
  for (const f of selfTested) {
    const r = spawnSync('node', [path.join(V01, f)], { cwd: ROOT, encoding: 'utf8', timeout: 30000 });
    const out = ((r.stdout || '') + (r.stderr || '')).trim();
    if (r.status !== 0 || !/🟢|PASS/.test(out)) failed.push(f + ' → ' + out.split('\n').slice(-3).join(' | '));
  }
  assert.deepStrictEqual(failed, [], 'V01 self-tests failing:\n  ' + failed.join('\n  '));
});
