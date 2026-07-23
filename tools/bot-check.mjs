// bot-check.mjs — live-verify the character spawn path in /forge/:
// page A spawns a 🤖 bot (robot.glb via the media route), inspector shows behavior UI,
// wander moves it (forced ticks), undo/redo works. Page B (second client) receives the
// bot over MP with its behavior config intact, and loses it when A deletes. Cleans up.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 300000 });

async function bootPage() {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
  await page.goto(BASE + '/forge/', { waitUntil: 'domcontentloaded', timeout: 30000 });
  await new Promise(r => setTimeout(r, 2500));
  await page.evaluate(() => {
    const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
      .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
    if (b) b.click();
  });
  await new Promise(r => setTimeout(r, 9000));
  return page;
}

const steps = [];
const ok = (name, cond, extra) => steps.push({ name, pass: !!cond, extra });

const A = await bootPage();

// ── page A: spawn + behavior ──
const ra = await A.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  window.__hands = null;
  // detox: remove bots left by earlier runs
  for (const o of [...__forge.editRoot.children]) {
    if (o.userData.bot) { __forge.select(o); __forge.deleteSel(); await sleep(250); }
  }
  await sleep(500);
  __forge.addPrimitive('character');
  // GLB loads async — poll for the bot citizen
  let bot = null;
  for (let i = 0; i < 60 && !bot; i++) { await sleep(500); bot = __forge.editRoot.children.find(o => o.userData.bot) || null; }
  r.spawned = !!bot;
  if (!bot) return r;
  r.cfg = bot.userData.bot;
  r.netId = !!bot.userData.netId;
  r.outliner = (document.getElementById('outliner')?.textContent || '').includes('bot');
  // single-clip idle (the all-clips wart stays off bots)
  const mx = bot.userData._mixer;
  r.mixer = !!mx;
  if (mx) { let running = 0; mx._actions && mx._actions.forEach(a => { if (a.isRunning && a.isRunning()) running++; }); r.runningActions = running; }
  // inspector
  __forge.select(bot);
  await sleep(300);
  r.botgrpVisible = document.getElementById('np-botgrp')?.style.display !== 'none';
  r.modeSel = document.getElementById('np-botmode')?.value;
  // wander: set mode, force ticks (headless rAF throttled)
  bot.userData.bot = { mode: 'wander', speed: 2 };
  const p0 = bot.position.clone();
  for (let i = 0; i < 40; i++) { __forge.tickBots(); await sleep(16); }
  r.moved = bot.position.distanceTo(p0);
  // undo/redo the spawn
  r.presentBefore = __forge.editRoot.children.includes(bot);
  __forge.undo(); await sleep(300);
  r.goneAfterUndo = !__forge.editRoot.children.includes(bot);
  __forge.redo(); await sleep(300);
  r.backAfterRedo = __forge.editRoot.children.includes(bot);
  return r;
});

ok('A: bot spawned (GLB loaded)', ra.spawned);
ok('A: default cfg idle/1', ra.cfg && ra.cfg.mode === 'idle' && ra.cfg.speed === 1, JSON.stringify(ra.cfg));
ok('A: netId for MP', ra.netId);
ok('A: outliner shows bot', ra.outliner);
ok('A: mixer exists', ra.mixer);
ok('A: single idle clip running', ra.runningActions === 1, 'running=' + ra.runningActions);
ok('A: inspector bot group visible', ra.botgrpVisible);
ok('A: inspector mode = idle', ra.modeSel === 'idle', ra.modeSel);
ok('A: wander moved the bot', ra.moved > 0.5, 'moved=' + (ra.moved || 0).toFixed(2));
ok('A: undo removes', ra.presentBefore && ra.goneAfterUndo);
ok('A: redo restores', ra.backAfterRedo);

// ── page B: MP sync ──
const B = await bootPage();
const rb = await B.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  let bot = null;
  for (let i = 0; i < 50 && !bot; i++) { await sleep(500); bot = __forge.editRoot.children.find(o => o.userData.bot) || null; }
  r.received = !!bot;
  if (bot) { r.cfg = bot.userData.bot; r.name = bot.name; }
  return r;
});
ok('B: bot received over MP', rb.received);
ok('B: behavior cfg survived the wire', rb.cfg && rb.cfg.mode === 'wander' && rb.cfg.speed === 2, JSON.stringify(rb.cfg));

// ── cleanup on A → B loses it ──
await A.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (const o of [...__forge.editRoot.children]) {
    if (o.userData.bot) { __forge.select(o); __forge.deleteSel(); await sleep(300); }
  }
});
await new Promise(r => setTimeout(r, 4000));
const rc = await B.evaluate(() => !__forge.editRoot.children.some(o => o.userData.bot));
ok('B: bot removed after A deletes', rc);

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
