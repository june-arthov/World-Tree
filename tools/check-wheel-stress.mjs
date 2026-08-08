#!/usr/bin/env node
/* check-wheel-stress.mjs — reproduces a real bug the team hit on /dreamfield1/: mouse-wheel input
 * causing multi-second main-thread hangs, one wheel tick at a time, degrading but not recovering.
 * Loads a page headless, fires N wheel events, times each one, flags anything slow.
 * Usage: node tools/check-wheel-stress.mjs [/path/] [count]
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const TARGET = process.argv[2] || '/dreamfield1/';
const COUNT = Number(process.argv[3]) || 10;
const SLOW_MS = 200;   // a healthy wheel tick should be near-instant; anything over this is suspect

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 900 });
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text().slice(0, 200)); });
page.on('pageerror', (err) => errors.push('pageerror: ' + String(err)));

console.log('loading', TARGET, '...');
await page.goto('http://127.0.0.1:3000' + TARGET, { waitUntil: 'domcontentloaded', timeout: 20000 });
await new Promise((r) => setTimeout(r, 3000));
console.log('loaded. console errors so far:', errors.length);

let slowest = 0;
for (let i = 0; i < COUNT; i++) {
  const t0 = Date.now();
  await page.mouse.wheel({ deltaY: i % 2 === 0 ? 400 : -400 });
  const dt = Date.now() - t0;
  slowest = Math.max(slowest, dt);
  console.log('wheel #' + i, dt + 'ms' + (dt > SLOW_MS ? '  <-- SLOW' : ''));
}
console.log('slowest tick:', slowest + 'ms', '(threshold ' + SLOW_MS + 'ms)');
console.log('console errors:', errors.length, errors.slice(0, 10));
await page.screenshot({ path: '.framecheck/wheel-stress-' + TARGET.replace(/\W/g, '_') + '.png' });
await browser.close();
if (slowest > SLOW_MS) { console.log('FAIL — wheel input is not near-instant'); process.exit(1); }
console.log('OK');
