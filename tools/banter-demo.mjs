// banter-demo.mjs — run ONE live banter round through /api/brain and print the exchange.
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Banter = require('../public/dreamfield1/dreamfield1-banter.js');

const trigger = process.argv[2] || 'a scout named 7c6fc5be just went silent near the Earth, and the forge has a glowing seat where none should be';
let prev = null;
console.log('TRIGGER: ' + trigger + '\n');
for (const speaker of Banter.ORDER) {
  const p = Banter.PERSONAS[speaker];
  const prompt = Banter.reflectPrompt(speaker, prev, trigger);
  let line = '…';
  try {
    const res = await fetch('http://127.0.0.1:3000/api/brain', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text: prompt, persona: speaker, maxTokens: 120 }) });
    const j = await res.json();
    if (j && j.text) line = j.text;
  } catch (e) { line = '… (brain unreachable)'; }
  console.log(p.glyph + ' ' + speaker + ' (' + p.role + '): ' + line);
  prev = Banter.bubble(speaker, line);
}
