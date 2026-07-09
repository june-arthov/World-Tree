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
        // v2 (second-brain ingest): SECTIONS — split on headings so retrieval can hand back the
        // exact passage, not the whole scroll. Cheap at index time; the token saver at answer time.
        const sections = [];
        {
          const lines = body.split('\n'); let cur = { h: '(top)', text: [] };
          for (const ln of lines) {
            const hm = /^#{1,3}\s+(.+)$/.exec(ln);
            if (hm) { if (cur.text.length) sections.push({ h: cur.h, t: cur.text.join('\n').trim().slice(0, 1200) }); cur = { h: hm[1].trim(), text: [] }; }
            else cur.text.push(ln);
          }
          if (cur.text.length) sections.push({ h: cur.h, t: cur.text.join('\n').trim().slice(0, 1200) });
        }
        out.push({ id: slug(fm.name || f), kind: fm.type || base, title: fm.name || h1 || slug(f), desc: fm.description || '', text: body.toLowerCase(), links: links(body), sections, heads: sections.map(x => x.h.toLowerCase()) });
      }
    }
    DOCS = out; builtAt = Date.now();
  }
  function snip(text, terms) { for (const ln of text.split('\n')) { const t = ln.trim(); if (t.length > 24 && terms.some((q) => ln.includes(q))) return t.slice(0, 200); } return ''; }
  // v2: the best SECTION of a doc for these terms (heading hits weigh double) — the exact passage.
  function bestSection(d, terms) {
    let best = null, bs = 0;
    for (const sec of d.sections || []) {
      let sc = 0; const hl = sec.h.toLowerCase(), tl = sec.t.toLowerCase();
      terms.forEach((t) => { if (hl.includes(t)) sc += 4; sc += Math.min(tl.split(t).length - 1, 6); });
      if (sc > bs) { bs = sc; best = sec; }
    }
    return best ? { heading: best.h, text: best.t.slice(0, 500), score: bs } : null;
  }
  const BY_ID = () => { const m = {}; DOCS.forEach((d) => { m[d.id] = d; }); return m; };
  function search(q, k) {
    const terms = String(q || '').toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
    if (!terms.length) return [];
    const byId = BY_ID();
    return DOCS.map((d) => {
      let s = 0; const tl = d.title.toLowerCase(), dl = d.desc.toLowerCase();
      // fat-file law (the SESSION-LOG lesson): big journals win raw term counts by sheer mass —
      // normalize the BODY contribution by doc size so small precise notes outrank fat logs.
      const mass = Math.max(1, Math.log2(Math.max(2, d.text.length / 3000)));
      terms.forEach((t) => { if (tl.includes(t)) s += 6; if (dl.includes(t)) s += 3; if ((d.heads || []).some((h) => h.includes(t))) s += 4; s += Math.min(d.text.split(t).length - 1, 8) / mass; });
      return { d, s };
    }).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, k)
      .map((x, rank) => {
        // gbrain's EVIDENCE CONTRACT: an agent should decide from a REASON, not a raw score.
        const tl2 = x.d.title.toLowerCase();
        const evidence = terms.every((t) => tl2.includes(t)) ? 'exact_title'
          : (x.d.heads || []).some((h) => terms.some((t) => h.includes(t))) ? 'heading_hit'
          : terms.some((t) => tl2.includes(t)) ? 'title_partial'
          : x.s >= 4 ? 'keyword_match' : 'weak_match';
        const out = { id: x.d.id, kind: x.d.kind, title: x.d.title, desc: x.d.desc, score: x.s, evidence, snippet: snip(x.d.text, terms), links: x.d.links.slice(0, 6) };
        const sec = bestSection(x.d, terms);
        if (sec) {
          out.section = sec;
          // POINTER-FOLLOW (one hop, top hit only): a stub section that mostly points elsewhere —
          // follow the [[link]] and carry back ITS best passage (deterministic, no model involved).
          if (rank === 0 && sec.text.length < 180) {
            const ptr = links(sec.text)[0];
            const target = ptr && byId[ptr];
            if (target) { const hop = bestSection(target, terms); if (hop && hop.score > 0) out.followed = { id: target.id, title: target.title, section: hop }; }
          }
        }
        return out;
      });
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
