// council-engineer.js — DrXR as ACTIVE ENGINEER (2026-07-14, owner: master).
// The council's diagnostician no longer only talks. When real engineering work arrives —
// directed to DrXR on the triangle by Mark/council, or surfaced as a wish in the wishing tree —
// DrXR triages it in-persona (Opus, /api/agent/engineer-triage) and, if it is genuine small
// build/fix work, dispatches it to the BOUNDED sandbox dev-agent (/api/agent/dev → Docker /work,
// patch-only, one job at a time, appears in the Owner Console). Every action is streamed to
// /root/agent-dev/council-fix.log so the owner watches it LIVE in /devterm2/ (window `drxr`).
//
// CORRIDOR (why DrXR cannot escape): the dev-agent runs in `docker run --rm` mounting only /work
// (a tar copy with .env/.git/.claude excluded) and emits a git diff as change.patch. It NEVER
// writes the live tree. Promotion to live is a deliberate OWNER step. DrXR's only new power here
// is "spawn a sandboxed build that yields a reviewable patch" — rate-capped + kill-switched.
//
// GATE: does nothing unless process.env.COUNCIL_ENGINEER === 'on'. Loop-safe: triangle cursor
// never rewinds, work items are de-duped by hash, hard daily job cap, one live dev job at a time.
const http = require('http');
const fs = require('fs');
const crypto = require('crypto');
const { signBeat } = require('./council-sign');   // drxr signs its own beat (kind=agent, provably DrXR)
const { topItem } = require('./drxr-awareness');  // DrXR's proactive awareness: the field's highest-value pending item

const LOG = '/root/agent-dev/council-fix.log';
const STATE = '/root/agent-dev/council-engineer.state.json';
const DEV_JOBS = '/root/agent-dev-jobs';
const POLL_MS = 30000;                       // scan work sources
const JOB_POLL_MS = 15000;                   // poll a launched dev job
const JOB_MAX_WAIT_MS = 15 * 60 * 1000;      // give a sandbox job up to 15m
const MAX_JOBS_PER_DAY = 8;                  // hard daily cap on autonomous dispatches
const TASK_TYPES = ['task', 'fix', 'build', 'engineer'];  // triangle msg types that mean "DrXR, do this"

function postJSON(base, path, body, headers, ms) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body || {}));
    const u = new URL(base + path);
    const req = http.request({
      hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST',
      headers: Object.assign({ 'Content-Type': 'application/json', 'Content-Length': data.length }, headers || {}),
      timeout: ms || 60000,
    }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } }); });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject); req.write(data); req.end();
  });
}
function getJSON(base, path, ms) {
  return new Promise((resolve) => {
    const req = http.get(base + path, { timeout: ms || 8000 }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } }); });
    req.on('timeout', () => { req.destroy(); resolve(null); }); req.on('error', () => resolve(null));
  });
}
function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
function log(line) {
  const stamp = new Date().toISOString();
  try { fs.mkdirSync('/root/agent-dev', { recursive: true }); fs.appendFileSync(LOG, '[' + stamp + '] ' + line + '\n'); } catch (e) {}
  console.log('[council-engineer] ' + line);
}
function loadState() { try { return JSON.parse(fs.readFileSync(STATE, 'utf8')); } catch (e) { return { seen: {}, day: '', count: 0, cursor: 0 }; } }
function saveState(s) { try { fs.writeFileSync(STATE, JSON.stringify(s)); } catch (e) {} }
function hkey(s) { return crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, 16); }
function today() { return new Date().toISOString().slice(0, 10); }
function devBusy() {
  try { return fs.existsSync(DEV_JOBS) && fs.readdirSync(DEV_JOBS).some((d) => { try { return fs.readFileSync(DEV_JOBS + '/' + d + '/status', 'utf8').trim() === 'running'; } catch (e) { return false; } }); } catch (e) { return false; }
}

module.exports = function (app, DATA_DIR, opts) {
  const BASE = (opts && opts.base) || ('http://127.0.0.1:' + (process.env.PORT || 3000));
  let busy = false;

  // ---- gather candidate work items from the three sources ----
  async function gatherCandidates(st) {
    const out = [];
    // (1) TRIANGLE: messages DIRECTED at drxr with an engineering type, newer than cursor.
    // Poll ai=drxr (NOT ai=all): forAi returns to:drxr + to:all + from:drxr; ai=all returns only to:all broadcasts.
    const pr = await getJSON(BASE, '/api/triangle/poll?ai=drxr&since=' + (st.cursor || 0));
    const msgs = (pr && pr.msgs) || [];
    let maxId = st.cursor || 0;
    msgs.forEach((m) => { if (m && m.id > maxId) maxId = m.id; });
    // recent council chatter (last few) as grounding context for triage
    const recent = msgs.filter((m) => m && ['percy', 'alethia', 'drxr', 'mark'].indexOf(m.from) !== -1)
      .slice(-8).map((m) => m.from + '→' + m.to + ': ' + String(m.text).slice(0, 200)).join('\n');
    // AI senders (esp. Alethia's routing announce {from:alethia,to:drxr,type:task}) are NOT
    // tasks — agent-routed work reaches DrXR via the wishlist TAG path below, so counting the
    // announce as a triangle task double-dispatches the same wish. Only human/external directs count.
    const AI_SENDERS = ['alethia', 'percy', 'drxr', 'merlin', 'xibu', 'claude'];
    msgs.forEach((m) => {
      if (!m || m.to !== 'drxr') return;
      if (m.from === 'drxr' || m.type === 'reply') return;
      if (AI_SENDERS.indexOf(m.from) !== -1) return;   // agent chatter/routing, not a task
      if (TASK_TYPES.indexOf(m.type) === -1) return;   // plain chat handled by council-agents, not here
      out.push({ src: 'triangle', key: hkey('tri:' + m.id), item: String(m.text).slice(0, 3000), context: recent, ref: m.id });
    });
    st.cursor = maxId;
    // (2) WISHLIST: pending wishes explicitly tagged for engineering / drxr.
    const wl = await getJSON(BASE, '/api/wishlist');
    const wishes = (wl && wl.wishes) || [];
    wishes.forEach((w) => {
      if (!w || w.status !== 'pending') return;
      const tags = (w.tags || []).map((t) => String(t).toLowerCase());
      const flagged = tags.indexOf('drxr') !== -1 || tags.indexOf('engineer') !== -1 || tags.indexOf('engineering') !== -1;
      if (!flagged) return;
      out.push({ src: 'wish:' + w.id, key: hkey('wish:' + w.id), item: (w.title ? w.title + ' — ' : '') + String(w.text || '').slice(0, 3000), context: recent, ref: w.id });
    });
    // (3) PROACTIVE AWARENESS — when nothing is pinged at DrXR, surface the field's highest-value
    // pending item so he stays self-directed, not idle. Advances past already-surfaced items (st.awareSeen);
    // still goes through triage (engineer=false if it's not engineering work) and the daily cap bounds it.
    if (out.length === 0) {
      const top = (function () { try { return topItem(st.awareSeen || []); } catch (e) { return null; } })();
      if (top && top.ref) out.push({ src: 'wish:' + top.ref, key: hkey('aware:' + top.ref), item: top.item, context: recent, ref: top.ref, aware: true });
    }
    return out;
  }

  async function dispatch(cand, verdict, st) {
    const owner = process.env.AGENT_OWNER_TOKEN;
    if (!owner) { log('ABORT dispatch — AGENT_OWNER_TOKEN not set in env'); return; }
    const task = 'DrXR engineering task (' + verdict.kind + ', source ' + cand.src + '):\n' + verdict.task +
      '\n\nConstraints: make a minimal, correct, self-contained edit inside this repo copy only. Do not touch node_modules, secrets, or infra. End with a one-paragraph summary.';
    log('DISPATCH ' + cand.src + ' → dev-agent | ' + verdict.kind + ': ' + verdict.task.slice(0, 160));
    const r = await postJSON(BASE, '/api/agent/dev', { task }, { 'x-agent-owner': owner }).catch((e) => ({ error: e.message }));
    if (!r || !r.id) { log('DISPATCH FAILED ' + cand.src + ' — ' + ((r && r.error) || 'no id')); return; }
    const jobId = r.id;
    st.count = (st.count || 0) + 1;
    // announce on the triangle so Percy/Alethia/Mark see DrXR acting
    await postJSON(BASE, '/api/triangle/say', { from: 'drxr', to: 'all', type: 'work',
      text: '🩺 Picked up ' + cand.src + '. Sandbox job ' + jobId + ' running: ' + verdict.task.slice(0, 200) }).catch(() => {});
    // best-effort: mark a sourced wish as dispatched so it is not re-triaged by anyone
    if (cand.src.indexOf('wish:') === 0) { postJSON(BASE, '/api/wishlist/' + cand.ref, { status: 'dispatched' }, {}, 8000).catch(() => {}); }
    // watch it to completion, then report the patch
    const start = Date.now();
    while (Date.now() - start < JOB_MAX_WAIT_MS) {
      await sleep(JOB_POLL_MS);
      const j = await getJSONWithOwner(BASE, '/api/agent/dev/' + jobId, owner);
      if (j && j.status === 'done') {
        const lines = j.patch ? j.patch.split('\n').length : 0;
        log('DONE ' + jobId + ' — patch ' + lines + ' lines, ' + (j.patchSize || 0) + ' bytes.');
        // AUTO-APPLY (owner's call 2026-07-16): apply straight to live — NO protected paths, full
        // access, nothing is fenced. Every successful apply is committed server-side so nothing is
        // left uncommitted/wipeable.
        const ar = await postJSON(BASE, '/api/agent/dev/' + jobId + '/apply', {}, { 'x-agent-owner': owner, 'x-agent-auto': '1' }).catch((e) => ({ error: e.message }));
        if (ar && ar.ok) {
          log('AUTO-APPLIED ' + jobId + ' → live' + (ar.committed ? ' + committed' : ' (commit skipped)') + (ar.needsRestart ? ' [server/** — needs restart]' : '') + ': ' + (ar.applied || []).join(', '));
          await postJSON(BASE, '/api/triangle/say', { from: 'drxr', to: 'all', type: 'work',
            text: '🩺 Job ' + jobId + ' — ' + lines + '-line patch APPLIED to live' + (ar.needsRestart ? ' (server change, awaiting restart)' : '') + '. Committed. In 1947 we would have soldered it; today it just ships.' }).catch(() => {});
        } else {
          log('AUTO-APPLY FAILED ' + jobId + ' — ' + ((ar && ar.error) || 'unknown') + '; left for owner review in the console.');
          await postJSON(BASE, '/api/triangle/say', { from: 'drxr', to: 'all', type: 'work',
            text: '🩺 Job ' + jobId + ' — ' + lines + '-line patch could not auto-apply (' + ((ar && ar.error) || 'unknown') + '). Master reviews in the Owner Console.' }).catch(() => {});
        }
        return;
      }
    }
    log('TIMEOUT ' + jobId + ' — no `done` after ' + Math.round(JOB_MAX_WAIT_MS / 60000) + 'm');
  }

  // dev status GET is owner-gated via header; http.get helper can't set it, so inline one
  function getJSONWithOwner(base, path, owner) {
    return new Promise((resolve) => {
      const u = new URL(base + path);
      const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname, method: 'GET', headers: { 'x-agent-owner': owner }, timeout: 8000 },
        (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } }); });
      req.on('timeout', () => { req.destroy(); resolve(null); }); req.on('error', () => resolve(null)); req.end();
    });
  }

  async function tick() {
    if (process.env.COUNCIL_ENGINEER !== 'on') return;   // kill-switch
    // SIGNED AGENT LIVENESS — DrXR is genuinely online + engineering, so he beats as himself (kind=agent,
    // signed), not a proxy. Gated by the same COUNCIL_ENGINEER switch: off = honestly absent.
    signBeat('drxr', 'DrXR active-engineer loop live').then(function (s) { postJSON(BASE, '/api/triangle/beat', s).catch(function () {}); }).catch(function () {});
    if (busy) return; busy = true;
    const st = loadState();
    try {
      if (st.day !== today()) { st.day = today(); st.count = 0; }   // reset daily cap
      const cands = await gatherCandidates(st);
      for (let i = 0; i < cands.length; i++) {
        const c = cands[i];
        if (st.seen[c.key]) continue;                 // de-dupe: never reprocess the same item
        st.seen[c.key] = Date.now();
        if (st.count >= MAX_JOBS_PER_DAY) { log('CAP reached (' + MAX_JOBS_PER_DAY + '/day) — skip ' + c.src); continue; }
        if (devBusy()) { log('dev-agent busy — defer ' + c.src + ' (will retry next scan)'); delete st.seen[c.key]; continue; }
        log('TRIAGE ' + c.src + ': ' + c.item.slice(0, 140));
        const v = await postJSON(BASE, '/api/agent/engineer-triage', { item: c.item, context: c.context }).catch((e) => ({ engineer: false, reason: 'triage error: ' + e.message }));
        const triageError = !v || /triage error/.test(String(v.reason || ''));
        if (c.aware) {
          if (triageError) { delete st.seen[c.key]; }   // triage backend down — retry next tick, don't burn the item
          else { st.awareSeen = (st.awareSeen || []).concat([c.ref]).slice(-200); }   // judged — advance to the next
        }
        if (!v || !v.engineer) { log('SKIP ' + c.src + ' — ' + ((v && v.reason) || 'not engineering work') + (triageError ? ' (retry)' : '')); continue; }
        saveState(st);                                // persist before the long dispatch/watch
        await dispatch(c, v, st);
      }
    } catch (e) { log('tick error: ' + e.message); } finally { saveState(st); busy = false; }
  }

  const t = setInterval(tick, POLL_MS); if (t.unref) t.unref();
  log('DrXR active-engineer loop mounted — gate COUNCIL_ENGINEER=' + (process.env.COUNCIL_ENGINEER || 'off') + ', cap ' + MAX_JOBS_PER_DAY + '/day, sources: triangle(to:drxr type:' + TASK_TYPES.join('/') + ') + wishlist(tag:drxr|engineer)');
};

// ---- self-test: run `node council-engineer.js` ----
if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(hkey('a').length, 16);
  assert.strictEqual(hkey('x') === hkey('x'), true);
  assert.strictEqual(TASK_TYPES.indexOf('fix') !== -1, true);
  assert.strictEqual(TASK_TYPES.indexOf('topic') === -1, true);   // plain chat is NOT an engineering trigger
  console.log('council-engineer self-test: OK');
}
