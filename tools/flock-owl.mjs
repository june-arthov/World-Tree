#!/usr/bin/env node
/* flock-owl.mjs — 🦉 OWL v1: the wisdom eye (rnd/UI-MASTER-PLAN.md §4 bird 3)
 *
 * Batch-grades BOTH pages against THE TOKEN SHEET and produces THE MIGRATION PLAN:
 *   per file: token-adoption score (% of law-family hexes that are exact tokens),
 *   hardcoded-hex inventory (the migration debt), the top-5 migration targets.
 * Then files EACH top target as a QUEST on the board (POST /api/quests/add
 * {id:'owl-migrate-…', target:'flock'}) so the cleanup is workable by any agent.
 * Score trends across runs land in .eyecheck-shooks/owl-scores.jsonl (the compounding
 * curve — the owl's whole purpose: every week the number should fall).
 *
 *   node tools/flock-owl.mjs                    # grade the default set
 *   node tools/flock-owl.mjs forge splats       # specific pages
 *   OWL_NO_QUEST=1 ...                          # grade only
 */
import { mkdirSync, writeFileSync, appendFileSync, readFileSync, existsSync } from 'fs';
import http from 'http';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const WISHQ = process.env.DOVE_NO_WISH !== '1'; void WISHQ;
const QUESTS = process.env.OWL_NO_QUEST !== '1';
const PAGES = process.argv.slice(2).length ? process.argv.slice(2) : ['dreamfield1', 'forge', 'aetherscript', 'splats'];
const SCORES = './.eyecheck-shots/owl-scores.jsonl';

try { mkdirSync('./.eyecheck-shots', { recursive: true }); } catch (e) {}

function get(url) { return new Promise((res) => { http.get(url, (r) => { let s = ''; r.on('data', (c) => s += c); r.on('end', () => res({ code: r.statusCode, body: s })); }).on('error', () => res({ code: 0, body: '' })); }); }
function addQuest(q) {
  if (!QUESTS) return Promise.resolve(0);
  const payload = JSON.stringify(q);
  return new Promise((res) => {
    const rq = http.request(BASE + '/api/quests/add', { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) } }, (r) => { res(r.statusCode); r.resume(); });
    rq.on('error', () => res(0)); rq.end(payload);
  });
}

/* the law families (must mirror public/css/ui-tokens.css) */
const LAW = {
  gold: 'e8d44d', cyan: '7fd8ff', red: 'e1483c', amber: 'eb9d3f',
  violet: 'b48cff', green: '3fb950', bg: '0a0b0d', line: '23262c', dim: '8a8f98',
};

const plans = [];
let grandHexes = 0, grandNear = 0;
for (const p of PAGES) {
  const url = `${BASE}/${p.replace(/\/?$/, '/')}/`;
  const { code, body } = await get(url);
  if (code !== 200 || !body) { console.log('❌ ' + p + ' — unreachable'); continue; }
  const hexes = body.match(/#[0-9a-fA-F]{3}\b|#[0-9a-fA-F]{6}\b/g) || [];
  // normalize 3-hex to 6 for scoring
  const n6 = hexes.map(h => h.length === 4 ? '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3] : h.toLowerCase());
  let exact = 0, near = 0;
  const nearList = [];
  for (const h of n6) {
    const l = h.slice(1);
    if (Object.values(LAW).includes(l)) { exact++; continue; }
    let isNear = false;
    for (const [nm, law] of Object.entries(LAW)) {
      const d = hslDist(l, law);
      if (d > 0 && d < 26) { near++; isNear = true; nearList.push([h, nm]); break; }
    }
    void isNear;
  }
  const debt = Math.max(0, hexes.length - exact);
  const score = hexes.length ? +(exact / hexes.length * 100).toFixed(1) : 100;
  plans.push({ page: p, hexCount: hexes.length, exactTokens: exact, nearMisses: near, debt, adoptionScore: score, topTargets: dedupeTop(nearList) });
  grandHexes += hexes.length; grandNear += near;
  console.log(`🦉 ${p}: adoption ${score}% (${exact}/${hexes.length} exact) · debt ${debt} hexes · near-misses ${near}`);
}
function hslDist(a, b) { const p = a.match(/\w\w/g).map(x => parseInt(x, 16)), q = b.match(/\w\w/g).map(x => parseInt(x, 16)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); }
function dedupeTop(nearList) {
  const seen = {}, out = [];
  for (const [h, nm] of nearList) { if (!seen[h]) { seen[h] = 1; out.push([h, nm]); } }
  return out.slice(0, 5);
}

// ── file each page's top migration target as a QUEST (the board distributes the work) ──
let questN = 0;
for (const pl of plans) {
  if (!pl.topTargets.length || pl.debt < 6) continue;
  const [h, nm] = pl.topTargets[0];
  const qid = ('owl-migrate-' + pl.page + '-' + h.slice(1)).replace(/[^\w-]/g, '').slice(0, 60);
  const code = await addQuest({
    id: qid,
    realm: 'foundation',
    title: `OWL: migrate #${h.slice(1)} → --ui-${nm} in /${pl.page}/ (${pl.debt}-hex debt)`,
    where: `/${pl.page}/`,
    do: `Open ${pl.page} source, replace hardcoded hex #${h.slice(1)} with var(--ui-${nm}) where the read is the severity law. Verify: grep count drops; page unaffected. Reward: 🦉 Grammar-Keeper.`,
    reward: '🦉 Grammar-Keeper',
    test: true,
  });
  if (code >= 200 && code < 300) { questN++; console.log('   ↳ quest filed: ' + qid); }
}

// ── the compounding score trail ──
const line = JSON.stringify({ ts: new Date().toISOString(), grandHexes, grandNear, pages: plans.map(x => ({ p: x.page, score: x.adoptionScore, debt: x.debt })) });
try { appendFileSync(SCORES, line + '\n'); } catch (e) {}
let trend = 'first run';
if (existsSync(SCORES)) {
  const hist = readFileSync(SCORES, 'utf8').trim().split('\n');
  if (hist.length >= 2) {
    const prev = JSON.parse(hist[hist.length - 2]), cur = JSON.parse(hist[hist.length - 1]);
    const d = cur.grandNear - prev.grandNear;
    trend = d < 0 ? `near-misses FALLING (${prev.grandNear} → ${cur.grandNear}) — the grammar compounds ✓` : d > 0 ? `near-misses ROSE (${prev.grandNear} → ${cur.grandNear}) — new debt crept in ✗` : 'steady';
  }
}
writeFileSync('./.eyecheck-shots/owl-plan.json', JSON.stringify({ ts: new Date().toISOString(), plans, trend }, null, 1));
console.log(`\n🦉 OWL v1: ${plans.length} pages graded · ${questN} migration quest(s) filed · debt ${grandHexes ? Math.round(grandNear / grandHexes * 100) : 0}% near-miss · trend: ${trend}`);
process.exit(0);