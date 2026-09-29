// forge-join-diag.mjs — two-client join-state probe for the forge room fabric.
// Opens two /forge/?scene=<id> clients, waits for MP, and reports object counts + scape.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const SCENE = process.env.SCENE || 'f4d68dca';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 180000 });

async function openClient(label) {
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('[' + label + ' pageerror]', String(e).slice(0, 220)));
  await page.setViewport({ width: 1280, height: 800 });
  await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
  await page.goto(BASE + '/forge/?scene=' + SCENE, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('[' + label + '] page loaded, waiting for forge boot...');
  await page.waitForFunction(() => window.__forge && __forge.editRoot, { timeout: 90000 });
  await new Promise(r => setTimeout(r, 8000));   // let MP connect + kinded replay settle
  const snap = await page.evaluate(() => ({
    scape: (window.__mp && __mp.scape) ? __mp.scape() : null,
    totalChildren: window.__forge ? __forge.editRoot.children.length : -1,
    netObjects: window.__forge ? __forge.editRoot.children.filter(c => !!c.userData.netId).length : -1
  }));
  return { page, snap };
}

const a = await openClient('A');
const b = await openClient('B');

// give the second client time to receive the first client's snapshot
await new Promise(r => setTimeout(r, 4000));
const a2 = await a.page.evaluate(() => ({
  scape: (window.__mp && __mp.scape) ? __mp.scape() : null,
  totalChildren: window.__forge ? __forge.editRoot.children.length : -1,
  netObjects: window.__forge ? __forge.editRoot.children.filter(c => !!c.userData.netId).length : -1
}));
const b2 = await b.page.evaluate(() => ({
  scape: (window.__mp && __mp.scape) ? __mp.scape() : null,
  totalChildren: window.__forge ? __forge.editRoot.children.length : -1,
  netObjects: window.__forge ? __forge.editRoot.children.filter(c => !!c.userData.netId).length : -1
}));

console.log('\n=== FORGE JOIN DIAGNOSIS ===');
console.log('scene:', SCENE);
console.log('client A initial:', JSON.stringify(a.snap));
console.log('client B initial:', JSON.stringify(b.snap));
console.log('client A after 4s:', JSON.stringify(a2));
console.log('client B after 4s:', JSON.stringify(b2));

const match = a2.scape === b2.scape && a2.netObjects === b2.netObjects;
console.log('\nscape matches:', a2.scape === b2.scape, 'object counts match:', a2.netObjects === b2.netObjects);
console.log(match ? '✓ CONSISTENT' : '✗ INCONSISTENT');

await browser.close();
process.exit(match ? 0 : 1);
