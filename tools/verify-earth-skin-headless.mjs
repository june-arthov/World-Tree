#!/usr/bin/env node
/* verify-earth-skin-headless.mjs — headless proof that the living Earth skin wires up in-browser:
 * module served, earth exposed, mount ran, and the GIBS daily skin actually loads (200 + image/jpeg). */
import puppeteer from 'puppeteer-core';

const URL = 'http://127.0.0.1:3000/dreamfield1/';
const browser = await puppeteer.launch({
  executablePath: '/usr/bin/chromium', headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--enable-unsafe-swiftshader', '--use-gl=swiftshader'],
});
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise((r) => setTimeout(r, 5000));

const boot = await page.evaluate(() => ({
  module: !!window.Dreamfield1EarthSkin,
  earth: !!window.__earth,
  earthSkin: !!window.__earthSkin,
  skinState: window.__earthSkin ? { day: window.__earthSkin.day, night: window.__earthSkin.night, date: window.__earthSkin.dayDate } : null,
  url: window.Dreamfield1EarthSkin ? window.Dreamfield1EarthSkin.skinUrl('day', window.Dreamfield1EarthSkin.latestDay()) : null,
}));
console.log('BOOT  ' + JSON.stringify(boot));

if (boot.url) {
  const img = await page.evaluate(async (u) => {
    try { const r = await fetch(u); const ct = r.headers.get('content-type'); const b = await r.arrayBuffer(); return { status: r.status, type: ct, bytes: b.byteLength, jpeg: b[0] === 0xFF && b[1] === 0xD8 }; }
    catch (e) { return { error: e.message }; }
  }, boot.url);
  console.log('GIBS  ' + JSON.stringify(img));
}

console.log('ERRORS ' + (errors.length ? JSON.stringify(errors.slice(0, 5)) : 'none'));
await browser.close();
