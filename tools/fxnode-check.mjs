// fxnode-check.mjs — live-verify the post-fx scene-graph node in /forge/:
// spawn via the __forge headless hook (hands gate bypassed — it gates ALL prims by design),
// see it in the outliner, drive a camfx uniform, release it on hide, undo the spawn.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 240000 });
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
await page.setViewport({ width: 1280, height: 800 });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
await page.goto(BASE + '/forge/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 3000));
// belt-and-braces: if the gate is still up, click through it like forge-enter-screenshot does
await page.evaluate(() => {
  const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
    .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
  if (b) b.click();
});
await new Promise(r => setTimeout(r, 9000));   // let the editor boot

const out = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const res = { steps: [] };
  const ok = (name, cond, extra) => res.steps.push({ name, pass: !!cond, extra });

  ok('__forge hook', !!window.__forge);
  ok('addmenu effect row', !!document.querySelector('#addmenu [data-add="effect"]'));
  window.__hands = null;                       // headless: bypass the claim ceremony (gates ALL prims)

  // 0. detox: prior runs may have MP-synced effect nodes into the persistent room — delete them all
  for (const o of [...__forge.editRoot.children]) {
    if (o.userData.kind === 'effect') { __forge.select(o); __forge.deleteSel(); await sleep(250); }
  }
  await sleep(600);

  // 1. spawn through the real add path
  __forge.addPrimitive('effect');
  await sleep(500);
  let fxNode = null;
  __forge.editRoot.children.forEach(o => { if (o.userData.kind === 'effect') fxNode = o; });
  ok('node spawned in editRoot', !!fxNode);
  ok('default effect = bloom 0.8', !!(fxNode && fxNode.userData.effect.k === 'bloom' && fxNode.userData.effect.s === 0.8), fxNode && JSON.stringify(fxNode.userData.effect));
  ok('netId for MP sync', !!(fxNode && fxNode.userData.netId));
  const outlinerText = document.getElementById('outliner')?.textContent || '';
  ok('outliner shows 🎛 post fx', outlinerText.includes('post fx'));

  // 2. select → inspector shows the FX group
  if (fxNode) {
    __forge.select(fxNode);
    await sleep(300);
    const grp = document.getElementById('np-fxgrp');
    ok('inspector FX group visible', !!(grp && grp.style.display !== 'none'), grp && grp.style.display);
    ok('inspector kind select = bloom', document.getElementById('np-fx')?.value === 'bloom');

    // 3. drive a camfx uniform through the node (what the inspector writes)
    fxNode.userData.effect = { k: 'glitch', s: 1.5 };
    await sleep(200);
    __forge.tickFx();   // headless rAF is throttled — force the same call the render loop makes
    const camfx = window.__camfx;
    ok('camfx pass exposed', !!camfx);
    if (camfx) ok('uGlitch driven to 1.5', Math.abs(camfx.uniforms.uGlitch.value - 1.5) < 0.001, 'uGlitch=' + camfx.uniforms.uGlitch.value);

    // 4. hide the node → uniform falls back to the slider value (0)
    fxNode.visible = false;
    __forge.tickFx();
    if (camfx) ok('hidden node releases uGlitch', Math.abs(camfx.uniforms.uGlitch.value) < 0.001, 'uGlitch=' + camfx.uniforms.uGlitch.value);
    fxNode.visible = true;
    __forge.tickFx();
    if (camfx) ok('shown node re-drives uGlitch', Math.abs(camfx.uniforms.uGlitch.value - 1.5) < 0.001, 'uGlitch=' + camfx.uniforms.uGlitch.value);

    // 5. undo the spawn → node leaves the graph
    const before = __forge.editRoot.children.includes(fxNode);
    __forge.undo();
    await sleep(300);
    const after = __forge.editRoot.children.includes(fxNode);
    ok('undo removes the node', before && !after);
    __forge.redo();
    await sleep(300);
    ok('redo brings it back', __forge.editRoot.children.includes(fxNode));
  }

  // 6. save classification guesser (exposed on __forge)
  const cls0 = __forge.guessSceneClass();
  ok('guessSceneClass valid (boot scene has many objects)', ['scene','scape','ship'].includes(cls0), cls0);
  // drop a ship-named object in → must classify 'ship'
  __forge.addPrimitive('cube');
  await sleep(300);
  const shipCube = __forge.editRoot.children[__forge.editRoot.children.length - 1];
  shipCube.name = 'XELA-ship hull';
  ok('ship-named object → ship', __forge.guessSceneClass() === 'ship', __forge.guessSceneClass());

  // 7. cleanup: leave the shared room as we found it (effect node + ship cube out via the real delete path)
  __forge.select(shipCube); __forge.deleteSel(); await sleep(250);
  if (fxNode && __forge.editRoot.children.includes(fxNode)) { __forge.select(fxNode); __forge.deleteSel(); await sleep(250); }
  return res;
});

console.log(JSON.stringify(out.steps, null, 1));
await browser.close();
const fails = out.steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
