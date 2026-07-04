/* poemgraph.mjs — the shared knowledge-graph substrate (rowboat ingest, plan-convergence keystone).
 * Parses our markdown corpus (POEM memory + rnd/ + plans/) into ONE {nodes, links} graph via
 * [[wikilinks]] + frontmatter. That single graph is what SkyGraph renders, World-Tree Recall queries,
 * and the connectome walks — "the markdown IS the graph; everything else is a surface."
 *
 *   node tools/poemgraph.mjs --selftest         # unit the pure helpers
 *   node tools/poemgraph.mjs [--out FILE] [dir ...]   # build (default dirs: memory + rnd + plans)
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
  console.log('poemgraph self-test: 7/7 OK');
  process.exit(0);
}

// ── CLI build ──
const argv = process.argv.slice(2);
let out = null; const dirs = [];
for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--out') out = argv[++i]; else if (a.startsWith('--')) continue; else dirs.push(a); }
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
const SOURCES = dirs.length ? dirs : [MEM, path.join(ROOT, 'rnd'), path.join(ROOT, 'plans')];

const docs = [];
for (const dir of SOURCES) {
  let files = []; try { files = fs.readdirSync(dir).filter((f) => f.endsWith('.md') && f !== 'MEMORY.md'); } catch (e) { continue; }
  const kindBase = /memory/.test(dir) ? 'memory' : /rnd/.test(dir) ? 'rnd' : /plans/.test(dir) ? 'plan' : 'doc';
  for (const f of files) {
    const body = fs.readFileSync(path.join(dir, f), 'utf8');
    const fm = parseFront(body);
    const id = slug(fm.name || f);
    const h1 = (/^#\s+(.+)$/m.exec(body) || [])[1];
    docs.push({ id, kind: fm.type || kindBase, title: fm.name || h1 || slug(f), desc: fm.description || '', body });
  }
}
const g = build(docs);
// --comention: also connect docs that name another doc's id-slug in their body (rnd/plans rarely use
// [[links]] but do reference each other by name) — thickens the topic graph without touching the pure build.
if (argv.includes('--comention')) {
  const ids = docs.map((d) => d.id).filter((x) => x.length >= 6);
  const has = new Set(g.links.map((l) => l.source + '>' + l.target).concat(g.links.map((l) => l.target + '>' + l.source)));
  const nmap = {}; g.nodes.forEach((n) => { nmap[n.id] = n; });
  docs.forEach((d) => { const low = d.body.toLowerCase(); ids.forEach((id) => {
    if (id !== d.id && low.includes(id)) { const k = d.id + '>' + id;
      if (!has.has(k)) { has.add(k); has.add(id + '>' + d.id); g.links.push({ source: d.id, target: id, co: true }); if (nmap[d.id]) nmap[d.id].degree++; if (nmap[id]) nmap[id].degree++; } } }); });
  g.stats.links = g.links.length;
}
// top hubs
const hubs = [...g.nodes].sort((a, b) => b.degree - a.degree).slice(0, 8).map((n) => `${n.id}(${n.degree})`);
console.log(`poemgraph: ${g.stats.nodes} nodes, ${g.stats.links} links from ${SOURCES.length} sources`);
console.log('top hubs:', hubs.join(' · '));
if (out) { fs.writeFileSync(out, JSON.stringify(g, null, 2)); console.log('wrote', out); }
