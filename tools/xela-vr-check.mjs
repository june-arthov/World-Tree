// xela-vr-check.mjs — verify VR embodiment inside XELA on /field/
// Monkey-patches WebXR as "presenting" and asserts the dolly rides the ship interior.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 180000 });
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 250)));
await page.setViewport({ width: 1280, height: 800 });

console.log('[xela-vr-check] loading /field/...');
await page.goto(BASE + '/field/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await page.evaluate(() => {
  const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
    .find(el => /enter|take a seat|start|forge|cockpit|dream/i.test(el.textContent || ''));
  if (b) b.click();
});

console.log('[xela-vr-check] waiting for XELA shell...');
await page.waitForFunction(() => window.__xela && window.__xelaShell && window.__boardXela, { timeout: 90000 });

const r = await page.evaluate(() => {
  const dolly = window.__field.dolly;
  const ren = window.__field.ren;
  const startLen = dolly.position.length();
  // fake WebXR presence
  const real = ren.xr.isPresenting;
  ren.xr.isPresenting = true;
  window.__boardXela();
  const afterBoard = window.__isAboard();
  // run one tick so the dolly is pulled to the ship interior
  if (window.__aboardTick) window.__aboardTick(0.016);
  const endLen = dolly.position.length();
  const moved = Math.abs(endLen - startLen) > 0.01;
  // restore
  ren.xr.isPresenting = real;
  if (window.__isAboard()) window.__disembark();
  return { startLen, endLen, moved, aboard: afterBoard, dollyNonZero: endLen > 0.01 };
});

console.log(JSON.stringify(r, null, 1));
await browser.close();
process.exit(r.aboard && r.moved && r.dollyNonZero ? 0 : 1);
