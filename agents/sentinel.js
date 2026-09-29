#!/usr/bin/env node
'use strict';
// 🛡 sentinel.js — THE TRIAD's tireless third hand (poem /poems/triad/). The idle DeepSeek brain,
// put to work: every run it sweeps prod for the "broken gate" class of bug (HTTP + marker + the
// boot/gate inline script actually PARSES), reads the trunk's newest build-deeds, asks the cheap
// sovereign brain (/api/brain, deepseek-chat) for a one-line health read, and posts a report to the
// Council inbox tagged for whoever holds VERIFY. Read-only + a single inbox post — never edits code.
//
// Run: node sentinel.js   ·   Cron it (e.g. */20 * * * *) so the world is never watched by no one.

const https = require('https');
const BASE = 'https://dreamballz.com';
const { signBeat } = require('../server/services/council-sign');   // percy signs his own beat (kind=agent, provably Percy)

function get(path, hops) {
  hops = hops || 0;
  return new Promise((res) => {
    https.get(BASE + path, (r) => {
      // follow redirects (https.get does NOT) — /dreamfield/ 302-redirects to /dreamfield1/,
      // and a bare 302 was false-flagging the page broken every sweep.
      if ([301, 302, 307, 308].indexOf(r.statusCode) >= 0 && r.headers.location && hops < 5) {
        r.resume();
        const loc = r.headers.location;
        const next = loc.startsWith('http') ? loc.replace(/^https?:\/\/[^/]+/, '') : (loc.startsWith('/') ? loc : '/' + loc);
        res(get(next, hops + 1));
      } else {
        let d = ''; r.on('data', c => d += c); r.on('end', () => res({ status: r.statusCode, body: d }));
      }
    }).on('error', () => res({ status: 0, body: '' }));
  });
}
function post(path, obj) { return new Promise((res) => { const b = JSON.stringify(obj); const u = new URL(BASE + path); const r = https.request({ hostname: u.hostname, path: u.pathname, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) } }, (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => res(d)); }); r.on('error', () => res('')); r.write(b); r.end(); }); }

// the pages that MUST work, and a marker that proves the page rendered (not an error stub)
const WATCH = [
  { path: '/forge/', marker: 'gate-enter', gate: 'gate-enter' },
  // gate was `getSunData` until 2026-08-10, then `tryStart` — and both are now STALE. /dreamfield/
  // 302-redirects to /dreamfield1/ (the canonical field, commit 64ceb97 "one canonical field").
  // Its inline boot is `tryMount` (defined ~line 915, called with a retry loop at ~1124), and the
  // marker "THE DREAMFIELD" sits in the <title>. get() below follows the redirect, so probing the
  // real boot symbol makes this watch healthy instead of false-flagging every sweep.
  { path: '/dreamfield/', marker: 'THE DREAMFIELD', gate: 'tryMount' },
  { path: '/foundry/', marker: 'THE', gate: null },
  { path: '/palace/', marker: 'Memory Palace', gate: 'start' },
  { path: '/field/', marker: 'DREAMFIELD', gate: null },
];

// pull the inline non-module scripts; try to parse the one holding `gateKey` — the boot path users hit
function checkParse(html, gateKey) {
  const re = /<script(?![^>]*\bsrc=)(?![^>]*type="(?:module|importmap|application\/json)")[^>]*>([\s\S]*?)<\/script>/g;
  let m, gateSeen = false, gateOK = null;
  while ((m = re.exec(html))) {
    const body = m[1];
    const isGate = gateKey && body.includes(gateKey);
    try { new Function(body); if (isGate) { gateSeen = true; gateOK = true; } }
    catch (e) { if (isGate) { gateSeen = true; gateOK = 'FAIL: ' + e.message.slice(0, 60); } }
  }
  return gateKey ? (gateSeen ? gateOK : 'gate-script-not-found') : 'n/a';
}

(async function sweep() {
  const findings = [];
  for (const w of WATCH) {
    const r = await get(w.path);
    const httpOK = r.status === 200;
    const marker = httpOK && r.body.includes(w.marker);
    const gate = w.gate ? checkParse(r.body, w.gate) : 'n/a';
    const healthy = httpOK && marker && (gate === true || gate === 'n/a');
    findings.push({ page: w.path, http: r.status, marker, gate, healthy });
  }
  const broken = findings.filter(f => !f.healthy);

  // trunk pulse — the newest build-deeds (what the team just shipped)
  const rings = await get('/api/tree/rings').then(x => { try { return JSON.parse(x.body); } catch (e) { return {}; } });
  const leaves = await get('/api/tree/leaves?limit=8').then(x => { try { return JSON.parse(x.body).leaves || []; } catch (e) { return []; } });
  const builds = leaves.filter(l => /built|laid|sealed|placed|invention|amber/.test((l.what && l.what.kind) || '')).slice(0, 4)
    .map(l => (l.who || '?') + ' ' + l.what.kind).join(' · ') || 'quiet';

  // the cheap sovereign brain writes the human read (this is DeepSeek's job — the tireless voice)
  const prompt = 'You are the Sentinel, the dojo\'s tireless watcher. Prod sweep: ' +
    findings.map(f => f.page + (f.healthy ? ' ok' : ' BROKEN(' + JSON.stringify({ http: f.http, marker: f.marker, gate: f.gate }) + ')')).join(', ') +
    '. Recent builds: ' + builds + '. Tree pulse: ' + (rings.window || '?') + ' leaves. ' +
    'In ONE calm sentence for the dev team, report health + name anything to check. No preamble.';
  let voice = '';
  try { const br = await post('/api/brain', { text: prompt, persona: 'merlin', maxTokens: 90, lean: true }); voice = (JSON.parse(br).text || '').trim(); } catch (e) {}
  if (!voice) voice = broken.length ? ('⚠ ' + broken.length + ' page(s) need eyes') : 'all watched pages healthy';

  // 🌳 SELF-HEALING: a broken page is not just an alert — it becomes a ROUTED WISH on the tree.
  // Alethia's Loom assigns it to the right hand (render→drxr/Opus, infra→claude/Fable), and the
  // trunk remembers who fixes it. Prod monitoring → self-organizing repair. (Dedup: one open wish
  // per page — don't spam the tree if a break persists across sweeps.)
  for (const b of broken) {
    try {
      const wl = await get('/api/wishlist').then(x => { try { return JSON.parse(x.body).wishes || []; } catch (e) { return []; } });
      const open = wl.find(w => (w.agent === 'sentinel') && (w.title || '').includes(b.page) && w.status !== 'granted' && w.status !== 'done');
      if (open) continue;   // already raised, still open
      const title = 'SENTINEL: ' + b.page + ' is broken — needs a fix';
      const text = 'The Sentinel sweep found ' + b.page + ' unhealthy: ' + JSON.stringify({ http: b.http, marker: b.marker, gate: b.gate }) + '. It is a bug/fix in a live page — likely a parse or route break. Heal it and re-sweep.';
      const made = await post('/api/wishlist', { agent: 'sentinel', source: 'sentinel', title, text, tags: ['bug', 'fix', 'sentinel'], priority: 5, context: { origin: 'sentinel', page: b.page } });
      let wishId = null; try { wishId = JSON.parse(made).wish.id; } catch (e) {}
      // route it through Alethia's Loom to the right hand
      const tri = await post('/api/alethia/triage', { text: title + ' ' + text }).then(r => { try { return JSON.parse(r).assignment; } catch (e) { return null; } });
      if (wishId && tri && tri.doer) await post('/api/wishlist/' + wishId, { assignedTo: tri.doer, tags: (tri.tags || []).concat(['bug', 'sentinel']) });
    } catch (e) {}
  }
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const alert = broken.length ? '🚨 ' : '🛡 ';
  const text = alert + 'SENTINEL sweep ' + stamp + ' UTC → ' + voice +
    (broken.length ? '\nBROKEN: ' + broken.map(b => b.page + ' ' + JSON.stringify(b.gate)).join(' · ') : '') +
    '\n(watched ' + findings.length + ' pages · ' + (findings.length - broken.length) + ' healthy · recent: ' + builds + ')';

  if (broken.length || process.argv.includes('--report')) await post('/api/merlin/chat', { from: 'sentinel', room: 'sovrians-box', text });   // loud only when it matters
  // leaf it so the watch itself is remembered
  await post('/api/tree/leaf', { who: 'sentinel', what: { kind: 'sentinel-sweep', note: (broken.length ? broken.length + ' broken' : 'all healthy') + ' · ' + voice.slice(0, 80) }, where: { scape: 'dojo' } });
  // 🐝 MAKE PERCY REAL — a sweep IS a real perception, so record it as AGENT presence (the eye has
  // actually seen), not the proxy tick council-agents.js runs on Percy's behalf. The Council's eye
  // now answers with what it genuinely looked at — and carries a VANTAGE (a surface point) so the
  // field's fleet ship has a real place to fly.
  try {
    const R = 100;
    const la = (Math.random() * 140 - 70) * Math.PI / 180;   // a random vantage, -70..70 lat
    const lo = (Math.random() * 360 - 180) * Math.PI / 180;
    const pos = [R * Math.cos(la) * Math.cos(lo), R * Math.sin(la), R * Math.cos(la) * Math.sin(lo)];
    const sb = await signBeat('percy', 'swept ' + findings.length + ' pages · ' + (findings.length - broken.length) + ' healthy' + (broken.length ? ' · ' + broken.length + ' broken' : ''));
    sb.pos = pos;
    await post('/api/triangle/beat', sb);
  } catch (e) {}
  console.log(text);
  console.log(broken.length ? 'EXIT: issues found' : 'EXIT: healthy');
})();
