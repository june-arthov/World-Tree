#!/usr/bin/env node
/* POEM · Memory Crystallizer — distill each memory note into honest verse.
 *
 * Reads ~/.claude/projects/-root-dashboard-v3/memory/*.md, asks the BRAIN
 * (POST /api/brain, persona 'celia' by default) to write a short poem that holds
 * the memory's mnemonic essence, and stores the result:
 *   poem-vault/memory/<name>.poem.md   — one poem per memory (frontmatter + verse)
 *   poem-vault/memory/index.json       — consolidated index
 *   public/poem/poems.json             — what the browse page reads
 *
 * Idempotent: a memory with an existing poem is skipped unless --force.
 * Usage: node crystallize.js [--name X] [--all] [--force] [--dry-run] [--persona P]
 */

const fs = require('fs');
const path = require('path');

const REPO = '/root/dashboard_v3';
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
const VAULT = path.join(REPO, 'poem-vault', 'memory');
const INDEX = path.join(VAULT, 'index.json');
const PUBLIC = path.join(REPO, 'public', 'poem', 'poems.json');
const BRAIN = 'http://127.0.0.1:3000/api/brain';

const args = process.argv.slice(2);
function flag(name) { return args.includes(name); }
function val(name, dflt) {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
}
const PERSONA = val('--persona', 'celia');
const NAME = val('--name', null);
const FORCE = flag('--force');
const DRY = flag('--dry-run');

function fm(raw) {
  const m = raw.match(/^---\s*\n([\s\S]*?)\n---/);
  const o = {};
  if (m) m[1].split('\n').forEach(l => {
    const i = l.indexOf(':');
    if (i < 1) return;
    const k = l.slice(0, i).trim();
    const v = l.slice(i + 1).trim().replace(/^["']|["']$/g, '');
    if (k === 'name' || k === 'description' || k === 'type' || k === 'node_type') o[k] = v;
  });
  return o;
}

function stripFm(raw) {
  return raw.replace(/^---[\s\S]*?---/, '').trim();
}

function memoryFiles() {
  return fs.readdirSync(MEM).filter(f => f.endsWith('.md') && f !== 'MEMORY.md').sort();
}

function existingPoem(name) {
  const p = path.join(VAULT, name + '.poem.md');
  return fs.existsSync(p) ? p : null;
}

function promptFor(name, type, body) {
  return [
    'Distill this World-Tree memory into a short, honest POEM — its mnemonic essence.',
    '',
    'Rules:',
    '- Verse only. A compact form one could actually remember (quatrain, haiku, couplet, or a few tight lines).',
    '- Every concrete fact in the poem must come FROM the memory below. Never invent names, numbers, or features it does not contain.',
    '- No explanation, no prose, no commentary. Just the poem, with a title line.',
    '- Keep it short (<= 12 lines).',
    '',
    'The memory:',
    'name: ' + name,
    'type: ' + (type || 'memory'),
    '',
    body.slice(0, 3500)
  ].join('\n');
}

async function askBrain(prompt) {
  const res = await fetch(BRAIN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ persona: PERSONA, text: prompt, maxTokens: 400, temperature: 0.8 })
  });
  const j = await res.json().catch(() => ({}));
  if (!j || !j.text) throw new Error('no poem returned: ' + JSON.stringify(j).slice(0, 200));
  return j.text.trim();
}

function writePoem(name, meta, verse) {
  const now = new Date().toISOString().slice(0, 10);
  const fmBlock = [
    '---',
    'name: ' + name,
    'kind: poem-memory',
    'source: ' + (meta.type || 'memory'),
    'crystallized: ' + now,
    'persona: ' + PERSONA,
    '---',
    ''
  ].join('\n');
  const body = verse + '\n';
  fs.mkdirSync(VAULT, { recursive: true });
  fs.writeFileSync(path.join(VAULT, name + '.poem.md'), fmBlock + body);
}

function loadIndex() {
  try { return JSON.parse(fs.readFileSync(INDEX, 'utf8')); } catch (e) { return { poems: [] }; }
}

function saveIndex(entries) {
  const idx = { updated: new Date().toISOString(), count: entries.length, poems: entries };
  fs.writeFileSync(INDEX, JSON.stringify(idx, null, 2));
  fs.mkdirSync(path.dirname(PUBLIC), { recursive: true });
  fs.writeFileSync(PUBLIC, JSON.stringify(idx, null, 2));
}

(async function main() {
  const files = memoryFiles();
  const targets = NAME
    ? files.filter(f => f === NAME + '.md' || f.replace(/\.md$/, '') === NAME)
    : files;
  if (targets.length === 0) { console.error('no memory named "' + NAME + '"'); process.exit(1); }

  const entries = loadIndex().poems;
  const byName = {};
  entries.forEach(e => { byName[e.name] = e; });

  let done = 0, skipped = 0, failed = 0;
  for (const f of targets) {
    const name = f.replace(/\.md$/, '');
    const raw = fs.readFileSync(path.join(MEM, f), 'utf8');
    const meta = fm(raw);
    const body = stripFm(raw);
    if (!FORCE && existingPoem(name)) { skipped++; console.log('· ' + name + ' (already crystallized)'); continue; }
    if (DRY) { console.log('? ' + name + ' (' + (meta.type || 'memory') + ') would crystallize'); continue; }

    process.stdout.write('✦ ' + name + ' … ');
    try {
      const verse = await askBrain(promptFor(name, meta.type, body));
      writePoem(name, meta, verse);
      byName[name] = {
        name,
        title: name.replace(/-/g, ' '),
        kind: 'poem-memory',
        type: meta.type || 'memory',
        desc: meta.description || '',
        crystallized: new Date().toISOString().slice(0, 10),
        poem: verse
      };
      done++;
      console.log('ok');
    } catch (e) {
      failed++;
      console.log('FAILED: ' + String(e.message || e).slice(0, 120));
    }
    await new Promise(r => setTimeout(r, 250));
  }

  if (!DRY) {
    const list = Object.keys(byName).map(k => byName[k]).sort((a, b) => a.name.localeCompare(b.name));
    saveIndex(list);
  }

  console.log('\nPOEM crystallizer — ' + done + ' written, ' + skipped + ' skipped, ' + failed + ' failed, ' + targets.length + ' total');
  if (DRY) console.log('(dry run — nothing written)');
})();
