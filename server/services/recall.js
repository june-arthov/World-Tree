// recall.js — World-Tree Recall (quant-mind ingest): retrieval over our own knowledge corpus so the
// council/XIBU answer GROUNDED in what we've actually decided, not from thin air. Indexes the markdown
// (POEM memory + rnd/ + plans/) server-side; GET /api/recall?q=…&k=… returns the top matching notes
// (title + one-line + snippet + [[link]] neighbours). Pure node, no vector DB (light version, sovereign).
const fs = require('fs');
const path = require('path');

module.exports = function (app) {
  const ROOT = '/root/dashboard_v3';
  const MEM = '/root/.claude/projects/-root-dashboard-v3/memory';
  // [dir, base, recurse?] — recurse walks nested .md (bounded), skipping code/asset/log dirs
  const SOURCES = [[MEM, 'memory'], [path.join(ROOT, 'rnd'), 'rnd'], [path.join(ROOT, 'plans'), 'plan'],
    [path.join(ROOT, 'game-workspace', 'council'), 'council', true],   // the council: contracts/shims/SOPs — agents answer grounded in their own souls
    ['/root/percy-soul', 'percy-soul'],                         // top-level master docs
    ['/root/percy-condensed', 'percy-lore', true],             // digest + rnd notes/experiments/scaffolds
    ['/root/percy-soul/docs', 'percy-doc', true]];             // his mythos / guides / research
  const SKIP = { node_modules: 1, '.git': 1, snapshots: 1, logs: 1, assets: 1, dist: 1, build: 1 };
  function collect(dir, recurse, depth) {
    var res = [], ents; try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return res; }
    for (var i = 0; i < ents.length; i++) { var e = ents[i]; if (e.name[0] === '.' || SKIP[e.name]) continue;
      var full = path.join(dir, e.name);
      if (e.isDirectory()) { if (recurse && depth < 4) res = res.concat(collect(full, recurse, depth + 1)); }
      else if (e.name.endsWith('.md') && e.name !== 'MEMORY.md') res.push(full);
    }
    return res;
  }

  function front(md) { const o = {}; const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(md || ''); if (m) for (const line of m[1].split('\n')) { const mm = /^\s*([a-zA-Z_]+):\s*(.*)$/.exec(line); if (mm && mm[2]) o[mm[1]] = mm[2].replace(/^["']|["']$/g, '').trim(); } return o; }
  function links(t) { return [...String(t || '').matchAll(/\[\[([^\]]+)\]\]/g)].map((m) => m[1].split('|')[0].trim().toLowerCase()); }
  function slug(s) { return String(s || '').toLowerCase().replace(/\.md$/, '').trim(); }

  let DOCS = [], builtAt = 0;
  function buildIndex() {
    const out = [], seen = {};
    for (const src of SOURCES) {
      const dir = src[0], base = src[1], recurse = !!src[2];
      const files = collect(dir, recurse, 0);
      for (const full of files) {
        if (seen[full]) continue; seen[full] = 1;
        let body = ''; try { body = fs.readFileSync(full, 'utf8'); } catch (e) { continue; }
        const fm = front(body);
        const h1 = (/^#\s+(.+)$/m.exec(body) || [])[1];
        const f = path.basename(full);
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
