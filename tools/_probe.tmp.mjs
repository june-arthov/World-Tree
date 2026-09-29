import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS.concat(['--ignore-certificate-errors']), protocolTimeout: 120000 });
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e).slice(0, 120)));
page.on('console', m => { if (m.type() === 'error') errs.push('[c] ' + m.text().slice(0, 120)); });
await page.goto('https://dreamballz.com/devterm2/', { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 8000));
const state = await page.evaluate(() => ({
  xterm: !!document.querySelector('.xterm'),
  bars: [...document.querySelectorAll('div,button')].filter(d => /paste|palette|tab|compositor|bridge|voice|team|layout|council|ingest|stream|clipboard/i.test((d.id || '') + ' ' + (d.className || ''))).length,
  title: document.title,
}));
console.log('state:', JSON.stringify(state));
console.log('js errors:', errs.length ? errs.slice(0, 6) : 'none');
await browser.close();
