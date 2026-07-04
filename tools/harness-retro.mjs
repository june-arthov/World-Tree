/**
 * harness-retro.mjs — the HALO concept, sovereign (rnd/HALO-INGEST.md).
 * We ingest OTHERS' code but never learn from our OWN execution. HALO mines an agent's traces for
 * *systemic* failure patterns (not one-off errors). This does the same, on OUR terms: it reads our own
 * local traces (POEM SESSION-LOG + boop-log + git log), tallies recurring failure CLASSES against a
 * taxonomy seeded from CLAUDE.md's PAST INCIDENTS, and writes a retro report. Optionally it asks the
 * sovereign brain (/api/brain, DeepSeek) to name "what keeps breaking · why · the one next fix" — grounded
 * ONLY in the measured tallies, graceful-fallback to the pure report if the brain is unwired (brain.js law).
 *
 * READ-ONLY on the repo: it analyses + writes one report under game-workspace/retro/. Never edits code.
 *   node tools/harness-retro.mjs [--no-brain] [--out FILE] [--wish]   ·   node tools/harness-retro.mjs --selftest
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import { execSync } from 'node:child_process';

// ── the taxonomy (seeded from CLAUDE.md PAST INCIDENTS + this session's real history) ──
// One editable table so the loop LEARNS: add a row when a new incident class appears.
const SIGNATURES = [
  { key: 'gate-hang', label: 'commit-gate hang', why: 'load.test require()s a self-listening daemon (listen/setInterval at top level) → process never exits', re: /gate[- ]?hang|self-listening|never exits?|load\.test.*(hang|exclud)/gi },
  { key: 'crash-loop', label: 'crash-loop / out-of-scope', why: 'a symbol left out of scope in an entrypoint (app/DATA_DIR) → require throws → pm2 restart storm', re: /crash-?loop|out[- ]of[- ]scope|restart storm/gi },
  { key: 'null-guard', label: 'engine-global null-guard', why: 'typeof null !== "undefined" is TRUE → null.traverse() throws; must guard with a truthy check', re: /null-?guard|typeof null|null\.(traverse|add|setfromcamera)|engine global/gi },
  { key: 'ws-field', label: 'WS field-name mismatch', why: 'sender/receiver disagree on a field name → peers cannot see each other (recurring MP bug)', re: /field[- ]?name mismatch|see[- ]each[- ]other|ws field|player-move.*mismatch/gi },
  { key: 'glb-magic', label: 'GLB magic-bytes bug', why: 'validateGLB read magic LE but compared BE → rejected every real GLB', re: /glb magic|validateglb|magic byte|magic bug/gi },
  { key: 'billing-wall', label: 'Anthropic billing wall', why: 'merlin/ask falls back to canned because the Anthropic account credit is 0 (fixed sovereignly by brain.js→DeepSeek)', re: /billing wall|credit balance|anthropic.*(credit|billing)|billing top-?up/gi },
  { key: 'no-verify', label: '--no-verify bypass', why: 'skipping the commit gate is how the mayhem started — never bypass', re: /--no-verify|no-verify bypass/gi },
  { key: 'eyes-owed', label: 'eyes-owed backlog', why: 'visual/live proof deferred (headless chromium flaky) — unverified work piling up', re: /eyes[- ]?owed|\bowed\b|OWED/g },
];

// ── pure, node-testable core ──
// v2: line-based, and each match is classified OPEN vs RESOLVED. The v1 raw-mention count was naive —
// it inflated a class the more we WROTE about fixing it (a resolution line counted as another failure),
// so the retro rewarded discussion, not repair. Now a matched line that also carries a resolution marker
// (fixed/locked/hardened/PASS/shipped/…) counts as RESOLVED; ranking is by OPEN (the honest signal).
const RESOLVED = /\b(fix|fixed|fixes|lock|locked|harden|hardened|resolv|closed?|beaten|address(ed)?|done|shipped|pass|passes|q\.?e\.?d)\b|✅|🟢/i;
export function analyze(texts, signatures) {
  const lines = (Array.isArray(texts) ? texts : [texts]).filter(Boolean).join('\n').split('\n');
  const tallies = signatures.map((s) => ({ key: s.key, label: s.label, why: s.why, open: 0, resolved: 0, count: 0 }));
  const idx = {}; tallies.forEach((t, i) => { idx[t.key] = i; });
  for (const line of lines) {
    const done = RESOLVED.test(line);
    for (const s of signatures) {
      const re = new RegExp(s.re.source, s.re.flags.replace('g', ''));   // per-line test, once (no double-count)
      if (re.test(line)) { const t = tallies[idx[s.key]]; if (done) t.resolved++; else t.open++; }
    }
  }
  tallies.forEach((t) => { t.count = t.open; });   // rank by OPEN
  const ranked = [...tallies].sort((a, b) => b.open - a.open);
  return { tallies, ranked, total: tallies.reduce((n, t) => n + t.open, 0), totalResolved: tallies.reduce((n, t) => n + t.resolved, 0) };
}

// ── selftest ──
if (process.argv.includes('--selftest')) {
  const assert = (await import('node:assert')).default;
  const r = analyze(
    [
      'gate hang: self-listening daemon never exits',   // open (no resolution marker)
      'typeof null null-guard needed',                  // open
      'OWED eyes on real /devterm',                     // open
      'eyes-owed backlog FIXED by hardened eyecheck',   // RESOLVED (fix/hardened present)
      'nothing here',
    ],
    SIGNATURES,
  );
  const t = (k) => r.tallies.find((x) => x.key === k);
  assert.strictEqual(t('gate-hang').open, 1, 'gate-hang open=1');
  assert.strictEqual(t('null-guard').open, 1, 'null-guard open=1');
  assert.strictEqual(t('eyes-owed').open, 1, 'eyes-owed open=1 (one raising line)');
  assert.strictEqual(t('eyes-owed').resolved, 1, 'eyes-owed resolved=1 (the FIXED line)');
  assert.strictEqual(t('glb-magic').open, 0, 'absent class stays 0');
  assert.ok(r.ranked[0].open >= r.ranked[r.ranked.length - 1].open, 'ranked by open desc');
  console.log('harness-retro self-test: 6/6 OK');
  process.exit(0);
}

// ── CLI ──
const argv = process.argv.slice(2);
const noBrain = argv.includes('--no-brain');
const doWish = argv.includes('--wish');
let out = null;
for (let i = 0; i < argv.length; i++) { if (argv[i] === '--out') out = argv[++i]; }

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
function readSafe(p) { try { return fs.readFileSync(p, 'utf8'); } catch (e) { return ''; } }

const sources = {
  'SESSION-LOG': readSafe(path.join(MEM, 'SESSION-LOG.md')),
  'boop-log': readSafe(path.join(ROOT, 'game-workspace/boop/boop-log.md')),
  'git-log': (() => { try { return execSync('git log --oneline -n 120', { cwd: ROOT, encoding: 'utf8' }); } catch (e) { return ''; } })(),
};
const present = Object.entries(sources).filter(([, v]) => v).map(([k]) => k);
const result = analyze(Object.values(sources), SIGNATURES);
const recurring = result.ranked.filter((t) => t.count > 0);

function callBrain(text) {
  return new Promise((resolve) => {
    const payload = JSON.stringify({ text, persona: 'xibu', temperature: 0.4, maxTokens: 400 });
    const req = http.request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 45000 }, (r) => {
      let b = ''; r.on('data', (c) => (b += c)); r.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); });
    req.write(payload); req.end();
  });
}

const table = recurring.length
  ? recurring.map((t) => `| ${t.open} | ${t.resolved} | **${t.label}** | ${t.why} |`).join('\n')
  : '| 0 | 0 | _(no OPEN failure classes in the traces)_ | — |';
const promptForBrain = `You are reviewing the World-Tree OS dev harness. These are MEASURED OPEN failure-class counts (lines that raise a class WITHOUT a resolution marker) from our own traces (SESSION-LOG + boop-log + git log). Do NOT invent classes beyond these. In 4-6 terse lines: name what keeps breaking, why, and the SINGLE highest-value next fix.\n\n${recurring.map((t) => `- ${t.label}: ${t.open} open / ${t.resolved} resolved (${t.why})`).join('\n') || '- (none found)'}`;

let brainNarrative = '';
let brainMode = 'skipped';
if (!noBrain && recurring.length) {
  const j = await callBrain(promptForBrain);
  if (j && j.text) { brainNarrative = j.text; brainMode = j.brain === 'llm' ? `brain (${j.model})` : 'fallback'; }
}

const now = new Date().toISOString();
const report = `# 🔁 Harness Retro — ${now}

*The HALO concept, sovereign: learn from our OWN traces. Sources analysed: ${present.join(', ') || 'none'}.*
*OPEN failure-signals: ${result.total} · resolved mentions: ${result.totalResolved} · open classes: ${recurring.length}.*
*(OPEN = a line raising a class with no resolution marker; RESOLVED = a line that also says fixed/locked/hardened/PASS/… — so writing about a repair no longer inflates the failure count.)*

## Recurring failure classes (ranked by OPEN, most-open first)
| open | resolved | class | why it happens |
|---:|---:|---|---|
${table}

## The brain's read (${brainMode})
${brainNarrative || '_(brain enrichment skipped or no recurring classes — the table above is the whole story.)_'}

---
*Descriptive, not executed. Humans / the next session act on the top row. Regenerate: \`npm run retro\`.*
`;

const outPath = out || path.join(ROOT, 'game-workspace/retro/harness-retro.md');
try { fs.mkdirSync(path.dirname(outPath), { recursive: true }); fs.writeFileSync(outPath, report); } catch (e) {}

console.log(`harness-retro: ${result.total} OPEN signals (${result.totalResolved} resolved) across ${present.length} sources → ${recurring.length} open classes`);
console.log('top 3 open:', recurring.slice(0, 3).map((t) => `${t.label}(${t.open} open/${t.resolved} resolved)`).join(' · ') || '(none)');
console.log('report →', outPath, brainMode === 'skipped' ? '' : `· ${brainMode}`);

if (doWish && recurring.length) {
  const top = recurring[0];
  const payload = JSON.stringify({ text: `harness-retro: reduce OPEN "${top.label}" (${top.open} open) — ${top.why}`, agent: 'harness-retro', source: 'retro' });
  const req = http.request({ host: '127.0.0.1', port: 3000, path: '/api/wishlist', method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 4000 }, () => {});
  req.on('error', () => {}); req.on('timeout', () => req.destroy()); req.write(payload); req.end();
  console.log('--wish: dropped top finding into the wishing tree');
}
