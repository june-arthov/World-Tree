#!/usr/bin/env node
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const URL = `${BASE}/forge/`;

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(`PAGEERR: ${e.message}`));
page.on('console', msg => {
  const text = msg.text();
  if (msg.type() === 'error') errors.push(`CONSOLE ${msg.type().toUpperCase()}: ${text.slice(0, 200)}`);
});
page.on('response', res => { if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`); });
await page.setViewport({ width: 1600, height: 900 });
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 2000));
// click the enter button like framecheck does
await page.evaluate(() => {
  const b = document.getElementById('start') || Array.from(document.querySelectorAll('button,.big'))
    .find(el => /enter|take a seat|start|forge|cockpit/i.test(el.textContent || ''));
  if (b) b.click();
});
await new Promise(r => setTimeout(r, 6000));
await page.screenshot({ path: '/root/dashboard_v3/.framecheck/forge-entered.png', type: 'png' });
await browser.close();
console.log('Screenshot: .framecheck/forge-entered.png');
if (errors.length) {
  console.log('Errors:');
  errors.forEach(e => console.log('  ' + e));
}
