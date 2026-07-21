/* poemgraph.mjs — the shared knowledge-graph substrate (rowboat ingest, plan-convergence keystone).
 * Parses our markdown corpus (POEM vault + memory + rnd/ + plans/) into ONE {nodes, links} graph via
 * [[wikilinks]] + frontmatter. That single graph is what SkyGraph renders, World-Tree Recall queries,
 * and the connectome walks — "the markdown IS the graph; everything else is a surface."
 *
 *   node tools/poemgraph.mjs --selftest         # unit the pure helpers
 *   node tools/poemgraph.mjs [--out FILE] [dir ...]   # build (default dirs: poem-vault + memory + rnd + plans)
 *   node tools/poemgraph.mjs --star             # also inject duke-star / starseed anchor nodes
 *
 * Privacy: prints stats to stdout; writes the full graph only to --out (default: a NON-web path).
 * Never auto-published — a surface decides what of it is safe to show.
 */
import fs from 'fs';
import path from 'path';

// ── pure helpers (testable) ──
export function extractLinks(t) {
  return [...String(t || '').matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].split('|')[0].trim().toLowerCase()).filter(Boolean);
}
export function slug(s) { return String(s || '').toLowerCase().replace(/\.md$/, '').trim(); }
export function parseFront(md) {
  const o = {}; const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md || '');
  if (m) for (const line of m[1].split('\n')) {
    const mm = /^\s*([a-zA-Z_]+):\s*(.*)$/.exec(line);
    if (mm && mm[2]) o[mm[1]] = mm[2].replace(/^["']|["']$/g, '').trim();
  }
  return o;
}

export function build(docs) {
  const byId = {}; docs.forEach((d) => { byId[d.id] = d; });
  const nodes = docs.map((d) => ({ id: d.id, kind: d.kind, title: d.title || d.id, desc: d.desc || '', degree: 0 }));
  const nmap = {}; nodes.forEach((n) => { nmap[n.id] = n; });
  const links = [], seen = new Set();
  docs.forEach((d) => extractLinks(d.body).forEach((t) => {
    const tgt = slug(t);
    if (byId[tgt] && tgt !== d.id) {
      const k = d.id + '>' + tgt;
      if (!seen.has(k)) { seen.add(k); links.push({ source: d.id, target: tgt }); nmap[d.id].degree++; if (nmap[tgt]) nmap[tgt].degree++; }
    }
  }));
  return { nodes, links, stats: { nodes: nodes.length, links: links.length } };
}

export function kindFromDir(dir) {
  if (/poem-vault\/warm/.test(dir) || /\/warm$/.test(dir)) return 'poem-warm';
  if (/poem-vault\/cold/.test(dir) || /\/cold$/.test(dir)) return 'poem-cold';
  if (/poem-vault\/tools/.test(dir) || /\/tools$/.test(dir)) return 'poem-tool';
  if (/poem-vault\/manifestos/.test(dir) || /\/manifestos$/.test(dir)) return 'poem-manifesto';
  if (/poem-vault\/boundary-logs/.test(dir) || /\/boundary-logs$/.test(dir)) return 'poem-boundary';
  if (/memory/.test(dir)) return 'memory';
  if (/rnd/.test(dir)) return 'rnd';
  if (/plans/.test(dir)) return 'plan';
  return 'doc';
}

export function readDirDocs(dir) {
  let files = [];
  try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'MEMORY.md' && f !== 'README.md'); } catch (e) { return []; }
  const kindBase = kindFromDir(dir);
  const docs = [];
  for (const f of files) {
    const body = fs.readFileSync(path.join(dir, f), 'utf8');
    const fm = parseFront(body);
    const id = slug(fm.name || f);
    const h1 = (/^#\s+(.+)$/m.exec(body) || [])[1];
    docs.push({ id, kind: fm.type || kindBase, title: fm.name || h1 || slug(f), desc: fm.description || '', body });
  }
  return docs;
}

export function buildFromDirs(dirs, opts = {}) {
  let docs = [];
  for (const dir of dirs) {
    const subdirs = fs.existsSync(dir) && fs.statSync(dir).isDirectory() ? fs.readdirSync(dir).filter((d) => fs.statSync(path.join(dir, d)).isDirectory()) : [];
    if (subdirs.length) {
      // poem-vault style: dir contains category subfolders
      for (const sub of subdirs) {
        const subPath = path.join(dir, sub);
        docs = docs.concat(readDirDocs(subPath));
      }
    }
    // also read .md files directly in the dir (memory/rnd/plans style)
    docs = docs.concat(readDirDocs(dir));
  }
  // dedupe by id, first wins
  const seen = new Set();
  docs = docs.filter((d) => { if (seen.has(d.id)) return false; seen.add(d.id); return true; });

  let g = build(docs);

  if (opts.comention) {
    const ids = docs.map((d) => d.id).filter((x) => x.length >= 6);
    const has = new Set(g.links.map((l) => l.source + '>' + l.target).concat(g.links.map((l) => l.target + '>' + l.source)));
    const nmap = {}; g.nodes.forEach((n) => { nmap[n.id] = n; });
    docs.forEach((d) => { const low = d.body.toLowerCase(); ids.forEach((id) => {
      if (id !== d.id && low.includes(id)) { const k = d.id + '>' + id;
        if (!has.has(k)) { has.add(k); has.add(id + '>' + d.id); g.links.push({ source: d.id, target: id, co: true }); if (nmap[d.id]) nmap[d.id].degree++; if (nmap[id]) nmap[id].degree++; } } }); });
    g.stats.links = g.links.length;
  }

  if (opts.star) {
    const starNodes = [
      { id: 'duke-star', kind: 'star-tamagotchi', title: "Captain Duke's Star", desc: 'Star Tamagotchi signed DreamBall', degree: 0 },
      { id: 'starseed', kind: 'room', title: 'Star Seed Room', desc: 'Multiplayer room hosting the Star Tamagotchi', degree: 0 },
      { id: 'captain-duke', kind: 'maker', title: 'Captain Duke', desc: 'Author of the Star Tamagotchi', degree: 0 }
    ];
    const starLinks = [
      { source: 'duke-star', target: 'captain-duke', relation: 'authored-by' },
      { source: 'duke-star', target: 'starseed', relation: 'rendered-in' },
      { source: 'starseed', target: 'duke-star', relation: 'hosts' }
    ];
    const existingIds = new Set(g.nodes.map((n) => n.id));
    for (const n of starNodes) {
      if (!existingIds.has(n.id)) {
        g.nodes.push(n);
        existingIds.add(n.id);
      }
    }
    for (const l of starLinks) {
      if (existingIds.has(l.source) && existingIds.has(l.target)) {
        g.links.push(l);
        const s = g.nodes.find((n) => n.id === l.source);
        const t = g.nodes.find((n) => n.id === l.target);
        if (s) s.degree++;
        if (t) t.degree++;
      }
    }
    g.stats.nodes = g.nodes.length;
    g.stats.links = g.links.length;
  }

  return g;
}

// ── selftest ──
if (process.argv.includes('--selftest')) {
  const assert = await import('node:assert');
  const a = assert.default;
  a.deepStrictEqual(extractLinks('see [[Foo]] and [[bar-baz]] plus [[Qux|alias]]'), ['foo', 'bar-baz', 'qux']);
  a.deepStrictEqual(extractLinks('none here'), []);
  a.strictEqual(slug('Weave-Codex.md'), 'weave-codex');
  a.strictEqual(parseFront('---\nname: bleevr-bridge\ndescription: "x y"\n---\nbody').name, 'bleevr-bridge');
  const g = build([
    { id: 'a', kind: 'memory', title: 'A', desc: '', body: 'link to [[b]] and [[a]] (self ignored)' },
    { id: 'b', kind: 'rnd', title: 'B', desc: '', body: 'no links' },
  ]);
  a.strictEqual(g.stats.nodes, 2); a.strictEqual(g.stats.links, 1);
  a.strictEqual(g.nodes.find((n) => n.id === 'b').degree, 1);

  const starG = buildFromDirs([], { star: true });
  a.ok(starG.nodes.some((n) => n.id === 'duke-star'));
  a.ok(starG.links.some((l) => l.source === 'duke-star' && l.target === 'captain-duke'));
  console.log('poemgraph self-test: 9/9 OK');
  process.exit(0);
}

// ── CLI build ──
const argv = process.argv.slice(2);
let out = null; const dirs = [];
for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--out') out = argv[++i]; else if (a.startsWith('--')) continue; else dirs.push(a); }
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
const SOURCES = dirs.length ? dirs : [
  path.join(ROOT, 'poem-vault'),
  MEM,
  path.join(ROOT, 'rnd'),
  path.join(ROOT, 'plans')
];

const g = buildFromDirs(SOURCES, { comention: argv.includes('--comention'), star: argv.includes('--star') });
// top hubs
const hubs = [...g.nodes].sort((a, b) => b.degree - a.degree).slice(0, 8).map((n) => `${n.id}(${n.degree})`);
console.log(`poemgraph: ${g.stats.nodes} nodes, ${g.stats.links} links from ${SOURCES.length} sources`);
console.log('top hubs:', hubs.join(' · '));
if (out) { fs.writeFileSync(out, JSON.stringify(g, null, 2)); console.log('wrote', out); }
