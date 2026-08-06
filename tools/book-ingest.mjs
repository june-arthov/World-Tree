/* Ingest a PDF into the dreamfield1 rnd library: extract text, record provenance, leave the distillation
   to a reader. This tool does the MECHANICAL half only — it never writes a DIGEST or a SKILL, because a
   digest is a claim about what a book says and a machine that has not read it cannot make that claim.

   Usage: node tools/book-ingest.mjs <pdf> [more.pdf ...]
          node tools/book-ingest.mjs --list

   Produces rnd/dreamfield1/library/<slug>/
     meta.json     title/author/pages/sha256/source/ingested-at/extraction stats
     text/full.txt        whole book, layout preserved
     text/p####.txt       per page, so a digest claim can cite a page and be checked

   REFUSES a scan rather than producing an empty shell: if a PDF yields no text and has no embedded fonts,
   it is page images, and this box has no OCR. An empty library entry that looks ingested is worse than a
   loud failure, because the digest written from it would be invention.

   What this does NOT do (FOUNDATIONS-BUILD-PHASES P6.1 rule 4): it does not judge whether the extraction is
   GOOD — column order, tables, ligatures and hyphenation all survive imperfectly in `pdftotext -layout`.
   It reports word counts so a suspiciously thin page is visible, but only a reader can tell mangled text
   from correct text. */
import { existsSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { basename, join } from 'node:path';

const LIB = 'rnd/dreamfield1/library';

const run = (cmd, args) => execFileSync(cmd, args, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024 });

// pdftotext prints its version to STDERR, not stdout — reading stdout silently recorded an empty version
function pdftotextVersion() {
  const r = spawnSync('pdftotext', ['-v'], { encoding: 'utf8' });
  const m = ((r.stderr || '') + (r.stdout || '')).match(/pdftotext version ([\d.]+)/);
  return m ? m[1] : 'unknown';
}

function slugify(name) {
  return basename(name).replace(/\.pdf$/i, '')
    .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-').toLowerCase().slice(0, 64);
}

function pdfMeta(file) {
  const out = {};
  for (const line of run('pdfinfo', [file]).split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) out[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return out;
}

if (process.argv.includes('--list')) {
  if (!existsSync(LIB)) { console.log('library is empty'); process.exit(0); }
  const rows = readdirSync(LIB).filter((d) => statSync(join(LIB, d)).isDirectory());
  console.log(`library: ${rows.length} entr${rows.length === 1 ? 'y' : 'ies'}`);
  for (const d of rows) {
    let m = {};
    try { m = JSON.parse(readFileSync(join(LIB, d, 'meta.json'), 'utf8')); } catch { /* report it as unreadable below */ }
    const hasDigest = existsSync(join(LIB, d, 'DIGEST.md'));
    console.log(`  ${d}\n     ${m.pages || '?'} pp · ${m.words != null ? m.words.toLocaleString() + ' words' : 'unread'}`
      + ` · digest: ${hasDigest ? 'yes' : 'NOT YET'}${m.title ? '\n     "' + m.title + '"' : ''}`);
  }
  process.exit(0);
}

const files = process.argv.slice(2).filter((a) => !a.startsWith('--'));
if (!files.length) { console.error('usage: node tools/book-ingest.mjs <pdf> [...]  |  --list'); process.exit(2); }

let ok = 0, refused = 0;
for (const file of files) {
  if (!existsSync(file)) { console.log(`✗ ${file}: not found`); refused++; continue; }
  const size = statSync(file).size;
  if (size === 0) { console.log(`✗ ${basename(file)}: 0 bytes — nothing to ingest`); refused++; continue; }

  const slug = slugify(file);
  const dir = join(LIB, slug);
  const info = pdfMeta(file);
  const pages = parseInt(info.Pages, 10) || 0;

  // the scan test, before anything is written
  const probe = run('pdftotext', ['-f', '1', '-l', String(Math.min(pages, 12)), file, '-']).trim();
  let fonts = 0;
  try { fonts = run('pdffonts', [file]).split('\n').slice(2).filter((l) => l.trim()).length; } catch { /* pdffonts absent → fonts stays 0, probe still decides */ }
  if (probe.split(/\s+/).filter(Boolean).length < 20 && fonts === 0) {
    console.log(`✗ ${basename(file)}: SCAN — ${pages} pp, no embedded fonts, no extractable text.`);
    console.log(`    This box has no OCR (tesseract absent). Refusing to create an empty entry.`);
    refused++; continue;
  }

  mkdirSync(join(dir, 'text'), { recursive: true });
  const full = run('pdftotext', ['-layout', file, '-']);
  writeFileSync(join(dir, 'text', 'full.txt'), full);

  let words = 0, thin = 0;
  for (let p = 1; p <= pages; p++) {
    const t = run('pdftotext', ['-layout', '-f', String(p), '-l', String(p), file, '-']);
    writeFileSync(join(dir, 'text', 'p' + String(p).padStart(4, '0') + '.txt'), t);
    const w = t.split(/\s+/).filter(Boolean).length;
    words += w;
    if (w < 15) thin++;
  }

  const meta = {
    slug,
    title: info.Title || basename(file).replace(/\.pdf$/i, ''),
    author: info.Author || null,
    pages,
    words,
    thinPages: thin,
    pdfSha256: createHash('sha256').update(readFileSync(file)).digest('hex'),
    bytes: size,
    source: file,
    creator: info.Creator || null,
    pdfDate: info.CreationDate || null,
    ingestedAt: new Date().toISOString(),
    extractor: 'pdftotext -layout ' + pdftotextVersion(),
    digest: null
  };
  writeFileSync(join(dir, 'meta.json'), JSON.stringify(meta, null, 2) + '\n');
  console.log(`✓ ${slug}\n    ${pages} pp · ${words.toLocaleString()} words`
    + (thin ? ` · ${thin} page(s) under 15 words (figure plates or extraction gaps — check before citing)` : '')
    + `\n    sha256 ${meta.pdfSha256.slice(0, 16)}…`);
  ok++;
}
console.log(`\n${ok} ingested, ${refused} refused`);
console.log(ok && !refused ? 'INGEST-OK' : refused && !ok ? 'INGEST-NONE' : 'INGEST-PARTIAL');
