// bridge-check.mjs — the 4-layer bridge proof (plans/69):
// camera/view: 7/1/3 view presets mean the same in the field as the forge toolbar
// ear: V toggles voice on BOTH scapes (same verb, same affordance path)
import puppeteer from 'puppeteer-core';
import { resolveChrome, HEADLESS_ARGS } from './browser.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3000';
const browser = await puppeteer.launch({ executablePath: resolveChrome(), headless: 'shell', args: HEADLESS_ARGS, protocolTimeout: 420000 });
const steps = [];
const ok = (name, cond, extra) => steps.push({ name, pass: !!cond, extra });

// ── field: view presets + V ──
const page = await browser.newPage();
page.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)));
await page.setViewport({ width: 1280, height: 800 });
await page.goto(BASE + '/field/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await new Promise(r => setTimeout(r, 12000));

const f = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const r = {};
  const cam = window.__field.cam, ctl = window.__field.ctl;
  const key = k => { window.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); window.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })); };
  const t = ctl.target, d0 = cam.position.distanceTo(t);
  key('7'); await sleep(200);
  r.top = Math.abs(cam.position.y - (t.y + d0)) < Math.max(1, d0 * 0.05) && Math.abs(cam.position.x - t.x) < Math.max(1, d0 * 0.05);
  key('1'); await sleep(200);
  r.front = Math.abs(cam.position.z - (t.z + d0)) < Math.max(1, d0 * 0.05);
  key('3'); await sleep(200);
  r.right = Math.abs(cam.position.x - (t.x + d0)) < Math.max(1, d0 * 0.05);
  // ear-law: V invokes the voice toggle path (instrumented, not the mic itself)
  let calls = 0;
  if (window.__voice) { const orig = window.__voice.toggle; window.__voice.toggle = function (b) { calls++; return orig.call(window.__voice, b); }; }
  key('v'); await sleep(300);
  r.voiceCalls = calls;
  return r;
});
ok('view: 7 = top (forge verb in the field)', f.top);
ok('view: 1 = front', f.front);
ok('view: 3 = right', f.right);
ok('ear: V invokes voice toggle in the field', f.voiceCalls > 0, 'calls=' + f.voiceCalls);

// ── forge: V ──
const fg = await browser.newPage();
fg.on('pageerror', e => console.log('[pageerror]', String(e).slice(0, 200)));
await fg.evaluateOnNewDocument(() => { try { localStorage.setItem('forge_gate_skip', '1'); } catch (e) {} });
await fg.goto(BASE + '/forge/', { waitUntil: 'domcontentloaded', timeout: 45000 });
await fg.evaluate(async () => { for (let i = 0; i < 60 && !window.forgeVoiceToggle; i++) await new Promise(r => setTimeout(r, 500)); });
const g = await fg.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let calls = 0;
  const orig = window.forgeVoiceToggle;
  window.forgeVoiceToggle = function (b) { calls++; return orig(b); };
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'v', bubbles: true }));
  await sleep(300);
  return { calls };
});
ok('ear: V invokes voice toggle in the forge', g.calls > 0, 'calls=' + g.calls);

console.log(JSON.stringify(steps, null, 1));
await browser.close();
const fails = steps.filter(s => !s.pass);
console.log(fails.length ? `\n✗ ${fails.length} FAIL` : '\n✓ ALL PASS');
process.exit(fails.length ? 1 : 0);
