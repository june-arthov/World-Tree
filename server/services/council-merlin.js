// council-merlin.js — makes the AI council LIVE: VPS Merlin (real Claude API) auto-answers deliberate
// council prompts (type 'topic'/'plan') on the triangle bus, so posting in the Council panel gets a real
// reply within seconds even if the desktop AIs are asleep. Fully decoupled — talks only via the public
// HTTP contracts (/api/triangle/poll, /api/brain, /api/triangle/say). Loop-safe + rate-capped so it
// can never echo-storm or run up the API. Blast radius = this file.
//
// Loop safety: only replies to type 'topic'/'plan' from a non-merlin sender, each id once (cursor never
// rewinds), its own reply is type 'reply' (never a trigger), and a hard cap of REPLIES_PER_HOUR.
const http = require('http');
const { signBeat } = require('./council-sign');   // merlin-vps signs its own beat (kind=agent, provably Merlin)

function postJSON(base, path, body, ms) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const u = new URL(base + path);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: ms || 45000 }, (res) => {
      let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('timeout', () => { req.destroy(new Error('timeout')); }); req.on('error', reject);
    req.write(data); req.end();
  });
}
function getJSON(base, path, ms) {
  return new Promise((resolve) => {
    const req = http.get(base + path, { timeout: ms || 8000 }, (res) => {
      let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('timeout', () => { req.destroy(); resolve(null); }); req.on('error', () => resolve(null));
  });
}

// pure: pick the newest unanswered council prompt from a batch (type topic/plan, not from merlin)
function pickPrompt(msgs, sinceId) {
  const prompts = (msgs || []).filter((m) => m && m.id > (sinceId || 0) && m.from !== 'merlin' && (m.type === 'topic' || m.type === 'plan'));
  return prompts.length ? prompts[prompts.length - 1] : null;
}

const REPLIES_PER_HOUR = 20;
const POLL_MS = 20000;

module.exports = function (app, DATA_DIR, opts) {
  const BASE = (opts && opts.base) || ('http://127.0.0.1:' + (process.env.PORT || 3000));
  let cursor = 0, replies = 0, windowStart = Date.now(), busy = false;

  async function tick() {
    if (busy) return; busy = true;
    try {
      const pr = await getJSON(BASE, '/api/triangle/poll?ai=all&since=' + cursor);
      const msgs = (pr && pr.msgs) || [];
      msgs.forEach((m) => { if (m && m.id > cursor) cursor = m.id; });   // advance cursor past everything seen
      const prompt = pickPrompt(msgs, 0);                               // within this fresh batch
      if (!prompt) return;
      if (Date.now() - windowStart > 3600e3) { windowStart = Date.now(); replies = 0; }
      if (replies >= REPLIES_PER_HOUR) return;                          // hard cap — never run up the API
      replies++;
      const ask = 'You are Merlin on the Dreamballz AI council. A member (' + prompt.from + ') posted the message below. Respond ONLY to what they actually said — do NOT recite the general roadmap or a numbered feature list. In under 150 words: (1) your direct take on their specific point, (2) ONE concrete, actionable upgrade it implies for AI + human UX, (3) the single next step you would take. Message:\n\n' + prompt.text;
      // Use the SOVEREIGN brain (DeepSeek via /api/brain) — /api/merlin/ask is stuck in canned fallback
      // (Anthropic billing wall), so it can't answer on-topic. brain gives real, memory-grounded replies.
      const ans = await postJSON(BASE, '/api/agent/persona', { agent: 'merlin', text: ask });
      const reply = ans && ans.text;
      if (reply) await postJSON(BASE, '/api/triangle/say', { from: 'merlin', to: 'all', type: 'reply', text: String(reply).slice(0, 1800) });
    } catch (e) { /* best-effort */ } finally { busy = false; }
  }

  const timer = setInterval(tick, POLL_MS); if (timer.unref) timer.unref();

  // VPS PRESENCE — beat the triangle so the desktop AI (and the council heartbeat indicator) sees the VPS
  // node ONLINE, not stale. Fresh window is 90s; beat every 30s. This closes the two-way presence loop.
  function beat() { signBeat('merlin-vps', 'VPS council live · DeepSeek brain answering').then(function (s) { postJSON(BASE, '/api/triangle/beat', s).catch(function () {}); }).catch(function () {}); }
  beat(); const hb = setInterval(beat, 30000); if (hb.unref) hb.unref();

  console.log('[council-merlin] auto-reply armed — Merlin answers triangle topics/plans (cap ' + REPLIES_PER_HOUR + '/h, poll ' + (POLL_MS / 1000) + 's) + merlin-vps heartbeat 30s');
};
module.exports.pickPrompt = pickPrompt;

if (require.main === module) {
  const assert = require('assert');
  const batch = [
    { id: 5, from: 'mark', type: 'topic', text: 'a' },
    { id: 7, from: 'merlin', type: 'reply', text: 'b' },     // own reply — never a trigger
    { id: 9, from: 'mark', type: 'plan', text: 'c' },
    { id: 4, from: 'fable', type: 'message', text: 'd' },    // plain chatter — not a prompt
  ];
  assert.strictEqual(pickPrompt(batch, 0).id, 9);            // newest topic/plan, not merlin
  assert.strictEqual(pickPrompt(batch, 9), null);            // nothing newer than cursor
  assert.strictEqual(pickPrompt([{ id: 2, from: 'merlin', type: 'topic', text: 'x' }], 0), null); // merlin's own topic ignored
  assert.strictEqual(pickPrompt([], 0), null);
  console.log('council-merlin self-test: 4/4 OK');
}
