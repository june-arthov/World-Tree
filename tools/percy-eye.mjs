#!/usr/bin/env node
/* tools/percy-eye.mjs — Percy's perception→wish loop for R&D (phase P1).
 *
 * Percy is the World-Tree perception bot: she TASTES a surface and names what is warm,
 * cold, or off. This gives her an EYE. For each scape she:
 *   1. screenshots it headless (Chrome-for-Testing via browser.mjs, eyecheck boot pattern),
 *   2. sends the frame to the vision lane (POST /api/kimi/ask, model:kimi-k3 — the server
 *      holds KIMI_API_KEY, so no key is needed here),
 *   3. parses her `WISH:` lines and files each as a context-stamped wish (POST /api/wishlist),
 * so every round of R&D starts from a fresh, self-generated, screenshot-grounded backlog.
 *
 * This does NOT invent new surfaces — it composes the three that already exist. It mirrors
 * server/services/percy-wake.js (perceive → percy → parse WISH: → /api/wishlist) but swaps
 * TEXT perception for a real screenshot + vision. Bounded: one vision call per scape, --max
 * wishes each, dedup handled server-side (wishlist bumps votes on repeat text).
 *
 * Usage:
 *   node tools/percy-eye.mjs [scape...]           # dry-run: screenshot + analyse, PRINT wishes
 *   node tools/percy-eye.mjs forge loom --wish     # actually file the wishes
 *   node tools/percy-eye.mjs forge --wish --max 2  # cap wishes per scape (default 3)
 *   node tools/percy-eye.mjs forge loom --round r7 --wish   # tag the sweep as build round "r7"
 *   node tools/percy-eye.mjs --shot                # also archive the frame to the percy-shots gallery
 *   BASE=http://127.0.0.1:3000 node tools/percy-eye.mjs   # override target origin
 *
 * VISION PROVIDER: by default vision runs server-side via /api/forge/ai (Anthropic). To run it
 * SOVEREIGN (freed from the Anthropic account, e.g. when its credits are out), set a funded
 * OpenAI-compatible vision model:
 *   LLM_VISION_KEY=sk-...  LLM_VISION_MODEL=google/gemini-2.0-flash-001  \
 *   [LLM_VISION_BASE_URL=https://openrouter.ai/api/v1]  node tools/percy-eye.mjs forge --wish
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const argv = process.argv.slice(2);
const FILE = argv.includes('--wish');            // default = dry-run
const SHOT = argv.includes('--shot');            // also archive the frame
const maxI = argv.indexOf('--max');
const MAX = maxI >= 0 ? Math.max(1, parseInt(argv[maxI + 1], 10) || 3) : 3;
const roundI = argv.indexOf('--round');          // P2: tag this sweep so wishes group into a build round
const ROUND = roundI >= 0 ? String(argv[roundI + 1] || '').slice(0, 40) : new Date().toISOString().slice(0, 10);
const valArg = i => (maxI >= 0 && i === maxI + 1) || (roundI >= 0 && i === roundI + 1);
const scapes = argv.filter((a, i) => !a.startsWith('--') && !valArg(i));
if (!scapes.length) scapes.push('forge');        // a rich public scape by default

// VISION PROVIDER (P-sovereign): prefer any funded OpenAI-compatible vision model if LLM_VISION_KEY is
// set — this frees Percy's eye from the (currently credit-exhausted) Anthropic account. Point it at
// OpenRouter, OpenAI, a local vLLM, anything that speaks /chat/completions with image_url content:
//   LLM_VISION_KEY=...  LLM_VISION_MODEL=google/gemini-2.0-flash-001  [LLM_VISION_BASE_URL=https://openrouter.ai/api/v1]
// With no vision key set, it falls back to the server's Anthropic lane via /api/forge/ai (unchanged).
const VKEY = process.env.LLM_VISION_KEY || '';
const VBASE = (process.env.LLM_VISION_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/$/, '');
const VMODEL = process.env.LLM_VISION_MODEL || 'google/gemini-2.0-flash-001';

function auditPrompt(scape) {
  return `This is a screenshot of the "${scape}" surface. As Percy the perception bee, TASTE it`
    + ` as a designer: what is warm, what is cold, what is OFF? Find real, actionable UX / visual`
    + ` / rendering / layout issues — overlap, clutter, low contrast, dead space, missing or broken`
    + ` affordances, panels fighting for the same corner, jank, anything unpolished — and propose`
    + ` concrete upgrades for the NEXT build round. Output ONLY up to ${MAX} lines, each starting`
    + ` exactly "WISH: " then ONE concise, specific, buildable improvement (<140 chars, name the`
    + ` component if you can). No preamble, no numbering, no other prose.`;
}

async function shoot(browser, scape) {
  const url = `${BASE}/${scape}/`;
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 1280, height: 800 });
    let navErr = null;
    for (let a = 0; a < 2; a++) {
      try { await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 }); navErr = null; break; }
      catch (e) { navErr = e; }
    }
    if (navErr) throw navErr;
    // boot the scene like eyecheck does: click an enter/start affordance if present
    await page.evaluate(() => {
      const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
        .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
      if (b) b.click();
    });
    await new Promise(r => setTimeout(r, 8000));  // let the loop run (swiftshader is slow)
    // JPEG keeps us well under the /api/forge/ai 3MB vision cap; in-memory (no temp file)
    const buf = await page.screenshot({ type: 'jpeg', quality: 70 });
    return Buffer.from(buf).toString('base64');
  } finally { try { await page.close(); } catch (e) {} }
}

// sovereign vision — any OpenAI-compatible /chat/completions with image_url support
async function visionSovereign(scape, b64) {
  const r = await fetch(`${VBASE}/chat/completions`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${VKEY}` },
    body: JSON.stringify({
      model: VMODEL, max_tokens: 700, temperature: 0.5,
      messages: [
        { role: 'system', content: 'You are Percy, the golden World-Tree perception bee. You TASTE surfaces and name what is warm, cold, or off.' },
        { role: 'user', content: [
          { type: 'text', text: auditPrompt(scape) },
          { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,' + b64 } }
        ] }
      ]
    })
  });
  const j = await r.json().catch(() => ({}));
  return String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || (j.error && j.error.message) || j.error || '');
}

async function vision(scape, b64) {
  if (VKEY) { try { return await visionSovereign(scape, b64); } catch (e) { return 'vision error: ' + e.message; } }
  // LIVE lane: server-side Kimi (kimi-k3 — multimodal, funded) via /api/kimi/ask. The old
  // /api/forge/ai (Anthropic) lane is credit-dead; kimi-k3 powers /api/dreamfield/perceive too.
  const r = await fetch(`${BASE}/api/kimi/ask`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text: auditPrompt(scape).slice(0, 1000), image: b64, imageType: 'jpeg', model: 'kimi-k3', maxTokens: 2000 })
  });
  const j = await r.json().catch(() => ({}));
  return String(j.text || j.error || '');
}

async function fileWish(scape, text) {
  const r = await fetch(`${BASE}/api/wishlist`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      agent: 'percy', text, source: 'percy-eye', priority: 2,
      // tags[] persist (unlike unknown context keys, which the 8-key allow-list drops) — carry the round
      // so a build round can pull `round:<r>` wishes; boop's curator then classifies them onto the quest-board.
      tags: ['percy-eye', 'round:' + ROUND, 'scape:' + scape],
      context: { origin: 'percy-eye', scape, by: 'percy', why: 'visual audit round ' + ROUND, where: `${BASE}/${scape}/`, route: 'council' }
    })
  });
  return r.ok;
}

async function archive(scape, b64) {
  try {
    const r = await fetch(`${BASE}/api/forge/percy-shot`, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dataUrl: 'data:image/jpeg;base64,' + b64, note: 'percy-eye ' + scape })
    });
    const j = await r.json().catch(() => ({}));
    return j.url || null;
  } catch (e) { return null; }
}

(async () => {
  console.log(`🐝 percy-eye → ${BASE}  scapes=[${scapes.join(', ')}]  round=${ROUND}  vision=${VKEY ? VMODEL + ' (sovereign)' : 'server/Kimi (kimi-k3)'}  ${FILE ? 'FILING wishes' : 'dry-run'} (max ${MAX}/scape)`);
  const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
  let filed = 0, seen = 0;
  try {
    for (const scape of scapes) {
      let b64;
      try { b64 = await shoot(browser, scape); }
      catch (e) { console.log(`  ✗ ${scape}: screenshot failed — ${e.message.split('\n')[0]}`); continue; }
      const shotUrl = SHOT ? await archive(scape, b64) : null;
      const reply = await vision(scape, b64);
      if (/offline|no LLM|rate limit|hit an error|credit balance|invalid_request|unauthor/i.test(reply)) {
        console.log(`  ⚠ ${scape}: vision unavailable — ${reply.slice(0, 120)}`);
        console.log(`     (Percy's eye is wired; the Anthropic vision lane needs credits/key. Loop resumes when it's back.)`);
        continue;
      }
      const wishes = reply.split('\n').map(l => l.trim())
        .filter(l => /^WISH:/i.test(l)).map(l => l.replace(/^WISH:\s*/i, '').slice(0, 140)).filter(Boolean).slice(0, MAX);
      console.log(`\n  👁  ${scape}${shotUrl ? '  [shot ' + shotUrl + ']' : ''} — ${wishes.length} wish(es):`);
      if (!wishes.length) { console.log(`     (Percy saw nothing to wish for; raw reply: ${reply.slice(0, 120)})`); continue; }
      for (const w of wishes) {
        seen++;
        if (FILE) { const ok = await fileWish(scape, w); if (ok) filed++; console.log(`     ${ok ? '✦ filed' : '✗ failed'}: ${w}`); }
        else console.log(`     ✦ ${w}`);
      }
    }
  } finally { await browser.close(); }
  console.log(`\n🐝 done — ${seen} wish(es) ${FILE ? `, ${filed} filed to /api/wishlist` : '(dry-run; add --wish to file)'}.`);
})();
