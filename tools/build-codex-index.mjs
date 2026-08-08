/* Builds public/dreamfield1/compass/codex.json — the node graph the Codex layer renders.

   Every node is a REAL file or folder under rnd/dreamfield1/, and every "quality" on it is MEASURED from
   that file, never assigned for effect:
     mass      words in the document
     density   links per hundred words        (how connected the thinking is)
     structure headings per hundred words     (how organised it is)
     evidence  page citations + code spans    (how much of it is anchored to a source)
     doubt     hedge markers per hundred words (approximately/appears/may/possibly/unclear/contested)
   A quality with nothing to measure reads 0. None of these are scores of worth — they are shape.

   The archetypal form assigned to a node is DERIVED from its own path, deterministically (FNV-1a), so the
   same file always draws the same figure and a reader can learn the map. It carries no claim about meaning:
   a pentagram here is not a judgement, it is a stable fingerprint.

   Run: node tools/build-codex-index.mjs        (rebuild after adding docs)
        node tools/build-codex-index.mjs --check (fail if the committed index is stale — CI-safe)

   What this does NOT cover (P6.1 rule 4): it is a SNAPSHOT. Edit a doc without rerunning and the Compass
   shows yesterday's shape. --check exists so that staleness is detectable rather than silent; it is not
   wired into any routine gate yet, and that is filed, not pretended. */
import { readFileSync, writeFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const ROOT = 'rnd/dreamfield1';
const OUT = 'public/dreamfield1/compass/codex.json';

// Archetypal forms — the vocabulary of figures a node can take. Order is load-bearing: the index into
// this array comes from a hash, so changing the ORDER changes every node's form. Append, never reorder.
const FORMS = [
  { key: 'point',    sides: 1,  label: 'Point' },
  { key: 'line',     sides: 2,  label: 'Line' },
  { key: 'triangle', sides: 3,  label: 'Triangle' },
  { key: 'square',   sides: 4,  label: 'Square' },
  { key: 'pentad',   sides: 5,  label: 'Pentad' },
  { key: 'hexad',    sides: 6,  label: 'Hexad' },
  { key: 'heptad',   sides: 7,  label: 'Heptad' },
  { key: 'octad',    sides: 8,  label: 'Octad' },
  { key: 'ennead',   sides: 9,  label: 'Ennead' },
  { key: 'decad',    sides: 10, label: 'Decad' },
  { key: 'vesica',   sides: 2,  label: 'Vesica' },
  { key: 'spiral',   sides: 0,  label: 'Spiral' }
];

// FNV-1a, the same hash the shipped hypersigil.js uses — one hash function across the line, not two.
function fnv1a(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i) & 0xff;
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h >>> 0;
}

const per100 = (n, words) => (words > 0 ? +(n * 100 / words).toFixed(2) : 0);

function measure(text) {
  const words = text.split(/\s+/).filter(Boolean).length;
  const headings = (text.match(/^#{1,6}\s/gm) || []).length;
  const links = (text.match(/\[[^\]]+\]\([^)]+\)/g) || []).length
    + (text.match(/\[\[[^\]]+\]\]/g) || []).length;
  // evidence = explicit page citations (pNNNN / p. 12) plus inline code spans, which in these docs are
  // overwhelmingly file paths, commit hashes and identifiers — i.e. things a reader can go and check
  const cites = (text.match(/\bp\d{3,4}\b/g) || []).length + (text.match(/\bp\.\s?\d+/g) || []).length;
  const code = (text.match(/`[^`\n]+`/g) || []).length;
  const hedges = (text.match(/\b(approximately|appears|seems|may|might|possibly|unclear|contested|roughly|about)\b/gi) || []).length;
  return {
    mass: words,
    density: per100(links, words),
    structure: per100(headings, words),
    evidence: per100(cites + code, words),
    doubt: per100(hedges, words)
  };
}

function walk(dir, acc) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === 'text') continue;               // extracted book text is bulk, not a node
      acc.dirs.push(p);
      walk(p, acc);
    } else if (e.name.endsWith('.md')) {
      acc.files.push(p);
    }
  }
  return acc;
}

if (!existsSync(ROOT)) { console.error('no ' + ROOT); process.exit(2); }
const found = walk(ROOT, { files: [], dirs: [] });

// ── ASSIGNED docs — rnd/ files this line is accountable to but does not own ────────────────────
// Read from rnd/dreamfield1/ASSIGNED.md's tables rather than a list typed in here, so the doc IS the
// assignment and the two cannot drift apart. A named file that does not exist is REPORTED and skipped:
// a reading list that quietly loses an entry is worse than one that complains.
const assigned = [];
const missingAssigned = [];
const ASSIGNED_DOC = join(ROOT, 'ASSIGNED.md');
if (existsSync(ASSIGNED_DOC)) {
  const txt = readFileSync(ASSIGNED_DOC, 'utf8');
  // only the tables above "Deliberately NOT assigned" count — the exclusions are named there too
  const cut = txt.indexOf('## Deliberately NOT assigned');
  const scope = cut > 0 ? txt.slice(0, cut) : txt;
  const seen = new Set();
  for (const m of scope.matchAll(/`([A-Za-z0-9._-]+\.md)`/g)) {
    const name = m[1];
    if (seen.has(name)) continue;
    seen.add(name);
    const p2 = join('rnd', name);
    if (existsSync(p2)) assigned.push(p2);
    else missingAssigned.push(name);
  }
}

const nodes = [];
for (const f of found.files) {
  const rel = relative(ROOT, f);
  const text = readFileSync(f, 'utf8');
  const q = measure(text);
  const h = fnv1a(rel);
  const first = (text.match(/^#\s+(.+)$/m) || [])[1] || rel.split('/').pop().replace(/\.md$/, '');
  // rnd/ is NOT web-served, so the page cannot fetch the file itself. Carry a real excerpt — the first
  // substantial prose paragraph, stripped of markdown — so a node shows the document's own words rather
  // than a placeholder. Truncated on a word boundary; the full path is shown so it can be opened here.
  const prose = text
    .replace(/^---[\s\S]*?---/m, '')          // frontmatter
    .replace(/^#{1,6}\s+.*$/gm, '')            // headings
    .replace(/^>\s?/gm, '')                    // blockquote markers
    .replace(/\|.*\|/g, '')                   // table rows
    .replace(/```[\s\S]*?```/g, '')            // fenced code
    .split(/\n\s*\n/).map((s2) => s2.trim().replace(/\s+/g, ' '))
    .find((s2) => s2.length > 120) || '';
  const excerpt = prose.length > 300 ? prose.slice(0, 300).replace(/\s+\S*$/, '') + '…' : prose;
  nodes.push({
    id: rel,
    kind: 'doc',
    title: first.replace(/[*`_]/g, '').slice(0, 78),
    path: 'rnd/dreamfield1/' + rel,
    // classification: which folder it belongs to — the layer a reader filters on
    layer: rel.includes('/') ? rel.split('/')[0] : 'root',
    form: FORMS[h % FORMS.length].key,
    ring: (h >>> 8) % 3,                              // which shell it sits on, stable per path
    theta: ((h >>> 12) % 3600) / 3600,                // stable angular seat, 0..1
    qualities: q,
    excerpt,
    bytes: statSync(f).size
  });
}
for (const f of assigned) {
  const text = readFileSync(f, 'utf8');
  const q = measure(text);
  const rel = 'assigned/' + f.replace(/^rnd\//, '');
  const h = fnv1a(rel);
  const first = (text.match(/^#\s+(.+)$/m) || [])[1] || f.split('/').pop().replace(/\.md$/, '');
  const prose = text.replace(/^---[\s\S]*?---/m, '').replace(/^#{1,6}\s+.*$/gm, '')
    .replace(/^>\s?/gm, '').replace(/\|.*\|/g, '').replace(/```[\s\S]*?```/g, '')
    .split(/\n\s*\n/).map((s2) => s2.trim().replace(/\s+/g, ' '))
    .find((s2) => s2.length > 120) || '';
  nodes.push({
    id: rel, kind: 'doc', title: first.replace(/[*`_]/g, '').slice(0, 78), path: f,
    layer: 'assigned',                       // its own classification — read, not owned
    form: FORMS[h % FORMS.length].key,
    ring: (h >>> 8) % 3, theta: ((h >>> 12) % 3600) / 3600,
    qualities: q,
    excerpt: prose.length > 300 ? prose.slice(0, 300).replace(/\s+\S*$/, '') + '…' : prose,
    bytes: statSync(f).size
  });
}

for (const d of found.dirs) {
  const rel = relative(ROOT, d);
  const kids = nodes.filter((n) => n.id.startsWith(rel + '/')).length;
  if (!kids) continue;                                // an empty folder is not a node
  const h = fnv1a('dir:' + rel);
  nodes.push({
    id: rel + '/',
    kind: 'folder',
    title: rel.split('/').pop(),
    path: 'rnd/dreamfield1/' + rel,
    layer: rel.includes('/') ? rel.split('/')[0] : 'root',
    form: FORMS[h % FORMS.length].key,
    ring: 0,
    theta: ((h >>> 12) % 3600) / 3600,
    qualities: { mass: 0, density: 0, structure: 0, evidence: 0, doubt: 0 },
    children: kids,
    bytes: 0
  });
}

nodes.sort((a, b) => a.id.localeCompare(b.id));
const layers = [...new Set(nodes.map((n) => n.layer))].sort();
const index = {
  generatedBy: 'tools/build-codex-index.mjs',
  root: ROOT,
  note: 'A SNAPSHOT. Qualities are measured from the files at build time; edit a doc without rebuilding '
      + 'and the Compass shows the previous shape. Forms are FNV-1a of the path — stable, and carrying no '
      + 'claim about meaning.',
  forms: FORMS,
  layers,
  counts: { nodes: nodes.length, docs: nodes.filter((n) => n.kind === 'doc').length,
    folders: nodes.filter((n) => n.kind === 'folder').length,
    words: nodes.reduce((s, n) => s + (n.qualities.mass || 0), 0),
    assigned: assigned.length, assignedMissing: missingAssigned.length },
  nodes
};

const json = JSON.stringify(index, null, 1) + '\n';

if (process.argv.includes('--check')) {
  const cur = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  // compare everything except the volatile fields (there are none right now — no timestamp is written
  // ON PURPOSE, so --check is a real content comparison rather than always-different noise)
  if (cur === json) { console.log(`CODEX-FRESH — ${index.counts.nodes} nodes match the files`); process.exit(0); }
  console.log('CODEX-STALE — the committed index does not match rnd/dreamfield1/. Run:');
  console.log('  node tools/build-codex-index.mjs');
  process.exit(1);
}

writeFileSync(OUT, json);
if (missingAssigned.length) {
  console.log(`\n⚠ ASSIGNED.md names ${missingAssigned.length} file(s) that do not exist — skipped, not faked:`);
  missingAssigned.forEach((n) => console.log('   ✗ rnd/' + n));
}
console.log(`${OUT}\n  ${index.counts.nodes} nodes — ${index.counts.docs} docs, ${index.counts.folders} folders`
  + `\n  ${index.counts.words.toLocaleString()} words measured across ${layers.length} layer(s): ${layers.join(', ')}`);
console.log('CODEX-BUILT');
