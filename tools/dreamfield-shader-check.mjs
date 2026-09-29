#!/usr/bin/env node
// Quick puppeteer smoke-check: load /dreamfield/ and print console/page errors.
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const URL = `${BASE}/dreamfield/`;

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', e => errors.push(`PAGEERR: ${e.message}`));
page.on('console', msg => {
  const text = msg.text();
  if (msg.type() === 'error' || /error|warning|warn/i.test(text)) errors.push(`CONSOLE ${msg.type().toUpperCase()}: ${text.slice(0, 200)}`);
});
page.on('response', res => {
  if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
});
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
await new Promise(r => setTimeout(r, 8000)); // let textures/shaders load
const info = await page.evaluate(() => {
  const canvases = Array.from(document.querySelectorAll('canvas'));
  const gl = canvases.length ? canvases[0].getContext('webgl2') || canvases[0].getContext('webgl') : null;
  return {
    canvasCount: canvases.length,
    width: canvases[0]?.width || 0,
    height: canvases[0]?.height || 0,
    hasRenderer: typeof window.__ren !== 'undefined',
    hasScene: typeof window.__dfScene !== 'undefined'
  };
});
await browser.close();

console.log('Loaded:', URL);
console.log('Canvas info:', JSON.stringify(info));
if (errors.length) {
  console.log('ERRORS/WARNINGS:');
  errors.forEach(e => console.log('  ' + e));
  process.exit(1);
} else {
  console.log('No errors or warnings captured.');
  process.exit(0);
}
