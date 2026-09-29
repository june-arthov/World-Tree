import puppeteer from 'puppeteer-core';
import { readFileSync } from 'fs';
const cin = readFileSync('public/dreamfield1/dreamfield1-cinematics.js', 'utf8');
const story = readFileSync('public/dreamfield1/dreamfield1-story.js', 'utf8');
const b = await puppeteer.launch({ executablePath: '/usr/bin/chromium', headless: true, args: ['--no-sandbox'] });
const p = await b.newPage();
const errors = [];
p.on('pageerror', e => errors.push(String(e)));
await p.setContent('<!doctype html><html><body></body></html>');
await p.evaluate(cin + '\n' + story);
const r = await p.evaluate(() => {
  const cinema = window.Dreamfield1Cinematics.mount({});
  window.__df1Cinema = cinema;
  const tool = window.Dreamfield1Story.mount({ cinema: cinema });
  const rows = document.querySelectorAll('#df1-story [data-beat]').length;
  const tier = document.getElementById('df1-story').dataset.tier;
  // click the first beat — should trigger cinema.play (busy flips true)
  document.querySelector('#df1-story [data-beat]').click();
  return { mounted: !!tool, rows: rows, tier: tier, busy: cinema.busy() };
});
console.log('RESULT', JSON.stringify(r), 'errors:', JSON.stringify(errors));
await b.close();
