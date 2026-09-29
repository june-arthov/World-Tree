#!/usr/bin/env node
/* council-digest.mjs — the Council reports to the team.
 *
 * Runs the Council's survey (reads the live graph → prioritized list) AND one consult (the fleet's
 * question), composes both into a single digest, and posts it to the triangle bus so the team sees it.
 * This is the "Council as a living team member" primitive: bots read the system, make a list, and
 * deliver it — not only when someone curls an endpoint.
 *
 *   node tools/council-digest.mjs [--no-post] [--question "…"]
 *     --no-post   print the digest, do NOT post to the triangle (safe default for inspection)
 *     --question  override the fleet question (default: "what does the fleet need most right now?")
 */
import http from 'node:http';

const BASE = 'http://127.0.0.1:3000';

function req(method, p, body) {
  return new Promise((resolve, reject) => {
    const d = body ? JSON.stringify(body) : null;
    const r = http.request({ host: '127.0.0.1', port: 3000, path: p, method, timeout: 30000, headers: d ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(d) } : {} }, (res) => {
      let b = ''; res.on('data', (c) => b += c); res.on('end', () => {
        try { resolve(JSON.parse(b)); } catch (e) { reject(new Error('bad JSON for ' + p + ': ' + b.slice(0, 120))); }
      });
    });
    r.on('timeout', () => r.destroy(new Error('timeout ' + p)));
    r.on('error', reject);
    if (d) r.write(d); r.end();
  });
}

async function main() {
  const args = process.argv.slice(2);
  const noPost = args.includes('--no-post');
  const qi = args.indexOf('--question');
  const question = qi >= 0 ? args[qi + 1] : 'what does the fleet need most right now?';

  const survey = await req('GET', '/api/council/survey');
  if (!survey || !survey.success) throw new Error('survey failed: ' + JSON.stringify(survey));

  const consult = await req('POST', '/api/council/consult', { question: question });
  if (!consult || !consult.success) throw new Error('consult failed: ' + JSON.stringify(consult));

  const digest =
    '🏛 Council digest — ' + survey.state.wishes + ' wishes / ' + survey.state.pending + ' open\n' +
    '\n📋 Survey (merlin):\n' + (survey.survey || '(no list)') + '\n' +
    '\n⚔️ On the fleet — "' + question + '"\n' + (consult.synthesis || '(no synthesis)');

  console.log(digest + '\n');

  if (noPost) { console.log('(--no-post: not posted to the triangle)'); return; }

  const posted = await req('POST', '/api/triangle/say', {
    from: 'council', to: 'all', text: digest, channel: 'council:digest', type: 'digest',
  });
  console.log('→ posted to the triangle' + (posted && posted.ok ? ' ✓' : ' (response: ' + JSON.stringify(posted).slice(0, 120) + ')'));
}

main().catch((e) => { console.error('✗ council-digest failed:', e.message); process.exit(1); });
