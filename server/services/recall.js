// recall.js — World-Tree Recall (quant-mind ingest): retrieval over our own knowledge corpus so the
// council/XIBU answer GROUNDED in what we've actually decided, not from thin air. Indexes the markdown
// (POEM memory + rnd/ + plans/) server-side; GET /api/recall?q=…&k=… returns the top matching notes
// (title + one-line + snippet + [[link]] neighbours). Pure node, no vector DB (light version, sovereign).
const fs = require('fs');
const path = require('path');

module.exports = function (app) {
  const ROOT = '/root/dashboard_v3';
  const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
  const SOURCES = [[MEM, 'memory'], [path.join(ROOT, 'rnd'), 'rnd'], [path.join(ROOT, 'plans'), 'plan'],
    ['/root/percy-soul', 'percy-soul'],
    ['/root/percy-condensed/rnd/notes', 'percy-lore'],        // Percy's session notes
    ['/root/percy-condensed/rnd/experiments', 'percy-lore'],  // his experiments
    ['/root/percy-condensed/rnd/scaffolds', 'percy-lore']];   // his scaffolds/visions

  function front(md) { const o = {}; const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md || ''); if (m) for (const line of m[1].split('\n')) { const mm = /^\s*([a-zA-Z_]+):\s*(.*)$/.exec(line); if (mm && mm[2]) o[mm[1]] = mm[2].replace(/^["']|["']$/g, '').trim(); } return o; }
  function links(t) { return [...String(t || '').matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].split('|')[0].trim().toLowerCase()); }
  function slug(s) { return String(s || '').toLowerCase().replace(/\.md$/, '').trim(); }

  let DOCS = [], builtAt = 0;
  function buildIndex() {
    const out = [];
    for (const [dir, base] of SOURCES) {
      let files = []; try { files = fs.readdirSync(dir); } catch (e) { continue; }
      for (const f of files) {
        if (!f.endsWith('.md') || f === 'MEMORY.md') continue;
        let body = ''; try { body = fs.readFileSync(path.join(dir, f), 'utf8'); } catch (e) { continue; }
        const fm = front(body);
        const h1 = (/^#\s+(.+)$/m.exec(body) || [])[1];
        out.push({ id: slug(fm.name || f), kind: fm.type || base, title: fm.name || h1 || slug(f), desc: fm.description || '', text: body.toLowerCase(), links: links(body) });
      }
    }
    DOCS = out; builtAt = Date.now();
  }
  function snip(text, terms) { for (const ln of text.split('\n')) { const t = ln.trim(); if (t.length > 24 && terms.some((q) => ln.includes(q))) return t.slice(0, 200); } return ''; }
  function search(q, k) {
    const terms = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
    if (!terms.length) return [];
    return DOCS.map((d) => {
      let s = 0; const tl = d.title.toLowerCase(), dl = d.desc.toLowerCase();
      terms.forEach((t) => { if (tl.includes(t)) s += 6; if (dl.includes(t)) s += 3; s += Math.min(d.text.split(t).length - 1, 8); });
      return { d, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k)
      .map((x) => ({ id: x.d.id, kind: x.d.kind, title: x.d.title, desc: x.d.desc, score: x.s, snippet: snip(x.d.text, terms), links: x.d.links.slice(0, 6) }));
  }

  buildIndex();
  app.get('/api/recall', (req, res) => {
    if (Date.now() - builtAt > 300000) buildIndex(); // refresh every 5 min
    const q = String(req.query.q || '');
    const k = Math.min(12, Math.max(1, parseInt(req.query.k, 10) || 6));
    res.json({ q, corpus: DOCS.length, results: search(q, k) });
  });
  console.log('[recall] /api/recall ready — ' + DOCS.length + ' notes indexed');
};
