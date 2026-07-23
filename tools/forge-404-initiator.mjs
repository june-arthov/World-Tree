#!/usr/bin/env node
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const URL = `${BASE}/forge/`;

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, args: HEADLESS_ARGS });
const page = await browser.newPage();
await page.setViewport({ width: 1600, height: 900 });
const client = await page.target().createCDPSession();
await client.send('Network.enable');
client.on('Network.requestWillBeSent', params => {
  const url = params.request.url;
  if (url.includes("__avatar")) {
    console.log('REQUEST:', url);
    console.log('INITIATOR:', JSON.stringify(params.initiator, null, 2));
  }
});
await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
await new Promise(r => setTimeout(r, 3000));
await browser.close();
