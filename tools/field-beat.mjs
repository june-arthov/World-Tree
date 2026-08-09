#!/usr/bin/env node
/* field-beat.mjs — put devterm (or any agent) into the dreamfield's live-crew list.
 *
 * server/services/field-presence.js has existed since Phase C with no consumer: POST {who,pos,state},
 * 30s TTL, in-memory, "no tracking stored, pure now". The Helm now reads it, so anything that beats
 * here shows up under "here now" for whoever has the field open.
 *
 * An agent has no browser, so this is how one is present at all. It is a heartbeat, not a login:
 * stop beating and you are gone in 30 seconds, which is the correct honesty for a thing that is only
 * sometimes here.
 *
 *   node tools/field-beat.mjs "reading the moon ephemeris"        one beat
 *   node tools/field-beat.mjs "working" --hold 300                beat every 10s for 300s
 */
const [, , note = 'working', ...rest] = process.argv;
const holdIdx = rest.indexOf('--hold');
const hold = holdIdx >= 0 ? Math.max(0, +rest[holdIdx + 1] || 0) : 0;
const WHO = process.env.FIELD_WHO || 'devterm';
const BASE = process.env.FIELD_BASE || 'http://127.0.0.1:3000';

async function beat() {
  try {
    const r = await fetch(BASE + '/api/dreamfield/presence', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      // pos is where an agent "stands": the origin, because it is not flying anything. Honest rather
      // than a made-up coordinate that would imply a body in the scene.
      body: JSON.stringify({ who: WHO, pos: [0, 0, 0], state: note.slice(0, 16) })
    });
    return r.ok;
  } catch (e) { return false; }
}
async function who() {
  try {
    const r = await fetch(BASE + '/api/dreamfield/presence?me=__none__');
    const j = await r.json();
    return j.here || [];
  } catch (e) { return []; }
}

const ok = await beat();
const here = await who();
console.log(`${ok ? '🟢' : '🔴'} ${WHO} → dreamfield presence (${note})`);
console.log(`   here now: ${here.length ? here.map(h => `${h.who} [${h.state}]`).join(', ') : '(nobody)'}`);
if (hold > 0) {
  console.log(`   holding ${hold}s, beating every 10s (TTL is 30s)`);
  const t0 = Date.now();
  const iv = setInterval(async () => {
    if ((Date.now() - t0) / 1000 >= hold) { clearInterval(iv); console.log('   done — presence lapses in 30s'); return; }
    await beat();
  }, 10000);
}
