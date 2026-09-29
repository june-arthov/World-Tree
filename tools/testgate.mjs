#!/usr/bin/env node
// testgate.mjs — run npm test, turn every failure into a wish + quest,
// and log the run to R&D + tree-trunk. Works offline too.

import { runTests, fileWish, addQuest, recordRndLog, recordLeaf } from '../server/lib/quality-bridge.js';

const started = new Date().toISOString();
console.log('[testgate] running npm test...');

const result = await runTests();

if (result.ok && result.failures.length === 0) {
  console.log('[testgate] ✅ all tests passed');
  await recordLeaf({
    who: 'testgate',
    what: { kind: 'test-run-green', note: 'npm test passed' }
  });
  await recordRndLog({
    agent: 'testgate',
    area: 'quality-gate',
    kind: 'log',
    what: 'npm test passed at ' + started,
    next: 'keep gate green; add more shader-graph unit tests'
  });
  process.exit(0);
}

console.log(`[testgate] ❌ ${result.failures.length} test(s) failed`);

for (const f of result.failures) {
  const slug = f.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'unknown';
  const wishText = `Test failing: ${f.name}`;
  const detail = f.detail || '(no detail)';

  const w = await fileWish({
    agent: 'testgate',
    title: `Fix test: ${f.name.slice(0, 80)}`,
    text: wishText,
    source: 'testgate',
    priority: 5,
    tags: ['test-failure', 'quality-gate', 'foundation'],
    context: {
      origin: 'npm test',
      module: 'test/',
      scape: 'devterm',
      why: f.name + ' failed',
      where: detail.slice(0, 160),
      by: 'testgate',
      route: 'council'
    }
  });
  console.log('[testgate] filed wish', w.wish?.id || w.id, w.offline ? '(offline)' : '(online)');

  const q = await addQuest({
    id: `fix-test-${slug}`,
    realm: 'foundation',
    title: `Fix: ${f.name.slice(0, 80)}`,
    where: '/devterm/',
    do: `${f.name} failed. Detail: ${detail.slice(0, 240)}`,
    reward: '✅ Test green',
    test: true,
    target: 'drxr',
    minRank: 'Scout',
    wishId: w.wish?.id || w.id
  });
  console.log('[testgate] filed quest', q.id, q.offline ? '(offline)' : '(online)');
}

await recordLeaf({
  who: 'testgate',
  what: { kind: 'test-run-red', ref: String(result.failures.length), note: `${result.failures.length} test failure(s)` }
});

await recordRndLog({
  agent: 'testgate',
  area: 'quality-gate',
  kind: 'log',
  what: `${result.failures.length} npm test failure(s) at ${started}`,
  next: 'address filed wishes/quests, then re-run npm test'
});

process.exit(result.code || 1);
