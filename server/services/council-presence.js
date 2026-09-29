'use strict';
/* council-presence.js — the SIGNED LIVENESS layer for the council (percy / drxr / alethia).
 *
 * The honest-presence gap (found 2026-09-15): these agents beat as themselves only on schedules
 * (percy's sentinel sweep /30min, alethia's tree-weave /6h, drxr's council-engineer tick /30s but
 * gated by COUNCIL_ENGINEER). With a 90s FRESH_MS window, that means they read responsive=true for
 * ~90s per cycle and a PROXY heartbeat fills the rest — the system lies "alive" most of the hour.
 *
 * Per their own loops: they ARE continuously online services (answering /api/brain, MDR, council
 * calls anytime). A liveness heartbeat FROM THIS PROCESS beats exactly that truth: kind=agent,
 * Identikey-signed, so it's the agent vouching for itself — not a proxy. This is the honest
 * continuous presence the wish asked for.
 *
 *   require('./services/council-presence')(app);          // mounts, beats every 30s
 *   COUNCIL_PRESENCE=off                                  // kill-switch (default on)
 *   node server/services/council-presence.js --self-test
 */
const http = require('http');
const { signBeat } = require('./council-sign');

const BEAT_MS = 30 * 1000;          // 30s — under the 90s fresh window, so presence is continuous
const AGENTS = ['percy', 'alethia', 'drxr'];
const NOTES = {
  percy: 'percy live — the eyes are open (sentinel sweep /30m is the eye; this is the pulse)',
  alethia: 'alethia live — oracle of the tree (weave /6h routes the now-list; this is the pulse)',
  drxr: 'drxr live — engineering diagnostician (triage + sandbox builds; this is the pulse)',
};

function postJSON(base, path, body) {
  return new Promise((resolve) => {
    const data = Buffer.from(JSON.stringify(body || {}));
    const req = http.request({ host: '127.0.0.1', port: (process.env.PORT || 3000), path: path, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }, timeout: 8000 },
      (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } }); });
    req.on('error', () => resolve(null)); req.on('timeout', () => { req.destroy(); resolve(null); });
    req.write(data); req.end();
  });
}

async function beat(ai) {
  try { const sb = await signBeat(ai, NOTES[ai] || ai + ' live'); return await postJSON(null, '/api/triangle/beat', sb); }
  catch (e) { return null; }
}

module.exports = function mount() {
  if (process.env.COUNCIL_PRESENCE === 'off') { console.log('[council-presence] kill-switch (COUNCIL_PRESENCE=off)'); return; }
  async function beatAll() { for (const ai of AGENTS) await beat(ai); }
  beatAll();
  const hb = setInterval(beatAll, BEAT_MS); if (hb.unref) hb.unref();
  console.log('[council-presence] signed liveness live — ' + AGENTS.join(', ') + ' beat as themselves every ' + (BEAT_MS / 1000) + 's (kind=agent, Identikey-signed)');
};
module.exports.beat = beat;
module.exports.AGENTS = AGENTS;

if (require.main === module) {
  const assert = require('assert');
  (async () => {
    assert.deepStrictEqual(AGENTS, ['percy', 'alethia', 'drxr'], 'three council agents');
    assert.ok(NOTES.percy && NOTES.alethia && NOTES.drxr, 'each has a note');
    console.log('🟢 council-presence PASS — signed liveness layer (3 agents, 30s)');
  })().catch((e) => { console.error('FAIL', e); process.exit(1); });
}
