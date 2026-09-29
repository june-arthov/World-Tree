import puppeteer from 'puppeteer-core';
import { readFileSync } from 'fs';
const code = readFileSync('public/dreamfield1/dreamfield1-graticule.js', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.setContent('<!doctype html><html><body></body></html>');
await p.evaluate(code);
const r = await p.evaluate(() => {
  const fired = [];
  const api = window.Dreamfield1Graticule.mount({ getAltKm: () => 6371, onBandChange: (key) => fired.push(key) });
  api.update();   // first update: band = marble (6371)
  return { fired: fired, bands: window.Dreamfield1Graticule.BANDS.length };
});
console.log('RESULT', JSON.stringify(r), 'errors:', JSON.stringify(errors));
await b.close();
