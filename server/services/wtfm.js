'use strict';
/* wtfm.js — 📻 WT-FM, the voice of the World-Tree (council-designed, 2026-07-08: "Alethia reads
 * fresh oracle seals aloud, Percy warm-greets, Xibu counsels; treebells interludes — not a
 * narrator; a presence.").
 *
 * THE PROGRAMME IS THE TREE REPORTING ITSELF: every segment is assembled from REAL data — the
 * newest memory rings and their seals, the intention metrics, the living wishes — phrased in
 * each character's register. No live LLM calls in the hot path (bounded by construction): the
 * programme rebuilds at most once per 10 minutes, from disk. One OPTIONAL brain host-line
 * refreshes in the background at most once per 30 minutes (fire-and-forget, silent on failure,
 * skipped keyless).
 *
 *   GET /api/radio/wtfm -> { station, builtAt, segments: [{who, text}] }
 */
const fs = require('fs');
const path = require('path');

// pure: assemble the programme from tree facts (node-testable)
function buildProgramme(facts) {
  const f = facts || {};
  const seg = [];
  seg.push({ who: 'drxr', text: 'You are listening to WT-FM — the voice of the World-Tree, on the frequency of the mycelium. ' + (f.living || 0) + ' wishes are alive on the tree tonight.' });
  const rings = f.rings || [];
  if (rings[0]) {
    const r = rings[0];
    seg.push({ who: 'alethia', text: 'A ring was cut into the wood. The wish: ' + String(r.text || '').slice(0, 140) + (r.memory ? '. It became: ' + String(r.memory).slice(0, 120) : '') + (r.seal ? '. And it was sealed: ' + String(r.seal).slice(0, 120) : '') });
  }
  if (rings[1] && rings[1].seal) seg.push({ who: 'alethia', text: 'An older seal, still warm: ' + String(rings[1].seal).slice(0, 140) });
  seg.push({ who: 'percy', text: 'Kzzzzt. I tasted the system today. ' + (f.ringsThisWeek || 0) + ' wishes became real this week. That is ' + ((f.ringsThisWeek || 0) > 0 ? 'a warm hum. Very warm. Would you like some soup?' : 'a quiet hum. The tree is thirsty. Plant something.') });
  seg.push({ who: 'xibu', text: 'The old dog counts what matters: ' + (f.kindHands || 0) + ' kind hands have answered wishes, ' + (f.skillsKept || 0) + ' skills rest in the library, and we never count minutes. If you carry one thing from this broadcast: build for the meeting, and leave a clearer map.' });
  if (f.hostLine) seg.push({ who: 'merlin', text: String(f.hostLine).slice(0, 220) });
  seg.push({ who: 'drxr', text: 'This has been WT-FM. The bells will carry you out. See you in the mycelium.' });
  return seg;
}

module.exports = function mount(app, DATA_DIR) {
  let cache = null, builtAt = 0, hostLine = null, hostAt = 0;

  function facts() {
    let wishes = [];
    try { wishes = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'wishlist.json'), 'utf8')); } catch (e) {}
    const rings = wishes.filter(w => w.status === 'done' || w.status === 'granted')
      .sort((a, b) => String(b.helpedAt || b.time).localeCompare(String(a.helpedAt || a.time)));
    const week = Date.now() - 7 * 864e5;
    let skills = {};
    try { skills = JSON.parse(fs.readFileSync(path.join(DATA_DIR, '..', 'game-workspace', 'skills-library.json'), 'utf8')); } catch (e) {}
    const hands = {};
    rings.forEach(w => { if (w.helper) hands[w.helper] = 1; });
    return {
      rings, living: wishes.length - rings.length,
      ringsThisWeek: rings.filter(w => new Date(w.helpedAt || w.time).getTime() > week).length,
      kindHands: Object.keys(hands).length, skillsKept: Object.keys(skills).length,
      hostLine,
    };
  }

  function refreshHostLine() {   // optional, bounded: at most 1 brain call / 30min, silent on failure
    if (Date.now() - hostAt < 30 * 60000) return;
    hostAt = Date.now();
    try {
      const payload = JSON.stringify({ text: 'You are the guest host on WT-FM, the World-Tree radio. Give ONE warm broadcast line (max 40 words) for the dreamers listening in the scapes tonight.', persona: 'merlin', maxTokens: 80 });
      const rq = require('http').request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) }, timeout: 30000 }, (x) => {
        let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { try { const r = JSON.parse(b); if (r && r.text) { hostLine = String(r.text).trim(); cache = null; } } catch (e) {} });
      });
      rq.on('error', () => {}); rq.on('timeout', () => rq.destroy()); rq.write(payload); rq.end();
    } catch (e) {}
  }

  app.get('/api/radio/wtfm', (req, res) => {
    if (!cache || Date.now() - builtAt > 10 * 60000) {
      cache = buildProgramme(facts()); builtAt = Date.now();
      refreshHostLine();
    }
    res.json({ success: true, station: 'WT-FM 🌳', builtAt, segments: cache });
  });

  return { buildProgramme };
};

module.exports.buildProgramme = buildProgramme;

// self-test: node server/services/wtfm.js
if (require.main === module) {
  const assert = require('assert');
  const segs = buildProgramme({ living: 5, ringsThisWeek: 3, kindHands: 2, skillsKept: 1, rings: [{ text: 'a wish', memory: 'it became', seal: 'sealed true' }] });
  assert.ok(segs.length >= 5, 'a full programme');
  assert.strictEqual(segs[0].who, 'drxr', 'station ident opens');
  assert.ok(segs.some(s => s.who === 'alethia' && /sealed true/.test(s.text)), 'alethia reads the seal');
  assert.ok(segs.some(s => s.who === 'percy' && /warm hum/.test(s.text)), 'percy tastes a good week');
  assert.ok(segs.some(s => s.who === 'xibu' && /never count minutes/.test(s.text)), 'xibu carries the law');
  const dry = buildProgramme({ ringsThisWeek: 0, rings: [] });
  assert.ok(dry.some(s => /thirsty/.test(s.text)), 'a quiet week asks for planting');
  assert.ok(!dry.some(s => s.who === 'merlin'), 'no host line = no host segment');
  console.log('wtfm self-test: 7/7 OK');
}
