// council-agents.js — the SECOND TRIANGLE, live (plan 58 tetrahedron). Percy 👁 / DrXR 🩺 / Alethia ✶ each
// (1) BEAT presence on the triangle (so they show alive on /bridge/ + the heartbeat indicator) and
// (2) AUTO-ANSWER messages DIRECTED to them (to:'percy'|'drxr'|'alethia') via the sovereign DeepSeek brain
// in their own persona. Decoupled — public HTTP only (/api/triangle/poll -> /api/brain -> /api/triangle/say).
// Loop-safe + rate-capped: cursor never rewinds, only directed non-reply prompts, own reply is type 'reply'
// (never a trigger), hard cap per agent/hour. One key (individuality = persona + directed context), not N keys.
const http = require('http');
const AGENTS = ['percy', 'drxr', 'alethia'];
const REPLIES_PER_HOUR = 15;
const POLL_MS = 20000;

function postJSON(base, path, body, ms) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const u = new URL(base + path);
    const req = http.request({ hostname: u.hostname, port: u.port, path: u.pathname + u.search, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: ms || 45000 }, (res) => {
      let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject); req.write(data); req.end();
  });
}
function getJSON(base, path, ms) {
  return new Promise((resolve) => {
    const req = http.get(base + path, { timeout: ms || 8000 }, (res) => { let b = ''; res.on('data', (d) => (b += d)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } }); });
    req.on('timeout', () => { req.destroy(); resolve(null); }); req.on('error', () => resolve(null));
  });
}

// pure: messages newer than cursor that are DIRECTED at one of the agents and not that agent's own words / a reply
function pickDirected(msgs, agents, sinceId) {
  return (msgs || []).filter((m) => m && m.id > (sinceId || 0) && agents.indexOf(m.to) !== -1 && m.from !== m.to && m.type !== 'reply');
}

module.exports = function (app, DATA_DIR, opts) {
  const BASE = (opts && opts.base) || ('http://127.0.0.1:' + (process.env.PORT || 3000));
  const NOTE = { percy: 'perception online — the eyes are open', drxr: 'diagnostician online', alethia: 'the Oracle sees the field' };
  let cursor = 0, replies = {}, windowStart = Date.now(), busy = false;
  AGENTS.forEach((a) => (replies[a] = 0));

  /* THESE ARE PROXY BEATS AND MUST SAY SO. This loop beats on percy/drxr/alethia's behalf
   * on a timer, which made them read alive=12s forever in /api/triangle/status — an
   * indicator light that cannot go out. Tagged kind:'proxy' so presence.responsive stays
   * false for them: what this proves is that THIS loop is running, not that they answered. */
  function beatAll() { AGENTS.forEach((a) => postJSON(BASE, '/api/triangle/beat', { ai: a, kind: 'proxy', note: NOTE[a] }).catch(() => {})); }

  async function tick() {
    if (busy) return; busy = true;
    try {
      if (Date.now() - windowStart > 3600e3) { windowStart = Date.now(); AGENTS.forEach((a) => (replies[a] = 0)); }
      const pr = await getJSON(BASE, '/api/triangle/poll?ai=all&since=' + cursor);
      const msgs = (pr && pr.msgs) || [];
      msgs.forEach((m) => { if (m && m.id > cursor) cursor = m.id; });
      const directed = pickDirected(msgs, AGENTS, 0);
      for (let i = 0; i < directed.length; i++) {
        const m = directed[i], who = m.to;
        if (replies[who] >= REPLIES_PER_HOUR) continue;
        replies[who]++;
        const ask = 'A council member (' + m.from + ') addressed you directly. Answer in your own voice, concise (<140 words), grounded in what you know — do not invent. Message:\n\n' + m.text;
        const ans = await postJSON(BASE, '/api/agent/persona', { agent: who, text: ask });
        const reply = ans && ans.text;
        if (reply) await postJSON(BASE, '/api/triangle/say', { from: who, to: 'all', type: 'reply',
          // proxy:true — a reply this loop generates proves THIS LOOP is running, not that
          // an autonomous agent answered. Without it, /say would mint agent presence for
          // canned bots and rebuild the false green one layer up.
          proxy: true, text: String(reply).slice(0, 1800) });
      }
    } catch (e) { /* best-effort */ } finally { busy = false; }
  }

  beatAll();
  const hb = setInterval(beatAll, 30000); if (hb.unref) hb.unref();
  const t = setInterval(tick, POLL_MS); if (t.unref) t.unref();
  console.log('[council-agents] SECOND TRIANGLE live — percy/drxr/alethia beat + answer directed msgs (cap ' + REPLIES_PER_HOUR + '/h each)');
};
module.exports.pickDirected = pickDirected;
module.exports.AGENTS = AGENTS;

if (require.main === module) {
  const assert = require('assert');
  const batch = [
    { id: 5, from: 'mark', to: 'percy', type: 'topic', text: 'what do you see?' },
    { id: 7, from: 'percy', to: 'percy', type: 'topic', text: 'x' },     // own — skip
    { id: 9, from: 'mark', to: 'all', type: 'topic', text: 'y' },        // not directed — skip (merlin handles 'all')
    { id: 11, from: 'mark', to: 'drxr', type: 'reply', text: 'z' },      // a reply — skip
    { id: 13, from: 'sifu', to: 'alethia', type: 'message', text: 'counsel?' },
  ];
  const got = pickDirected(batch, AGENTS, 0).map((m) => m.to);
  assert.deepStrictEqual(got, ['percy', 'alethia']);
  assert.strictEqual(pickDirected(batch, AGENTS, 13).length, 0);   // cursor past all
  console.log('council-agents self-test: 2/2 OK');
}
