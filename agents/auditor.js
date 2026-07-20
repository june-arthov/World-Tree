#!/usr/bin/env node
'use strict';
// 🔬 auditor.js — the tribe's quality conscience (companion to sentinel.js).
//
// Sentinel asks "is the world UP?"  The Auditor asks "is the world GOOD?" — the ruflo "background
// auditor" idea, built sovereign. Each run it grades readiness across four lenses, then REMEMBERS its
// verdict into agent-memory (who='auditor') so the whole tribe can recall "when did quality last slip,
// and why?" It never edits code and never sends anything off-box.
//
//   1. compile   — node --check every server/agent .js (syntax health)
//   2. tests     — node --test test/  (unit-test pass ratio)
//   3. secrets   — git-grep tracked files for key-shaped strings + assert .secrets/ is untracked
//   4. hygiene   — uncommitted-file pressure
//
// Run: node agents/auditor.js [--report]   ·   Cron it (e.g. 0 * * * *) as a gentle hourly heartbeat.

const { execSync } = require('child_process');
const http = require('http');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MEM = 'http://localhost:3000/api/memory/remember';

function sh(cmd, timeout = 120000) {
  try { return { ok: true, out: execSync(cmd, { cwd: ROOT, timeout, stdio: ['ignore', 'pipe', 'pipe'] }).toString() }; }
  catch (e) { return { ok: false, out: ((e.stdout || '') + '\n' + (e.stderr || '')).toString(), code: e.status }; }
}

function remember(text, tags) {
  return new Promise((res) => {
    const b = JSON.stringify({ who: 'auditor', text, tags, ref: '/audit' });
    const r = http.request(MEM, { method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) }, timeout: 8000 },
      (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); });
    r.on('error', () => res('')); r.on('timeout', () => { r.destroy(); res(''); });
    r.write(b); r.end();
  });
}

// ---- 1. COMPILE -------------------------------------------------------------
function auditCompile() {
  const list = sh(`git ls-files 'server/*.js' 'server/**/*.js' 'agents/*.js'`).out.trim().split('\n').filter(Boolean);
  const fails = [];
  for (const f of list) { const r = sh(`node --check "${f}"`, 15000); if (!r.ok) fails.push(f); }
  return { total: list.length, fails, pts: list.length ? Math.round(40 * (list.length - fails.length) / list.length) : 40 };
}

// ---- 2. TESTS ---------------------------------------------------------------
function auditTests() {
  const r = sh(`node --test test/ 2>&1`, 180000);
  const pass = +(r.out.match(/#\s*pass\s+(\d+)/) || [])[1] || 0;
  const fail = +(r.out.match(/#\s*fail\s+(\d+)/) || [])[1] || 0;
  const tot = pass + fail;
  return { pass, fail, ran: tot > 0, pts: tot ? Math.round(40 * pass / tot) : (r.ok ? 40 : 0) };
}

// ---- 3. SECRETS -------------------------------------------------------------
function auditSecrets() {
  // git-grep only searches TRACKED files, so gitignored .secrets/ is naturally excluded.
  // Dedicated cert files (.key/.pem/.crt/…) are excluded here — a private key IS a .key file;
  // those are surfaced separately as a dev-cert advisory, not a code-credential leak.
  const pats = ['sk-[A-Za-z0-9_-]{16,}', 'AKIA[0-9A-Z]{12,}', 'BEGIN [A-Z ]*PRIVATE KEY'];
  const CERT_EXCLUDE = [':!*.md', ':!test/*', ':!*.key', ':!*.pem', ':!*.crt', ':!*.p12', ':!*.pfx'].map(x => `'${x}'`).join(' ');
  let hits = [];
  for (const p of pats) {
    const r = sh(`git grep -nIE '${p}' -- . ${CERT_EXCLUDE} || true`, 20000);
    if (r.out.trim()) hits.push(...r.out.trim().split('\n'));
  }
  // honor the repo's own whitelist convention + AWS's documented example placeholder
  hits = hits.filter(l => !/secretscan:allow/.test(l) && !/AKIAIOSFODNN7EXAMPLE/.test(l));
  const trackedSecrets = sh(`git ls-files .secrets/`).out.trim();          // this project's key store MUST stay untracked
  const certs = sh(`git ls-files '*.key' '*.pem' '*.p12' '*.pfx'`).out.trim().split('\n').filter(Boolean);
  const leaked = hits.length > 0 || trackedSecrets.length > 0;
  return { hits: hits.slice(0, 5), trackedSecrets, certs, leaked, pts: leaked ? 0 : 20 };
}

// ---- 4. HYGIENE -------------------------------------------------------------
function auditHygiene() {
  const dirty = sh(`git status --porcelain | wc -l`).out.trim();
  const n = +dirty || 0;
  // pressure, not a failure — many uncommitted files means work isn't captured in history
  return { uncommitted: n, note: n > 250 ? 'high uncommitted pressure' : 'ok' };
}

function letter(score) { return score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F'; }

(async () => {
  const report = process.argv.includes('--report');
  const c = auditCompile(), t = auditTests(), s = auditSecrets(), h = auditHygiene();
  let score = c.pts + t.pts + s.pts;
  if (s.leaked) score = Math.min(score, 40);           // a secret leak caps the grade hard
  const grade = letter(score);

  const lines = [
    `AUDIT ${grade} (${score}/100)`,
    `compile ${c.total - c.fails.length}/${c.total} ok${c.fails.length ? ' — FAIL: ' + c.fails.join(', ') : ''}`,
    `tests ${t.ran ? t.pass + '/' + (t.pass + t.fail) + ' pass' : 'did not run'}`,
    s.leaked ? `⚠ SECRET LEAK: ${s.trackedSecrets ? '.secrets/ tracked! ' : ''}${s.hits.join(' | ')}` : 'secrets clean',
    s.certs.length ? `certs ${s.certs.length} tracked (dev — review: ${s.certs.slice(0, 3).join(', ')})` : 'no tracked certs',
    `hygiene ${h.uncommitted} uncommitted (${h.note})`,
  ];
  const summary = lines.join(' · ');

  const saved = await remember(summary, ['audit', 'grade-' + grade, ...(s.leaked ? ['leak'] : []), ...(c.fails.length ? ['compile-fail'] : [])]);
  if (report || process.stdout.isTTY) {
    console.log('🔬 ' + lines[0]);
    for (const l of lines.slice(1)) console.log('   ' + l);
    console.log('   remembered: ' + (saved && saved.includes('success') ? 'yes (auditor memory)' : 'memory unreachable'));
  }
  process.exit(s.leaked || c.fails.length ? 1 : 0);   // non-zero on real problems, for cron alerting
})();
