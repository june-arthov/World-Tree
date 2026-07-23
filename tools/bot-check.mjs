// bot-check.mjs — live-verify the character spawn path in /forge/:
// page A spawns a 🤖 bot (robot.glb via the media route), inspector shows behavior UI,
// wander moves it (forced ticks), undo/redo works. Page B (second client) receives the
// bot over MP with its behavior config intact, and loses it when A deletes. Cleans up.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 600000 });

async function bootPage() {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
  await page.goto(BASE + '/forge/', { waitUntil: 'domcontentloaded', timeout: 60000 });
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
console.log('[stage] A booted');

// ── page A: spawn + behavior ──
console.log('[stage] A eval start');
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

// ── upgrades: gesture trigger + model swap + DreamBall seal ──
const ru = await A.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  const bot = __forge.editRoot.children.find(o => o.userData.bot);
  if (!bot) return r;
  r.found = true;

  // 👋 gesture: park the camera next to the bot → next tick greets with the Wave clip
  __forge.camera.position.set(bot.position.x + 2, bot.position.y + 1, bot.position.z + 2);
  __forge.tickBots();
  await sleep(300);
  const cur = bot.userData._curAction;
  r.greeted = !!(cur && cur.getClip && /wave/i.test(cur.getClip().name));
  // cooldown: second tick right away must NOT retrigger
  bot.userData._curAction = null; // reset bookkeeping; cooldown itself lives in _botState
  __forge.tickBots();
  await sleep(200);
  r.cooldownHeld = !(bot.userData._curAction && /wave/i.test(bot.userData._curAction.getClip().name));

  // 🔮 DreamBall seal: ballObjects must carry the bot cfg
  const sealed = __forge.ballObjects();
  const entry = sealed.find(e => e.bot);
  r.sealHasBot = !!(entry && entry.bot.mode === 'wander' && entry.bot.speed === 2);
  r.sealEntry = entry ? JSON.stringify(entry.bot) : null;
  return r;
});
ok('A: bot still present for upgrades', ru.found);
ok('A: approach triggers 👋 wave gesture', ru.greeted);
ok('A: greet cooldown holds', ru.cooldownHeld);
ok('A: DreamBall seal carries bot cfg', ru.sealHasBot, ru.sealEntry);

// ── rehydrate: delete the bot, spawnBall from the sealed composition ──
const rr = await A.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  const sealed = __forge.ballObjects();
  for (const o of [...__forge.editRoot.children]) { if (o.userData.bot) { __forge.select(o); __forge.deleteSel(); await sleep(250); } }
  r.cleared = !__forge.editRoot.children.some(o => o.userData.bot);
  __forge.spawnBall({ name: 'test-ball', layers: { scene: { objects: sealed }, world: {} } });
  let bot = null;
  for (let i = 0; i < 40 && !bot; i++) { await sleep(500); bot = __forge.editRoot.children.find(o => o.userData.bot) || null; }
  r.rehydrated = !!bot;
  if (bot) { r.cfg = bot.userData.bot; r.idleRunning = !!(bot.userData._curAction && bot.userData._curAction.isRunning()); }
  return r;
});
ok('A: bot cleared before rehydrate', rr.cleared);
ok('A: spawnBall rehydrates the bot', rr.rehydrated);
ok('A: behavior survives the seal round-trip', rr.cfg && rr.cfg.mode === 'wander' && rr.cfg.speed === 2, JSON.stringify(rr.cfg));
ok('A: rehydrated bot idles on a running clip', rr.idleRunning);

// ── body swap through the inspector select (robot → percy_lod), behavior kept ──
const rs = await A.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  const bot = __forge.editRoot.children.find(o => o.userData.bot);
  if (!bot) return r;
  r.oldNet = bot.userData.netId;
  __forge.select(bot);
  await sleep(300);
  const sel = document.getElementById('np-botmodel');
  r.selectFound = !!sel;
  sel.value = '/forge/npc/percy_lod.glb';
  sel.dispatchEvent(new Event('change', { bubbles: true }));
  let nb = null;
  for (let i = 0; i < 50 && !nb; i++) { await sleep(500); nb = __forge.editRoot.children.find(o => o.userData.bot && o.userData.mediaUrl === '/forge/npc/percy_lod.glb') || null; }
  r.swapped = !!nb;
  if (nb) { r.sameNet = nb.userData.netId === r.oldNet; r.cfg = nb.userData.bot; r.oldGone = !__forge.editRoot.children.some(o => o.userData.bot && o.userData.mediaUrl === '/forge/npc/robot.glb'); }
  return r;
});
ok('A: body select found', rs.selectFound);
ok('A: body swapped to percy_lod', rs.swapped);
ok('A: netId preserved across swap', rs.sameNet);
ok('A: behavior kept across swap', rs.cfg && rs.cfg.mode === 'wander' && rs.cfg.speed === 2, JSON.stringify(rs.cfg));
ok('A: old body gone', rs.oldGone);

// ── page B: MP sync ──
console.log('[stage] A eval done');
const B = await bootPage();
console.log('[stage] B booted');
console.log('[stage] B eval start');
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

console.log('[stage] B eval done — cleanup');
// ── cleanup on A → B loses it ──
await A.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (const o of [...__forge.editRoot.children]) {
    if (o.userData.bot) { __forge.select(o); __forge.deleteSel(); await sleep(300); }
  }
});
const rc = await B.evaluate(async () => {   // poll: MP relay on a loaded box takes seconds, not frames
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  for (let i = 0; i < 30; i++) { await sleep(500); if (!__forge.editRoot.children.some(o => o.userData.bot)) return true; }
  return false;
});
ok('B: bot removed after A deletes', rc);

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
