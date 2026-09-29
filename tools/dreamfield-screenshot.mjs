#!/usr/bin/env node
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const URL = `${BASE}/dreamfield/`;

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const page = await browser.newPage();
await page.setViewport({ width: 1280, height: 800 });
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 20000 });
await new Promise(r => setTimeout(r, 9000)); // wait for textures
await page.screenshot({ path: '/root/dashboard_v3/.framecheck/dreamfield-tierb.png', type: 'png' });
await browser.close();
console.log('Screenshot: .framecheck/dreamfield-tierb.png');
