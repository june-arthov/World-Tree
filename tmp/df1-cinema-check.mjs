import puppeteer from 'puppeteer-core';
import { readFileSync } from 'fs';
const code = readFileSync('public/dreamfield1/dreamfield1-cinematics.js', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.setContent('<!doctype html><html><body></body></html>');
await p.evaluate(code);
const r = await p.evaluate(() => {
  const api = window.Dreamfield1Cinematics.mount({});
  const out = { mounted: !!api, beats: window.Dreamfield1Cinematics.BEATS.length };
  // play 'arrival' and immediately read the overlay state (fade-to-black first beat)
  api.play('arrival');
  const veil = [...document.querySelectorAll('div')].find(d => d.style.zIndex === '2147483000');
  const text = [...document.querySelectorAll('div')].find(d => d.style.zIndex === '2147483001');
  out.veil = !!veil; out.text = !!text; out.busy = api.busy();
  return out;
});
console.log('RESULT', JSON.stringify(r), 'errors:', JSON.stringify(errors));
await b.close();
