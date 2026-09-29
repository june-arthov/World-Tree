#!/usr/bin/env node
/* verify-hands-headless.mjs — the browser-owed proof for the hands system, headless.
 *
 * Loads the live dreamfield1 page in headless Chromium and verifies what node can't:
 *   1. the hand modules are defined (hands / hand-rig / spectral-hands / claw-hand)
 *   2. the claw1 GLB (scene 36566435, meshopt-compressed) actually loads
 *   3. claw-hand.mount() loads the GLB, resolves elbow/head/claws, and the grapple loop
 *      (fire → grab → release) runs against a synthetic hitTest — in a REAL browser.
 *
 *   node tools/verify-hands-headless.mjs
 */
import puppeteer from 'puppeteer-core';

const URL = 'http://127.0.0.1:3000/dreamfield1/';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--enable-unsafe-swiftshader', '--use-gl=swiftshader'],
});

const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errors.push('console.error: ' + m.text().slice(0, 200)); });

await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise((r) => setTimeout(r, 4000));   // let the module scripts boot

const mods = await page.evaluate(() => ({
  hands: !!window.Dreamfield1Hands,
  rig: !!window.Dreamfield1HandRig,
  spec: !!window.Dreamfield1SpectralHands,
  claw: !!window.Dreamfield1ClawHand,
  three: !!window.THREE,
  loader: !!(window.THREE && window.THREE.GLTFLoader),
  meshopt: !!window.MeshoptDecoder,
}));
console.log('MODULES  ' + JSON.stringify(mods));

const glb = await page.evaluate(async () => {
  try { const r = await fetch('/scenes/36566435/scene.glb'); return { status: r.status, bytes: (await r.arrayBuffer()).byteLength }; }
  catch (e) { return { error: e.message }; }
});
console.log('CLAW GLB ' + JSON.stringify(glb));

const mount = await page.evaluate(() => new Promise((resolve) => {
  const ch = window.Dreamfield1ClawHand;
  if (!ch || !window.THREE || !window.THREE.GLTFLoader) { resolve({ error: 'prereqs missing' }); return; }
  const addon = ch.clawAddon('R');
  let done = false;
  const finish = (v) => { if (!done) { done = true; resolve(v); } };
  setTimeout(() => finish({ error: 'mount timeout (GLB load or rig) after 15s' }), 15000);
  ch.mount(window.THREE, {
    scene: window.__earthRoot || window.__dfScene || window.__dfDolly,
    hitTest: () => ({ x: 0, y: 0, z: 50 }),   // a reachable target 50 units out
    onReady: (r) => {
      if (!r || !r.rig) { finish({ error: 'mount failed — GLB did not load or resolve', addon: addon && addon.name }); return; }
      r.rig.fire();
      r.rig.tick();
      const afterFire = r.rig.state();
      r.rig.release();
      const afterRelease = r.rig.state();
      finish({
        addon: { name: addon.name, hand: addon.hand, root: addon.mesh.root, head: addon.mesh.head, claws: addon.mesh.claws },
        parts: { root: !!(r.parts && r.parts.root), head: !!(r.parts && r.parts.head), claws: (r.parts && r.parts.claws || []).length },
        clawChildren: r.claw ? r.claw.children.length : 0,
        afterFire, afterRelease,
      });
    },
  });
}));
console.log('MOUNT    ' + JSON.stringify(mount));

const percy = await page.evaluate(() => new Promise((resolve) => {
  const P = window.Dreamfield1Percy;
  if (!P) { resolve({ error: 'no percy module' }); return; }
  let done = false;
  const finish = (v) => { if (!done) { done = true; resolve(v); } };
  setTimeout(() => finish({ error: 'percy mount timeout (miniship GLB or perceive) after 15s' }), 15000);
  P.mount(window.THREE, {
    scene: window.__earthRoot || window.__dfScene,
    onReady: (r) => {
      if (!r || !r.body) { finish({ error: 'percy body failed to load' }); return; }
      const parts = r.body.parts || {};
      const eyes = !!(parts.eyes);
      const p = r.perceive(
        [{ name: 'earth', pos: { x: 0, y: 0, z: -200 } }, { name: 'scout', pos: { x: 0, y: 0, z: -40 } }],
        300, '5 pages healthy'
      );
      finish({ eyes: eyes, visor: !!(parts.visor), sight: p.sight, summary: p.summary });
    },
  });
}));
console.log('PERCY    ' + JSON.stringify(percy));

// the LIVE boot wiring — did tryMount() actually mount the ava bot + percy into the field?
const boot = await page.evaluate(() => new Promise((resolve) => {
  const t0 = Date.now();
  function poll() {
    const s = { avaBot: !!window.__avaBot, percy: !!window.__percy, percyApi: !!window.__percyApi, clawApi: !!window.__clawApi, percyHud: !!window.__percyHud, crew: !!window.__crew, vmScouts: !!window.__vmScouts };
    if (s.avaBot || s.percyApi || Date.now() - t0 > 20000) { resolve(s); return; }
    setTimeout(poll, 500);
  }
  poll();
}));
console.log('BOOT     ' + JSON.stringify(boot));

console.log('ERRORS   ' + errors.length);
errors.slice(0, 12).forEach((e) => console.log('  ' + e));

await browser.close();
process.exit(0);
