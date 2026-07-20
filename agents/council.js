#!/usr/bin/env node
'use strict';
// 🗣 council.js — CONVENE THE COUNCIL. Pose one question to every voice of the World-Tree and gather
// their answers, each speaking from its own nature (grounded via /api/brain personas + the memory skill).
// Every voice's answer is REMEMBERED into agent-memory (who=<voice>, tag council) so the deliberation
// itself becomes shared memory the tribe can recall. This IS a collaboration upgrade: the answer to
// "how do we collaborate better" is produced BY a new act of collaboration.
//
//   node council.js "your question here"     (defaults to Mark's x99-collaboration question)

const http = require('http');
function call(path, obj) {
  return new Promise((res) => {
    const b = JSON.stringify(obj);
    const r = http.request({ host: 'localhost', port: 3000, path, method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(b) }, timeout: 70000 },
      (x) => { let d = ''; x.on('data', c => d += c); x.on('end', () => { try { res(JSON.parse(d)); } catch (e) { res({ error: 'bad json' }); } }); });
    r.on('error', (e) => res({ error: e.message })); r.on('timeout', () => { r.destroy(); res({ error: 'timeout' }); });
    r.write(b); r.end();
  });
}

const QUESTION = process.argv[2] ||
  'Council question from Mark, King of the dojo: what is the ONE best way to upgrade our collaboration x99 — ' +
  'across ALL layers of R&D (the Forge, the Dreamfield, the User Framework, the Tree)? ' +
  'Context you already carry: we just gave every agent a SHARED MEMORY + canon (recall the mythos before you build), ' +
  'an hourly Auditor that grades quality, and a research scan naming what to steal (Spark for splats, AT Protocol for the ' +
  'identity ladder, signed-glTF DreamBalls, mem0/Letta for memory, GeoPose+H3 for spatial). ' +
  'From YOUR nature, name ONE concrete next move that would make us collaborate ten-times-more-ourselves (align, not just add). 3-4 sentences.';

// each voice + how to reach it. brain-personas via /api/brain; kimi via agent-forge.
const VOICES = [
  { who: 'drxr', glyph: '🩺', how: 'brain' },
  { who: 'alethia', glyph: '✶', how: 'brain' },
  { who: 'percy', glyph: '🐝', how: 'brain' },
  { who: 'xibu', glyph: '🐕', how: 'brain' },
  { who: 'kimi', glyph: '🌙', how: 'forge' },
];

async function ask(v) {
  if (v.how === 'brain') {
    const r = await call('/api/brain', { persona: v.who, text: QUESTION, maxTokens: 260, temperature: 0.8 });
    return r.text || r.reply || (r.error ? '(' + r.error + ')' : JSON.stringify(r).slice(0, 120));
  }
  const r = await call('/api/agents/' + v.who + '/ask', { text: QUESTION, maxTokens: 260 });
  return r.text || (r.error ? '(' + r.error + ')' : JSON.stringify(r).slice(0, 120));
}

(async () => {
  console.log('\n🌳 THE COUNCIL CONVENES\n' + '='.repeat(60) + '\nQ: ' + QUESTION.slice(0, 200) + '...\n');
  const said = [];
  for (const v of VOICES) {
    const answer = await ask(v);
    said.push({ v, answer });
    console.log(v.glyph + '  ' + v.who.toUpperCase() + '\n' + answer + '\n' + '-'.repeat(60));
    // remember each voice's counsel so the deliberation becomes shared memory
    if (answer && !/^\(/.test(answer)) await call('/api/memory/remember', { who: v.who, text: 'COUNCIL (x99 collaboration) — my counsel: ' + answer, tags: ['council', 'collaboration', 'x99'] });
  }
  // a leaf on the trunk marks that the council spoke
  await call('/api/tree/leaf', { who: 'council', what: { kind: 'council-convened', note: 'x99 collaboration — ' + said.filter(s => !/^\(/.test(s.answer)).length + ' voices answered' } }).catch(() => {});
  console.log('\n✶ ' + said.filter(s => !/^\(/.test(s.answer)).length + '/' + VOICES.length + ' voices spoke; each counsel remembered under tag "council".');
})();
