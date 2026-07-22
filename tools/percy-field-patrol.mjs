/* percy-field-patrol.mjs — 🐝 Percy flies the dreamfield and photographs it (master's ask, 2026-07-21).
 * A repeatable visual-QA patrol: headless chromium boards /field/ and /dreamfield/, flies Percy's
 * camera through a set of vantages (arrival, day side, night side, the limb, deep space), captures a
 * frame at each, and sends every frame through the REAL vision lane (POST /api/forge/ai with
 * persona:'percy' — Anthropic vision) for an honest photo-audit. Verdicts + shots land in
 * game-workspace/percy/field-patrol/<stamp>/ with a report.md, so the crew can read what Percy saw.
 *
 *   node tools/percy-field-patrol.mjs            # full patrol (both pages, 5 vantages)
 *   node tools/percy-field-patrol.mjs --dry      # fly + shoot only, skip the vision spend
 *
 * Honest scope: SwiftShader headless renders darker/softer than real GPUs — Percy's verdicts are
 * directional (composition/balance/bugs), not colorimetry gospel. Uses the existing copilot rate
 * bucket (40/hr) — a patrol spends 5 calls.
 */
import { spawn } from 'child_process';
import WebSocket from 'ws';
import fs from 'fs';
import path from 'path';

const DRY = process.argv.includes('--dry');
const PORT = 9600;
const BASE = 'http://127.0.0.1:3000';
const STAMP = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
const OUT = path.join(process.cwd(), 'game-workspace', 'percy', 'field-patrol', STAMP);
fs.mkdirSync(OUT, { recursive: true });

// Percy's flight plan — each vantage: page, a fly() expression run in-page, settle ms, and what he's checking
const PLAN = [
  { id: 'arrival',  page: '/field/', settle: 2000, check: 'the first thing a new voyager sees — is it inviting, legible, alive?',
    fly: `` },
  { id: 'dayside',  page: '/field/', settle: 2500, check: 'the sunlit Earth — ocean blue? land colours true? clouds readable as a LAYER not soup? bright enough against the Milky Way?',
    fly: `var c=window.__field.cam; var sd=window.__fieldSun.position.clone().normalize(); c.position.copy(sd.multiplyScalar(260)); c.updateMatrixWorld(true); window.__field.ctl.target.set(0,0,0); window.__field.ctl.update();` },
  { id: 'nightside',page: '/field/', settle: 2500, check: 'the night face — city lights visible? aurora/airglow limb present? or a black void?',
    fly: `var c=window.__field.cam; var sd=window.__fieldSun.position.clone().normalize(); c.position.copy(sd.multiplyScalar(-260)); c.updateMatrixWorld(true); window.__field.ctl.update();` },
  { id: 'limb',     page: '/field/', settle: 2500, check: 'the terminator/limb from low orbit — atmosphere rim, cloud shadows, sense of scale?',
    fly: `var c=window.__field.cam; var sd=window.__fieldSun.position.clone().normalize(); var t=new (c.position.constructor)(0,1,0).cross(sd).normalize(); c.position.copy(t.multiplyScalar(130)); c.updateMatrixWorld(true); window.__field.ctl.update();` },
  { id: 'bali',     page: '/dreamfield/', settle: 3000, check: 'the Bali dreamfield arrival — HUD legible, planet visible (not a black disc), overall balance of sky vs Earth vs UI?',
    fly: `` },
];

const chrome = spawn('/usr/bin/chromium', ['--headless=new','--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--remote-debugging-port='+PORT,'--user-data-dir=/tmp/percy-patrol','--window-size=1100,700'], { stdio: 'ignore' });
const bail = (m) => { console.error(m); try { chrome.kill('SIGKILL'); } catch (e) {} process.exit(1); };
setTimeout(() => bail('patrol timeout'), 300000);

async function main() {
  let wsUrl = null;
  for (let i = 0; i < 40; i++) { await new Promise(r => setTimeout(r, 300));
    try { const j = await (await fetch('http://127.0.0.1:' + PORT + '/json/version')).json(); wsUrl = j.webSocketDebuggerUrl; if (wsUrl) break; } catch (e) {} }
  if (!wsUrl) bail('chromium CDP unreachable');
  const ws = new WebSocket(wsUrl); let id = 0; const pend = {};
  await new Promise(r => ws.on('open', r));
  ws.on('message', m => { const d = JSON.parse(m); if (d.id && pend[d.id]) { pend[d.id](d.result); delete pend[d.id]; } });
  const send = (method, params, sessionId) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
  const ev = (expr) => send('Runtime.evaluate', { expression: expr, returnByValue: true }, sessionId);
  const report = ['# 🐝 Percy field patrol — ' + STAMP, '', 'Flight plan: ' + PLAN.length + ' vantages. Renderer: headless SwiftShader (verdicts directional, not colorimetry gospel).', ''];
  let lastPage = null;

  for (const v of PLAN) {
    if (v.page !== lastPage) { await send('Page.navigate', { url: BASE + v.page }, sessionId); await new Promise(r => setTimeout(r, 13000)); lastPage = v.page; }
    if (v.fly) { await ev('(function(){try{' + v.fly + '}catch(e){}})()'); }
    await new Promise(r => setTimeout(r, v.settle));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 74 }, sessionId);
    const file = path.join(OUT, v.id + '.jpg');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('📷 ' + v.id + ' captured (' + Math.round(shot.data.length * 0.75 / 1024) + ' KB)');
    let verdict = '(dry run — no vision spend)';
    if (!DRY) {
      const ask = 'PHOTO AUDIT, vantage "' + v.id + '" of our 3D space scene (' + v.page + '). Question: ' + v.check
        + ' Reply with 2-4 blunt sentences: what works, what is visually wrong or too dark/unreadable, and the ONE highest-value fix. No flattery.';
      // primary eye: Anthropic vision (persona percy); fallback eye: Kimi 🌙 vision (Moonshot) —
      // added 2026-07-22 while the Anthropic key is out of credits.
      try {
        const r = await fetch(BASE + '/api/forge/ai', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ persona: 'percy', image: shot.data, imageType: 'jpeg', prompt: ask }) });
        const j = await r.json();
        verdict = (j.reply || j.error || '(no reply)').trim();
      } catch (e) { verdict = 'Copilot hit an error: ' + e.message; }
      if (/hit an error|credit balance|invalid_request/i.test(verdict)) {
        try {
          const r2 = await fetch(BASE + '/api/kimi/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ image: shot.data, imageType: 'jpeg', maxTokens: 500, temperature: 0.4,
              system: 'You are Percy 🐝 (channelled through Kimi vision), the World-Tree QA bee: blunt, perceptive, taste-driven visual QA of 3D scenes. No flattery.',
              text: ask }) });
          const j2 = await r2.json();
          verdict = j2.ok ? ('(via Kimi 🌙 eye) ' + j2.text.trim()) : '(both eyes down — anthropic: credits; kimi: ' + (j2.error || '?') + ')';
        } catch (e) { verdict = '(both eyes down: ' + e.message + ')'; }
      }
      console.log('🐝 ' + v.id + ': ' + verdict.split('\n')[0]);
    }
    report.push('## ' + v.id + ' (' + v.page + ')', '', '![' + v.id + '](' + v.id + '.jpg)', '', '**Checking:** ' + v.check, '', '**Percy:** ' + verdict, '');
  }
  fs.writeFileSync(path.join(OUT, 'report.md'), report.join('\n'));
  console.log('\n📋 report: ' + path.join(OUT, 'report.md'));
  try { chrome.kill('SIGKILL'); } catch (e) {}
  fs.rmSync('/tmp/percy-patrol', { recursive: true, force: true });
  process.exit(0);
}
main().catch(e => bail(e.message));
