// media-sync-diag.mjs — headless 2-client probe for forge media state sync.
// Places a transparent-ish image on client A and inspects the rebuilt material on client B.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SCENE = process.env.SCENE || 'f4d68dca';
const IMG = '/dingdong/percy-art/rainbow.png';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 180000 });

async function openForge(label) {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('[' + label + ' error]', String(e).slice(0, 220)));
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
  await page.goto(BASE + '/forge/?scene=' + SCENE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__forge && __forge.editRoot && window.__mp && __mp.update, { timeout: 90000 });
  await page.waitForFunction(() => { const el = document.getElementById('mp-count'); return el && el.textContent !== 'offline'; }, { timeout: 30000 });
  await new Promise(r => setTimeout(r, 2000));
  return page;
}

const a = await openForge('A');
const b = await openForge('B');

// Client A places an image, makes it semi-transparent, and syncs.
const placed = await a.evaluate(async (imgUrl) => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let obj = null;
  await new Promise((res) => {
    window.__forgeMedia.build({ k: 'image', url: imgUrl, name: 'sync-test', p: [0, 2, 0], r: [0, 0, 0], s: [1, 1, 1] }, (o) => { obj = o; res(); });
  });
  if (!obj) return { error: 'build did not return object' };
  obj.userData.netId = 'sync-test-' + Date.now().toString(36);
  obj.material.transparent = true;
  obj.material.opacity = 0.5;
  obj.material.side = THREE.DoubleSide;
  obj.material.alphaTest = 0.05;
  obj.material.needsUpdate = true;
  window.__mp.add(obj);   // send ADD so the kinded store creates the object for late joiners
  await sleep(1500);
  return {
    netId: obj.userData.netId,
    transparent: obj.material.transparent,
    opacity: obj.material.opacity,
    side: obj.material.side,
    alphaTest: obj.material.alphaTest,
    hasMap: !!obj.material.map
  };
}, IMG);

console.log('A placed:', JSON.stringify(placed));
if (placed.error) { await browser.close(); process.exit(1); }

// Wait for B to receive and rebuild.
await new Promise(r => setTimeout(r, 8000));

const received = await b.evaluate((netId) => {
  let obj = null;
  const ids = [];
  window.__forge.editRoot.traverse(o => {
    if (o.userData && o.userData.netId) ids.push(o.userData.netId);
    if (o.userData && o.userData.netId === netId) obj = o;
  });
  if (!obj) return { found: false, netIds: ids.slice(0, 20), total: window.__forge.editRoot.children.length };
  const m = obj.material;
  return {
    found: true,
    transparent: m.transparent,
    opacity: m.opacity,
    side: m.side,
    alphaTest: m.alphaTest,
    hasMap: !!m.map,
    mapUrl: m.map && m.map.image && (m.map.image.src || m.map.image.currentSrc)
  };
}, placed.netId);

console.log('B received:', JSON.stringify(received));
await browser.close();

const ok = received.found && received.transparent === placed.transparent && received.opacity === placed.opacity;
console.log(ok ? '\n✓ media flags sync consistent' : '\n✗ media flags sync inconsistent');
process.exit(ok ? 0 : 1);
