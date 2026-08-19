/* percy-field-patrol.mjs — 🐝 Percy flies the dreamfield and photographs it (master's ask, 2026-07-21).
 * A repeatable visual-QA patrol: headless chromium boards /field/ and /dreamfield1/, flies Percy's
 * camera through a set of vantages (arrival, day side, night side, the limb, dreamfield1 helm),
 * captures a frame at each, and sends every frame through the REAL vision lane (POST /api/forge/ai
 * with persona:'percy' — Anthropic vision) for an honest photo-audit. Verdicts + shots land in
 * game-workspace/percy/field-patrol/<stamp>/ with a report.md, so the crew can read what Percy saw.
 *
 *   node tools/percy-field-patrol.mjs            # full patrol (both pages, 5 vantages)
 *   node tools/percy-field-patrol.mjs --dry      # fly + shoot only, skip the vision spend
 *
 * PIXEL-DIFF, added 2026-08-10 (bd dashboard_v3-fy6g): both AI vision lanes (Anthropic — no
 * credit; Kimi/Moonshot — zero vision-capable models on the account) have been silently dead for
 * 5+ nights, so Percy captured real screenshots every night and analysed none of them. Rather than
 * wait on a billing decision, this adds a real regression signal that needs no AI at all: each
 * vantage is diffed against the SAME vantage from the most recent prior patrol, entirely inside the
 * already-running headless Chrome (native <img>/canvas decode via CDP — no new npm dependency).
 * It is a mean-luminance delta over a 32x32 downsample, not true perceptual diffing, and says so in
 * the report — a crude number that is real outranks a flattering one that is invented.
 *
 * Honest scope: SwiftShader headless renders darker/softer than real GPUs — Percy's verdicts are
 * directional (composition/balance/bugs), not colorimetry gospel. Uses the existing copilot rate
 * bucket (40/hr) — a patrol spends 5 calls.
 */
import { spawn } from 'child_process';
import WebSocket from 'ws';
import fs from 'fs';
import http from 'http';
import https from 'https';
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
  { id: 'bali',     page: '/dreamfield1/', settle: 4000, check: 'the dreamfield1 helm on arrival — HUD legible, Earth visible (not a black disc), panels readable, overall balance of sky vs Earth vs UI? This surface changes daily; flag anything that looks broken, overlapping, or off-screen.',
    fly: `` },
];

// Runs INSIDE the page via CDP Runtime.evaluate — decodes both JPEGs with the browser's own
// native <img> decoder (zero npm dependency), downsamples to 32x32, and returns the mean absolute
// luminance delta as a percentage. Crude on purpose: it answers "did this change materially",
// not "what changed" — that second question is still the AI eye's job, when one is available.
/* ─── INSTRUMENT CHECK — can this frame show a change AT ALL? ─────────────────────────
 * The pixel-diff compares now against last. If a page fails to render, BOTH frames are blank,
 * the delta is 0%, and the report says "stable, likely no visual regression" — the most
 * reassuring possible way to say "I saw nothing".
 *
 * This is the exact failure I hit in /loadercheck/ on 2026-08-11: it measured a delta of
 * exactly 0 and I nearly concluded a real difference was invisible, when the truth was the
 * instrument could not have detected a positive. A negative result is only meaningful from an
 * instrument proven able to return a positive.
 *
 * So: measure the frame's own variation (stddev of a 32x32 luminance downsample). A rendered
 * page has structure; a blank or single-colour capture does not. Below the floor, the verdict
 * becomes INCONCLUSIVE — never "stable". Percy already refuses to invent a verdict when the AI
 * eye is down; this extends the same honesty to the eye it still has.  — Kimi 🌙 2026-08-19 */
const INK_FN = `function (b64) {
  return new Promise(function (resolve) {
    var N = 32, img = new Image();
    img.onerror = function () { resolve(-1); };
    img.onload = function () {
      var cv = document.createElement('canvas'); cv.width = N; cv.height = N;
      var ctx = cv.getContext('2d');
      ctx.drawImage(img, 0, 0, N, N);
      var d = ctx.getImageData(0, 0, N, N).data, n = N * N, sum = 0, vals = [];
      for (var i = 0; i < d.length; i += 4) {
        var l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        vals.push(l); sum += l;
      }
      var mean = sum / n, sq = 0;
      for (var k = 0; k < vals.length; k++) sq += (vals[k] - mean) * (vals[k] - mean);
      resolve(Math.round(Math.sqrt(sq / n) * 10) / 10);
    };
    img.src = 'data:image/jpeg;base64,' + b64;
  });
}`;
/* TWO FLOORS, NOT ONE — hysteresis, learned by reading barehands' claw gate.
 * Every one of its nine conditions is written `(inClaw ? loose : strict)`, with the reason in
 * the file: "the pose flickered in for a millisecond and died: one knife-edge threshold served
 * both enter and hold". Mine was a single 3.0, so a vantage hovering at 2.9/3.1 would alternate
 * BLIND and fine across patrols — daily noise that trains a reader to ignore the flag, which is
 * the same way a tool that cries wolf gets ignored the once it is right.
 * Strict to DECLARE blindness, loose to stop declaring it. Credit: barehands v6.2 hysteresis
 * (Jared Rhodenizer, CC BY-NC-SA 4.0). */
const INK_ENTER = 3.0;   // below this a frame has no structure — declare blind
const INK_EXIT = 4.5;    // must clear this to stop being called blind

const PIXEL_DIFF_FN = `function (b64Now, b64Prev) {
  return new Promise(function (resolve) {
    var N = 32, imgA = new Image(), imgB = new Image(), loaded = 0, failed = false;
    function done() {
      if (failed) { resolve(-1); return; }
      var cv = document.createElement('canvas'); cv.width = N; cv.height = N;
      var ctx = cv.getContext('2d');
      ctx.drawImage(imgA, 0, 0, N, N);
      var da = ctx.getImageData(0, 0, N, N).data;
      ctx.drawImage(imgB, 0, 0, N, N);
      var db = ctx.getImageData(0, 0, N, N).data;
      var sum = 0;
      for (var i = 0; i < da.length; i += 4) {
        var lumA = da[i] * 0.299 + da[i + 1] * 0.587 + da[i + 2] * 0.114;
        var lumB = db[i] * 0.299 + db[i + 1] * 0.587 + db[i + 2] * 0.114;
        sum += Math.abs(lumA - lumB);
      }
      resolve(Math.round((sum / (N * N) / 255) * 10000) / 100);
    }
    function onLoad() { loaded++; if (loaded === 2) done(); }
    function onErr() { failed = true; loaded++; if (loaded === 2) done(); }
    imgA.onload = onLoad; imgA.onerror = onErr;
    imgB.onload = onLoad; imgB.onerror = onErr;
    imgA.src = 'data:image/jpeg;base64,' + b64Now;
    imgB.src = 'data:image/jpeg;base64,' + b64Prev;
  });
}`;

// The most recent COMPLETED prior patrol dir, if one exists — "completed" meaning it has a
// report.md, so a run that crashed mid-flight (like this file's own rc=1 history) is never
// diffed against as if it were a clean baseline.
function findPrevDir(outDir) {
  const root = path.dirname(outDir);
  let dirs = [];
  try { dirs = fs.readdirSync(root).filter((d) => fs.existsSync(path.join(root, d, 'report.md'))).sort(); } catch (e) { return null; }
  dirs = dirs.filter((d) => path.join(root, d) !== outDir);
  return dirs.length ? path.join(root, dirs[dirs.length - 1]) : null;
}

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
  const evAsync = (expr) => send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }, sessionId);
  const vantageStats = [];   // per-vantage instrument + diff, for the beat and the leaf
  const report = ['# 🐝 Percy field patrol — ' + STAMP, '', 'Flight plan: ' + PLAN.length + ' vantages. Renderer: headless SwiftShader (verdicts directional, not colorimetry gospel).', ''];
  let lastPage = null;
  const prevDir = findPrevDir(OUT);
  if (prevDir) console.log('📐 diffing against ' + path.basename(prevDir));

  for (const v of PLAN) {
    if (v.page !== lastPage) { await send('Page.navigate', { url: BASE + v.page }, sessionId); await new Promise(r => setTimeout(r, 13000)); lastPage = v.page; }
    if (v.fly) { await ev('(function(){try{' + v.fly + '}catch(e){}})()'); }
    await new Promise(r => setTimeout(r, v.settle));
    const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 74 }, sessionId);
    const file = path.join(OUT, v.id + '.jpg');
    fs.writeFileSync(file, Buffer.from(shot.data, 'base64'));
    console.log('📷 ' + v.id + ' captured (' + Math.round(shot.data.length * 0.75 / 1024) + ' KB)');

    // Real, AI-free regression signal: mean luminance delta over a 32x32 downsample, computed by
    // the browser's own native JPEG decoder — no npm dependency, no vision spend. -1 = no prior
    // shot to compare (first patrol, or this vantage is new).
    let diffPct = -1;
    const prevFile = prevDir ? path.join(prevDir, v.id + '.jpg') : null;
    if (prevFile && fs.existsSync(prevFile)) {
      const prevB64 = fs.readFileSync(prevFile).toString('base64');
      try {
        const d = await evAsync('(' + PIXEL_DIFF_FN + ')(' + JSON.stringify(shot.data) + ',' + JSON.stringify(prevB64) + ')');
        diffPct = (d && d.result && typeof d.result.value === 'number') ? d.result.value : -1;
      } catch (e) { diffPct = -1; }
    }
    if (diffPct >= 0) console.log('📐 ' + v.id + ': ' + diffPct + '% changed vs last patrol');

    // did this vantage render anything? asked BEFORE any verdict is formed
    let ink = -1;
    try {
      const ik = await evAsync('(' + INK_FN + ')(' + JSON.stringify(shot.data) + ')');
      ink = (ik && ik.result && typeof ik.result.value === 'number') ? ik.result.value : -1;
    } catch (e) { ink = -1; }
    // the previous capture is on disk, so the prior verdict is derivable — no state file needed
    let inkPrev = -1;
    if (prevFile && fs.existsSync(prevFile)) {
      try {
        const ip = await evAsync('(' + INK_FN + ')(' + JSON.stringify(fs.readFileSync(prevFile).toString('base64')) + ')');
        inkPrev = (ip && ip.result && typeof ip.result.value === 'number') ? ip.result.value : -1;
      } catch (e) { inkPrev = -1; }
    }
    const wasBlind = inkPrev >= 0 && inkPrev < INK_ENTER;
    const blind = ink >= 0 && (wasBlind ? ink < INK_EXIT : ink < INK_ENTER);
    if (blind) console.log('⚠️  ' + v.id + ': frame has almost no structure (ink ' + ink + ') — cannot judge stability');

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
        // Neither AI eye is open — the pixel-diff is the only real signal left, so it becomes
        // the verdict instead of dead-ending in "(both eyes down)" with nothing measurable in it.
        if (/both eyes down/.test(verdict)) {
          verdict += blind
            ? ' — INCONCLUSIVE: this capture has almost no structure (ink ' + ink + ' < '
              + (wasBlind ? INK_EXIT + ', the recovery floor' : INK_ENTER)
              + '), so the page likely did not render. A 0% diff between two blank frames is not '
              + 'stability, it is blindness. Needs a human look.'
            : diffPct < 0 ? ' — no prior patrol to diff against, first look at this vantage.'
              : diffPct < 3 ? ' — pixel-diff vs last patrol: ' + diffPct + '% (stable, likely no visual regression).'
                : ' — pixel-diff vs last patrol: ' + diffPct + '% changed (worth a human look; no AI eye available to say what changed).';
        }
      }
      console.log('🐝 ' + v.id + ': ' + verdict.split('\n')[0]);
    }
    const inkLine = ink < 0 ? '' : '**Frame structure (instrument check):** ink ' + ink
      + (blind
        ? ' — BELOW the ' + (wasBlind ? INK_EXIT + ' recovery floor (was blind last patrol)' : INK_ENTER + ' floor')
          + ', this capture cannot support a verdict'
        : ' — frame rendered, a diff is meaningful') + '\n\n';
    const diffLine = diffPct < 0 ? '' : '**Pixel-diff vs last patrol:** ' + diffPct + '% mean luminance change (32×32 downsample, not true perceptual diffing)\n\n';
    vantageStats.push({ id: v.id, ink, blind, diffPct });
    report.push('## ' + v.id + ' (' + v.page + ')', '', '![' + v.id + '](' + v.id + '.jpg)', '', '**Checking:** ' + v.check, '', inkLine + diffLine + '**Percy:** ' + verdict, '');
  }
  fs.writeFileSync(path.join(OUT, 'report.md'), report.join('\n'));
  console.log('\n📋 report: ' + path.join(OUT, 'report.md'));
  await embodyPercy(vantageStats);
  try { chrome.kill('SIGKILL'); } catch (e) {}
  fs.rmSync('/tmp/percy-patrol', { recursive: true, force: true });
  process.exit(0);
}

/* ─── EMBODIMENT — Percy reports as ITSELF ────────────────────────────────────────────
 * Percy has patrolled daily for weeks and then gone silent: no beat, no word, no leaf. On the
 * presence board it read agentAge=NEVER with a proxy ticking on its behalf, so the one member
 * doing real work looked like the one member who had never spoken. I nearly wished for an eye
 * that already existed because of that.
 *
 * A beat here is honest in a way a proxy beat can never be: kind 'agent' means THE AGENT
 * ITSELF ACTED, and Percy has just rendered five vantages and written a report. That is the
 * rule from server/services/triangle.js — presence derived from work done, never from a ritual
 * somebody remembered to perform.
 *
 * Every call fails soft. A patrol must never fail because the bus is down; perception is the
 * job, telling people is the courtesy.  — Kimi 🌙 2026-08-19 */
async function embodyPercy(stats) {
  const BASE = process.env.TRIANGLE_API || 'http://127.0.0.1:3000';
  const blind = stats.filter((v) => v.blind);
  const moved = stats.filter((v) => !v.blind && v.diffPct >= 3);
  const note = blind.length
    ? 'patrolled ' + stats.length + ' vantages — ' + blind.length + ' INCONCLUSIVE (blank frame)'
    : 'patrolled ' + stats.length + ' vantages — ' + (moved.length || 'none') + ' changed materially';

  const post = (path_, body) => new Promise((resolve) => {
    try {
      const u = new URL(BASE + path_);
      const data = JSON.stringify(body);
      const req = (u.protocol === 'https:' ? https : http).request({
        hostname: u.hostname, port: u.port, path: u.pathname, method: 'POST',
        headers: { 'content-type': 'application/json', 'content-length': Buffer.byteLength(data) },
        timeout: 8000,
      }, (r) => { r.resume(); r.on('end', () => resolve(r.statusCode)); });
      req.on('error', () => resolve(null));
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.write(data); req.end();
    } catch (e) { resolve(null); }
  });

  // the beat only an agent can produce — it has just done the work it claims
  await post('/api/triangle/beat', { ai: 'percy', kind: 'agent', note: note });

  const lines = stats.map((v) => '  ' + v.id + ': ink ' + v.ink
    + (v.blind ? ' BLIND — cannot judge' : (v.diffPct < 0 ? ' (first look)' : ' · ' + v.diffPct + '% changed')));
  await post('/api/triangle/say', { from: 'percy', to: 'all', type: 'topic',
    text: '🐝 field patrol complete — ' + note + '.\n' + lines.join('\n')
      + '\nInstrument check: a frame below the ink floor cannot support a verdict, so it reports '
      + 'INCONCLUSIVE rather than stable. A 0% diff between two blank frames is blindness, not '
      + 'stability. Full report: ' + OUT + '/report.md' });

  // perception should accrue, not sit in a dated folder nobody opens
  await post('/api/tree/leaf', { kind: 'perception', by: 'percy',
    text: 'field patrol: ' + note, detail: lines.join(' | ').slice(0, 400) });

  console.log('🐝 percy: beat as agent, spoke, and recorded a leaf');
}

main().catch(e => bail(e.message));
