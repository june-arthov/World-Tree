/* webgpuspikecheck.mjs — verify the WebGPU foundation spike (bd si9, adaptive-render W0).
 * Loads /forge-webgpu-spike/: constructs three's WebGPURenderer, awaits init(), renders a
 * standard-material scene. In this headless box (no navigator.gpu) it MUST land on the WebGL2
 * fallback backend and draw — proving the foundation swap + fallback path. WebGPU-native + compute
 * are verified on a real GPU (open the page in a WebGPU browser; the HUD reads 'backend: webgpu').
 * Usage: node tools/webgpuspikecheck.mjs   (needs the dashboard on :3000)
 */
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';
const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
let fails = 0; const ck = (ok, l, x) => { console.log((ok ? '✅' : '❌') + ' ' + l + (x ? '  ' + x : '')); if (!ok) fails++; };

const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: true, protocolTimeout: 60000,
  args: HEADLESS_ARGS.concat(['--use-angle=swiftshader']) });
const p = await browser.newPage();
const errs = []; p.on('pageerror', e => errs.push(String(e.message).slice(0, 160)));
await p.setViewport({ width: 640, height: 480 });
await p.goto(BASE + '/forge-webgpu-spike/', { waitUntil: 'domcontentloaded', timeout: 25000 });
await sleep(6000);
const S = await p.evaluate(() => window.__spike || { phase: 'no-global' });
console.log('   spike:', JSON.stringify(S));
await sleep(700);
const c2 = await p.evaluate(() => window.__spike.calls);
ck(S.revision === '168', 'vendored three.webgpu build is r168', 'r' + S.revision);
ck(S.phase === 'running' && !S.err, 'WebGPURenderer.init() resolved + loop running (async foundation swap)', S.phase);
ck(S.backend === 'webgl2-fallback' || S.backend === 'webgpu', 'landed on a real backend (fallback expected headless)', S.backend);
ck(S.calls > 0, 'rendered a standard-material scene through WebGPURenderer', 'draw calls=' + S.calls);
ck(c2 > 0, 'animation loop keeps drawing', 'calls=' + c2);
ck(errs.length === 0, 'zero Uncaught page errors', errs.slice(0, 2).join(' | '));
await browser.close();
console.log(fails === 0 ? '\n🟢 WebGPU foundation spike PASS (WebGL2-fallback here; WebGPU-native pends real GPU)' : '\n🔴 spike FAIL (' + fails + ')');
process.exit(fails ? 1 : 0);
