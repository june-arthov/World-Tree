#!/usr/bin/env node
// gate-report.mjs — runs the full quality gate, interprets GREEN/YELLOW/RED,
// and writes the result into R&D log, tree-trunk, and (on RED) the wishing tree.

import { spawn } from 'child_process';
import { runTests, fileWish, recordRndLog, recordLeaf } from '../server/lib/quality-bridge.js';

const started = new Date().toISOString();

function run(cmd, args = []) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, { cwd: process.cwd(), env: process.env, stdio: 'pipe' });
    let out = '', err = '';
    child.stdout.on('data', c => out += c);
    child.stderr.on('data', c => err += c);
    child.on('close', code => resolve({ ok: code === 0, code, out, err }));
  });
}

function runNpmScript(name) {
  return run(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['run', name]);
}

console.log('[gate-report] running secretscan...');
const secret = await runNpmScript('secretscan');

console.log('[gate-report] running lint...');
const lint = await runNpmScript('lint');

console.log('[gate-report] running tests...');
const test = await runTests();

const stages = [
  { name: 'secretscan', ok: secret.ok },
  { name: 'lint', ok: lint.ok },
  { name: 'tests', ok: test.ok }
];
const failed = stages.filter(s => !s.ok).map(s => s.name);
const status = failed.length === 0 ? 'GREEN' : 'RED';

const summary = `quality gate ${status} at ${started}. secretscan=${secret.ok} lint=${lint.ok} tests=${test.ok}`;
console.log('[gate-report]', summary);

if (status === 'GREEN') {
  await recordLeaf({
    who: 'gate-report',
    what: { kind: 'gate-green', note: 'all quality gate checks passed' }
  });
  await recordRndLog({
    agent: 'gate-report',
    area: 'quality-gate',
    kind: 'log',
    what: summary,
    next: 'monitor next change; expand shader-graph test coverage'
  });
  process.exit(0);
}

// RED: file a blocker wish per failed stage so the team sees it
for (const stage of failed) {
  await fileWish({
    agent: 'gate-report',
    title: `Quality gate RED: ${stage} failed`,
    text: `The ${stage} stage failed in the quality gate.`,
    source: 'gate-report',
    priority: 5,
    tags: ['quality-gate', 'gate-red', stage, 'foundation'],
    context: {
      origin: 'npm run gate',
      module: stage,
      scape: 'devterm',
      why: `${stage} failed during quality gate`,
      where: 'npm run gate',
      by: 'gate-report',
      route: 'council'
    }
  });
}

await recordLeaf({
  who: 'gate-report',
  what: { kind: 'gate-red', ref: failed.join(','), note: `failed stages: ${failed.join(', ')}` }
});

await recordRndLog({
  agent: 'gate-report',
  area: 'quality-gate',
  kind: 'log',
  what: summary,
  next: 'fix failed stage(s), then re-run npm run gate'
});

process.exit(1);
