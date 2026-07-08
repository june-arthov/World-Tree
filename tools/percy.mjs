/**
 * percy.mjs — the AI perception layer (state-of-the-system #2: "let the AI perceive like Percy").
 * Percy's organs already exist — this wires them into one glance: render-health (eyecheck results),
 * world-state (foldergraph by lifecycle), live health (/api/health) → then asks the sovereign brain
 * (/api/brain, persona xibu) "what does the tree need next?" grounded ONLY in these measured facts.
 * Read-only. `node tools/percy.mjs [--no-brain] [--out FILE]`. Pure tally()/eyeSummary() are node-testable.
 */
import fs from 'node:fs';
import path from 'node:path';
import http from 'node:http';

// ── pure cores (node-testable) ──
export function tally(nodes) {
  const c = { wish: 0, folder: 0, built: 0, learned: 0, other: 0 };
  (nodes || []).forEach((n) => { const s = n && n.state; if (c[s] != null) c[s]++; else c.other++; });
  return c;
}
export function eyeSummary(results) {
  const s = { pass: 0, warn: 0, gated: 0, fail: 0, total: 0, fails: [] };
  (results || []).forEach((r) => { s.total++; const v = (r.verdict || '').toLowerCase();
    if (v === 'pass') s.pass++; else if (v === 'warn') s.warn++; else if (v === 'gated') s.gated++;
    else { s.fail++; s.fails.push(r.scape + (r.note ? ' (' + r.note + ')' : '')); } });
  return s;
}

// ── selftest ──
if (process.argv.includes('--selftest')) {
  const a = (await import('node:assert')).default;
  const t = tally([{ state: 'wish' }, { state: 'wish' }, { state: 'built' }, { state: 'realmy' }, {}]);
  a.strictEqual(t.wish, 2); a.strictEqual(t.built, 1); a.strictEqual(t.other, 2);
  const e = eyeSummary([{ verdict: 'PASS' }, { verdict: 'FAIL', scape: 'worlds', note: 'blank' }, { verdict: 'WARN' }]);
  a.strictEqual(e.pass, 1); a.strictEqual(e.fail, 1); a.strictEqual(e.warn, 1); a.deepStrictEqual(e.fails, ['worlds (blank)']);
  console.log('percy self-test: OK');
  process.exit(0);
}

// ── CLI ──
const argv = process.argv.slice(2);
const noBrain = argv.includes('--no-brain');
let out = null; for (let i = 0; i < argv.length; i++) if (argv[i] === '--out') out = argv[++i];
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');

function jget(p) { return new Promise((res) => { const r = http.request({ host: '127.0.0.1', port: 3000, path: p, timeout: 5000 }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }); r.on('error', () => res(null)); r.on('timeout', () => { r.destroy(); res(null); }); r.end(); }); }
function readJSON(p, d) { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return d; } }
function callBrain(text) { return new Promise((res) => { const payload = JSON.stringify({ text, persona: 'percy', temperature: 0.5, maxTokens: 350 }); const r = http.request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 45000 }, (x) => { let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { try { res(JSON.parse(b)); } catch (e) { res(null); } }); }); r.on('error', () => res(null)); r.on('timeout', () => { r.destroy(); res(null); }); r.write(payload); r.end(); }); }

const health = await jget('/api/health');
const fg = await jget('/api/foldergraph');
const t = tally(fg && fg.nodes);
const eyeFile = readJSON(path.join(ROOT, '.eyecheck-shots', 'results.json'), null);
const eye = eyeSummary(eyeFile && eyeFile.results);
const eyeAge = eyeFile ? eyeFile.at : 'never run';

const facts =
  `Live system perception (measured):\n` +
  `- core: ${health ? (health.status + ', up ' + Math.round((health.uptimeSec || 0) / 60) + 'm, ' + health.wsClients + ' ws clients, ' + health.roomCount + ' rooms') : 'UNREACHABLE'}\n` +
  `- world (foldergraph): ${t.wish} wishes · ${t.folder} folders · ${t.built} built · ${t.learned} learned\n` +
  `- render-health (eyecheck ${eyeAge}): ${eye.pass} pass · ${eye.warn} warn · ${eye.gated} gated · ${eye.fail} FAIL` +
  (eye.fails.length ? ` — failing: ${eye.fails.join(', ')}` : '');

let counsel = '', mode = 'skipped';
if (!noBrain) { const j = await callBrain('You are Percy, the perception layer of World-Tree OS. Given ONLY these measured facts, in 3-5 terse lines: what is the tree\'s state, and the SINGLE most valuable next action? Do not invent facts.\n\n' + facts);
  if (j && j.text) { counsel = j.text; mode = j.brain === 'llm' ? ('brain ' + j.model) : 'fallback'; } }

const now = new Date().toISOString();
const report = `# 👁 Percy — system perception — ${now}\n\n${facts}\n\n## Percy's read (${mode})\n${counsel || '_(brain skipped — the facts above are the perception)_'}\n\n---\n*Read-only. Regenerate: \`npm run percy\` (run \`npm run eyecheck\` first for fresh render-health).*\n`;
const outPath = out || path.join(ROOT, 'game-workspace', 'retro', 'percy.md');
try { fs.mkdirSync(path.dirname(outPath), { recursive: true }); fs.writeFileSync(outPath, report); } catch (e) {}

console.log('👁 percy:', health ? health.status : 'core DOWN', '·', `${t.wish}w/${t.folder}f/${t.built}b`, '·', `render ${eye.pass}✓/${eye.fail}✗`);
if (eye.fails.length) console.log('   failing scapes:', eye.fails.join(', '));
console.log('   report →', outPath, mode === 'skipped' ? '' : '· ' + mode);

// ── Percy raises his own wish when he perceives a gap (plan 46 P2) — a proposal, never auto-built ──
if (argv.includes('--wish')) {
  let gap = null;
  if (!health) gap = { text: 'Percy perceives: core is UNREACHABLE — restore the server', why: 'health check failed' };
  else if (eye.fail > 0) gap = { text: 'Percy perceives: render FAIL in ' + eye.fails.join(', ') + ' — heal the scape', why: 'eyecheck FAIL' };
  else if (t.wish > 0 && t.built === 0) gap = { text: 'Percy perceives: ' + t.wish + ' wishes, 0 built — drive a wish to fruition', why: 'no built output yet' };
  if (gap) {
    const payload = JSON.stringify({ text: gap.text, agent: 'percy', source: 'percy', context: { origin: 'percy', by: 'percy', why: gap.why, route: 'council' } });
    const r = http.request({ host: '127.0.0.1', port: 3000, path: '/api/wishlist', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 4000 }, () => {});
    r.on('error', () => {}); r.on('timeout', () => r.destroy()); r.write(payload); r.end();
    console.log('   🌱 Percy raised a wish:', gap.text.slice(0, 60));
  } else console.log('   🌱 --wish: no gap Percy would wish on (the tree is whole here)');
}
