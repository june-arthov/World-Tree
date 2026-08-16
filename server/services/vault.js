'use strict';
/* vault.js — serve the memory vault as data, so it can be READ rather than merely stored.
 *
 * ─── WHAT THIS IS ────────────────────────────────────────────────────────────────
 * An implementation of the AI Memory Vault pattern by Jared Rhodenizer
 * (https://github.com/jaredrhod/ai-memory-vault, CC BY-NC-SA 4.0): external memory as a
 * folder of markdown notes, held together by an index, wikilinks and daily notes, so the
 * agent holds only what the task needs and reaches anything else in one step. The idea is
 * theirs and credited; this code and the notes it serves are ours.
 *
 * ─── WHY IT EARNS ITS PLACE HERE ─────────────────────────────────────────────────
 * Not a fifth memory system. On 2026-08-13 I found THREE stores that look like one — the
 * shared POEM journal, the per-console index (mine was empty), and the agent-memory API —
 * and the vault's own template names that exact failure: "so you never end up with two
 * memory layers that drift apart". This gives them one readable surface. It does not
 * delete or move the others, because a migration that loses a family's 1,215 journal
 * entries to tidy a diagram is a bad trade.
 *
 * ─── BACKLINKS ARE THE POINT ─────────────────────────────────────────────────────
 * A wikilink is one-directional in the file and two-directional in meaning: if A links to
 * B, then B is referenced by A, and that is exactly what you want to know when you open B.
 * Computed here rather than authored, because a hand-maintained backlink list rots the
 * first time someone renames a note.
 *
 * A link to a note that does not exist is NOT an error — it marks something worth writing.
 * Those are reported as `wanted`, which turns a broken link into a to-do list.
 *
 *   GET  /api/vault            -> tree, counts, folders
 *   GET  /api/vault/note?path= -> one note + outgoing links + backlinks
 *   GET  /api/vault/search?q=  -> matches with the line they matched on
 *   GET  /api/vault/graph      -> nodes + edges for the constellation view
 *   POST /api/vault/note       -> write/append a note (daily log)
 */
const fs = require('fs');
const path = require('path');

const MAX_NOTE = 512 * 1024;          // a note larger than this is a data file, not a note

module.exports = function (app, WORKSPACE_DIR) {
  const ROOT = path.join(WORKSPACE_DIR, 'vault');

  /* Every path is resolved and then PROVEN to sit inside the vault. Same rule as the asset
   * pools: a path that escapes is refused rather than normalised, because a "helpful"
   * normalisation is how a note reader becomes an arbitrary file reader. */
  function safe(rel) {
    if (!rel) return null;
    const abs = path.resolve(ROOT, String(rel));
    if (abs !== ROOT && !abs.startsWith(ROOT + path.sep)) return null;
    if (!/\.md$/i.test(abs)) return null;
    return abs;
  }

  function walk(dir, out, base) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const abs = path.join(dir, e.name);
      const rel = path.relative(base, abs);
      if (e.isDirectory()) { walk(abs, out, base); continue; }
      if (!/\.md$/i.test(e.name)) continue;
      let st; try { st = fs.statSync(abs); } catch (_) { continue; }
      out.push({ path: rel, name: e.name.replace(/\.md$/i, ''),
        folder: path.dirname(rel) === '.' ? '' : path.dirname(rel),
        size: st.size, updated: st.mtime.toISOString() });
    }
    return out;
  }

  const readNote = (abs) => {
    const st = fs.statSync(abs);
    if (st.size > MAX_NOTE) return null;
    return fs.readFileSync(abs, 'utf8');
  };

  // frontmatter is read, never required — a note without it is still a note
  function frontmatter(text) {
    const m = /^---\n([\s\S]*?)\n---\n?/.exec(text || '');
    if (!m) return {};
    const out = {};
    for (const line of m[1].split('\n')) {
      const kv = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(line.trim());
      if (kv) out[kv[1]] = kv[2];
    }
    return out;
  }

  /* A LINK INSIDE CODE FORMATTING IS AN EXAMPLE, NOT A LINK. VAULT-INDEX.md explains the
   * syntax by writing `[[wikilinks]]` in backticks, and the first parser dutifully reported
   * "wikilinks" and "link" as notes somebody had asked for and nobody had written — turning
   * the wanted list, whose whole value is being a real to-do list, into one with invented
   * items on it. Fenced blocks and inline code are stripped before matching. */
  const stripCode = (text) => String(text || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`\n]*`/g, ' ');

  const linksIn = (text) => {
    const out = new Set();
    const re = /\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]/g;
    const clean = stripCode(text);
    // matchAll rather than an assignment inside while() — the lint rule exists because that
    // idiom reads as an equality test and is a classic typo site
    for (const m of clean.matchAll(re)) out.add(m[1].trim());
    return [...out];
  };

  // one pass over the vault, reused by note/search/graph so they cannot disagree
  function index() {
    const notes = walk(ROOT, [], ROOT);
    const byName = {};
    for (const n of notes) {
      let text = '';
      try { text = readNote(path.join(ROOT, n.path)) || ''; } catch (_) { text = ''; }
      n.links = linksIn(text);
      n.fm = frontmatter(text);
      n.title = n.fm.name || n.name;
      byName[n.title.toLowerCase()] = n;
      byName[n.name.toLowerCase()] = n;
    }
    return { notes, byName };
  }

  app.get('/api/vault', (req, res) => {
    try {
      const { notes, byName } = index();
      const folders = {};
      notes.forEach((n) => { folders[n.folder || '(root)'] = (folders[n.folder || '(root)'] || 0) + 1; });
      // links pointing at notes that do not exist yet — a to-do list, not an error list
      const wanted = {};
      notes.forEach((n) => n.links.forEach((l) => {
        if (!byName[l.toLowerCase()]) wanted[l] = (wanted[l] || 0) + 1;
      }));
      res.json({
        root: 'game-workspace/vault',
        count: notes.length,
        folders,
        notes: notes.map((n) => ({ path: n.path, name: n.name, title: n.title, folder: n.folder,
          updated: n.updated, size: n.size, links: n.links.length, type: n.fm.type || '' }))
          .sort((a, b) => (a.folder + a.name).localeCompare(b.folder + b.name)),
        wanted: Object.entries(wanted).map(([name, n]) => ({ name, referencedBy: n }))
          .sort((a, b) => b.referencedBy - a.referencedBy),
        credit: 'Vault pattern: Jared Rhodenizer, AI Memory Vault (CC BY-NC-SA 4.0)',
      });
    } catch (e) { res.status(500).json({ error: 'vault index failed: ' + e.message }); }
  });

  app.get('/api/vault/note', (req, res) => {
    const abs = safe(req.query.path);
    if (!abs) return res.status(400).json({ error: 'bad path' });
    if (!fs.existsSync(abs)) return res.status(404).json({ error: 'no such note' });
    try {
      const text = readNote(abs);
      if (text == null) return res.status(413).json({ error: 'note too large to serve' });
      const { notes, byName } = index();
      const rel = path.relative(ROOT, abs);
      const me = notes.find((n) => n.path === rel) || { title: path.basename(rel, '.md'), links: [] };
      const back = notes.filter((n) => n.path !== rel
        && n.links.some((l) => byName[l.toLowerCase()] && byName[l.toLowerCase()].path === rel))
        .map((n) => ({ path: n.path, title: n.title }));
      res.json({
        path: rel, title: me.title, text, frontmatter: frontmatter(text),
        // resolved so the UI never has to guess, and unresolved links stay VISIBLE as wanted
        links: (me.links || []).map((l) => ({
          name: l,
          path: byName[l.toLowerCase()] ? byName[l.toLowerCase()].path : null,
        })),
        backlinks: back,
      });
    } catch (e) { res.status(500).json({ error: 'read failed: ' + e.message }); }
  });

  app.get('/api/vault/search', (req, res) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (q.length < 2) return res.json({ q, hits: [] });
    try {
      const { notes } = index();
      const hits = [];
      for (const n of notes) {
        let text = '';
        try { text = readNote(path.join(ROOT, n.path)) || ''; } catch (_) { continue; }
        const lines = text.split('\n');
        const where = [];
        lines.forEach((ln, i) => {
          if (where.length < 3 && ln.toLowerCase().includes(q)) where.push({ line: i + 1, text: ln.trim().slice(0, 160) });
        });
        // a title match counts even when the body does not mention the term
        if (where.length || n.title.toLowerCase().includes(q)) {
          hits.push({ path: n.path, title: n.title, folder: n.folder, matches: where });
        }
      }
      res.json({ q, hits: hits.slice(0, 40), count: hits.length });
    } catch (e) { res.status(500).json({ error: 'search failed' }); }
  });

  app.get('/api/vault/graph', (req, res) => {
    try {
      const { notes, byName } = index();
      const edges = [];
      notes.forEach((n) => n.links.forEach((l) => {
        const t = byName[l.toLowerCase()];
        if (t && t.path !== n.path) edges.push({ from: n.path, to: t.path });
        else if (!t) edges.push({ from: n.path, to: null, wanted: l });
      }));
      res.json({
        nodes: notes.map((n) => ({ path: n.path, title: n.title, folder: n.folder,
          type: n.fm.type || '', degree: 0 })),
        edges,
      });
    } catch (e) { res.status(500).json({ error: 'graph failed' }); }
  });

  app.post('/api/vault/note', (req, res) => {
    const b = req.body || {};
    const abs = safe(b.path);
    if (!abs) return res.status(400).json({ error: 'bad path' });
    const text = String(b.text || '');
    if (!text.trim()) return res.status(400).json({ error: 'text required' });
    if (text.length > MAX_NOTE) return res.status(413).json({ error: 'too large' });
    try {
      fs.mkdirSync(path.dirname(abs), { recursive: true });
      /* APPEND IS THE DEFAULT. A vault is a record, and a write that silently replaces a
       * day's notes with one line is the same class of loss as the reset that ate my
       * untracked tests. Overwrite must be asked for explicitly. */
      if (b.mode === 'overwrite') fs.writeFileSync(abs, text);
      else fs.appendFileSync(abs, (fs.existsSync(abs) ? '\n' : '') + text + '\n');
      res.json({ ok: true, path: path.relative(ROOT, abs), mode: b.mode === 'overwrite' ? 'overwrite' : 'append' });
    } catch (e) { res.status(500).json({ error: 'write failed: ' + e.message }); }
  });

  console.log('[vault] /api/vault ready — ' + walk(ROOT, [], ROOT).length + ' notes');
};
