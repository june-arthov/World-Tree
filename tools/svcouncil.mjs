#!/usr/bin/env node
/* tools/svcouncil.mjs — SV5 (rnd/SUPERVISION-CV-INGEST.md): agent narration → wishes.
 * Closes the supervision loop: the SEEING tools (usagecheck/framecheck/uxcheck — pure
 * geometry+logs, no ML) produce reports; this feeds them to the THINKING layer (the
 * DeepSeek text agents, each on its own key via /api/brain) which narrates the findings
 * and raises `WISH:` lines; each is filed as a context-stamped wish. No vision key needed
 * anywhere — this is Percy's eye for geometry + usage.
 *
 * Usage:
 *   node tools/svcouncil.mjs                 # digest usagecheck (fast) + cached framecheck; percy narrates; dry-run
 *   node tools/svcouncil.mjs --wish          # actually file the wishes
 *   node tools/svcouncil.mjs --council       # percy + drxr + alethia each read the digest
 *   node tools/svcouncil.mjs --persona drxr  # a specific narrator
 *   node tools/svcouncil.mjs --max 3         # wishes per narrator (default 3)
 */
import { execFileSync } from 'child_process';
import { readFileSync, existsSync } from 'fs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const argv = process.argv.slice(2);
const FILE = argv.includes('--wish');
const COUNCIL = argv.includes('--council');
const pIdx = argv.indexOf('--persona');
const mIdx = argv.indexOf('--max');
const MAX = mIdx >= 0 ? Math.max(1, parseInt(argv[mIdx + 1], 10) || 3) : 3;
const NARRATORS = COUNCIL ? ['percy', 'drxr', 'alethia'] : [pIdx >= 0 ? String(argv[pIdx + 1] || 'percy') : 'percy'];
const ROUND = new Date().toISOString().slice(0, 10);

function digest() {
  const parts = [];
  // usagecheck — fast (pure fs), run live
  try {
    const out = execFileSync('node', ['tools/usagecheck.mjs'], { cwd: '/root/dashboard_v3', timeout: 60e3 }).toString();
    parts.push('== REAL USAGE (eventlog analytics) ==\n' + out.trim());
  } catch (e) { parts.push('== REAL USAGE == (usagecheck failed: ' + e.message.split('\n')[0] + ')'); }
  // framecheck — slow (browser); use the cached results if present
  try {
    if (existsSync('/root/dashboard_v3/.framecheck/results.json')) {
      const j = JSON.parse(readFileSync('/root/dashboard_v3/.framecheck/results.json', 'utf8'));
      parts.push('== 4D ANIMATION CHECK (' + j.time + ') ==\n' + j.results.map(r => `${r.scape}: ${r.verdict} — ${r.note}`).join('\n'));
    }
  } catch (e) {}
  return parts.join('\n\n').slice(0, 6000);
}

async function narrate(persona, dig) {
  const prompt = 'Here are the World-Tree\'s live measurement reports (real usage analytics + animation checks). '
    + 'Read them as ' + persona + ' and name the most important, buildable upgrades they imply for the next build round. '
    + 'Output ONLY up to ' + MAX + ' lines, each starting exactly "WISH: " followed by ONE concise, specific, buildable '
    + 'improvement (<140 chars, name the room/surface). Ground every wish in a number from the reports. No other prose.\n\n' + dig;
  const r = await fetch(`${BASE}/api/brain`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ persona, text: prompt }) });
  const j = await r.json().catch(() => ({}));
  return String(j.text || j.reply || j.error || '');
}

async function fileWish(persona, text) {
  const r = await fetch(`${BASE}/api/wishlist`, { method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ agent: persona, text, priority: 2, source: 'sv-council',
      tags: ['sv-council', 'round:' + ROUND, 'by:' + persona],
      context: { origin: 'sv-council', by: persona, why: 'narrated the measurement reports (round ' + ROUND + ')', route: 'council' } }) });
  return r.ok;
}

(async () => {
  console.log(`🧠 sv-council (SV5) → ${BASE}  narrators=[${NARRATORS.join(', ')}]  round=${ROUND}  ${FILE ? 'FILING' : 'dry-run'} (max ${MAX}/narrator)`);
  const dig = digest();
  console.log(`   digest: ${dig.length} chars from the seeing-layer reports`);
  let filed = 0, seen = new Set();
  for (const persona of NARRATORS) {
    const reply = await narrate(persona, dig);
    if (/error|offline|rate limit|unauthor/i.test(reply.slice(0, 60))) { console.log(`  ⚠ ${persona}: ${reply.slice(0, 100)}`); continue; }
    const wishes = reply.split('\n').map(l => l.trim()).filter(l => /^WISH:/i.test(l))
      .map(l => l.replace(/^WISH:\s*/i, '').slice(0, 140)).filter(Boolean).slice(0, MAX);
    console.log(`\n  🗣 ${persona} — ${wishes.length} wish(es):`);
    if (!wishes.length) console.log(`     (no WISH lines; raw: ${reply.slice(0, 110)})`);
    for (const w of wishes) {
      const key = w.toLowerCase().replace(/\W+/g, ' ').trim();
      if (seen.has(key)) { console.log(`     ≡ dup, skipped: ${w}`); continue; }
      seen.add(key);
      if (FILE) { const ok = await fileWish(persona, w); if (ok) filed++; console.log(`     ${ok ? '✦ filed' : '✗'}: ${w}`); }
      else console.log(`     ✦ ${w}`);
    }
  }
  console.log(`\n🧠 done${FILE ? ` — ${filed} wishes filed (round:${ROUND})` : ' (dry-run; --wish to file)'}.`);
})();
