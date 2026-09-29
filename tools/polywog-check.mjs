// polywog-check.mjs — verify the ship-AI embodiment interface on /field/
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 180000 });
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
await page.setViewport({ width: 1280, height: 800 });

console.log('[polywog-check] loading /field/...');
await page.goto(BASE + '/field/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.evaluate(() => {
  const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
    .find(el => /enter|take a seat|start|forge|cockpit|dream/i.test(el.textContent || ''));
  if (b) b.click();
});

console.log('[polywog-check] waiting for XELA shell + polywog part...');
await page.waitForFunction(() => window.__xela && window.__xela.parts && window.__xela.parts().polywog, { timeout: 90000 });

const r = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const api = !!(window.__xela && window.__xela.polywog && typeof window.__xela.polywog.say === 'function');
  const said = api && window.__xela.polywog.say('hello from polywog', 5000);
  await sleep(450);
  const el = document.getElementById('xela-polywog-bubble');
  return {
    api, said,
    bubble: !!el,
    text: el ? el.textContent : '',
    visible: !!(el && el.style.display !== 'none' && el.style.opacity !== '0')
  };
});

console.log(JSON.stringify(r, null, 1));
await browser.close();
process.exit(r.api && r.bubble && r.visible ? 0 : 1);
