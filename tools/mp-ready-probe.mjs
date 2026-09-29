import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';
const BASE = 'http://127.0.0.1:3000';
const SCENE = 'f4d68dca';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 180000 });
const page = await browser.newPage();
page.on('console', m => console.log('[console]', m.type(), m.text().slice(0, 200)));
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 220)));
await page.setViewport({ width: 1280, height: 800 });
await page.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
await page.goto(BASE + '/forge/?scene=' + SCENE, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForFunction(() => window.__forge && __forge.editRoot && window.__mp && __mp.update, { timeout: 90000 });
for (let i = 0; i < 20; i++) {
  const txt = await page.evaluate(() => document.getElementById('mp-count').textContent);
  const ready = await page.evaluate(() => window.__mp.ready());
  console.log(i, 'mp-count:', txt, 'ready:', ready);
  await new Promise(r => setTimeout(r, 2000));
}
await browser.close();
