'use strict';
/* barehands.js — the hand-tracked stage, backed by the data we already have.
 *
 * Upstream: barehands by Jared Rhodenizer (https://github.com/jaredrhod/barehands,
 * CC BY-NC-SA 4.0). The stage HTML is vendored at public/barehands/. Their `server.py` is
 * deliberately NOT deployed — this reimplements its six endpoints over our own systems.
 *
 * ─── WHY REIMPLEMENT RATHER THAN RUN THEIRS ──────────────────────────────────────
 * server.py is good code: binds 127.0.0.1 only, allowlists board actions, jails media. But
 * running it beside express would put "what is on the board" in two places, and this week
 * has been one long lesson in what that costs — three memory stores that looked like one,
 * asset-hash and the gallery computing the same sha256 in two encodings for a month.
 *
 * More to the point, every question the stage asks is one we already answer, for real data:
 *
 *   /tree, /note  ->  the vault          (game-workspace/vault, backlinks, traversal-guarded)
 *   /props        ->  /api/assets/index  (257 assets across 4 pools)
 *   /state        ->  triangle presence  (agent vs host vs proxy — an HONEST ring)
 *
 * So the same 140KB of stage code stops showing three sample notes and starts showing the
 * actual library. That is the x10: not bigger, more itself. See rnd/BAREHANDS-X10.md.
 *
 * ─── READ-ONLY, ON PURPOSE ───────────────────────────────────────────────────────
 * Upstream's /cmd (an agent driving the board) is NOT implemented here. It is phase 6 of the
 * plan and needs our auth rather than a new mechanism; shipping a public write endpoint to
 * get a demo working is how a safe design becomes an unsafe one.
 *
 *   GET  /api/barehands/config  ·  /tree?orb=  ·  /note?f=  ·  /props  ·  /orb  ·  /state
 */
const fs = require('fs');
const path = require('path');

module.exports = function (app, WORKSPACE_DIR) {
  const VAULT = path.join(WORKSPACE_DIR, 'vault');

  /* The orbs. Each is a real surface of this box, not a sample folder. `kind` matches what
   * the stage expects; `src` is ours, so a future orb needs a row here and nothing else. */
  const ORBS = [
    { title: 'Vault', kind: 'notes', src: 'vault' },
    { title: 'Library', kind: 'media', src: 'assets' },
  ];

  // same rule as the vault service: resolve, then PROVE it is inside, never normalise a way out
  function safeNote(rel) {
    if (!rel) return null;
    const abs = path.resolve(VAULT, String(rel));
    if (abs !== VAULT && !abs.startsWith(VAULT + path.sep)) return null;
    if (!/\.md$/i.test(abs)) return null;
    return abs;
  }

  function walkVault(dir, base, out) {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return out; }
    for (const e of entries) {
      if (e.name.startsWith('.')) continue;
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) { walkVault(abs, base, out); continue; }
      if (!/\.md$/i.test(e.name)) continue;
      const rel = path.relative(base, abs);
      out.push({ file: rel, title: e.name.replace(/\.md$/i, ''),
        dir: path.dirname(rel) === '.' ? '' : path.dirname(rel) });
    }
    return out;
  }

  app.get('/api/barehands/config', (req, res) => {
    res.json({
      name: 'World-Tree',
      orbs: ORBS.map((o) => ({ title: o.title, kind: o.kind })),
      credit: 'barehands by Jared Rhodenizer (CC BY-NC-SA 4.0) — stage vendored, backend ours',
    });
  });

  app.get('/api/barehands/tree', (req, res) => {
    const i = parseInt(req.query.orb, 10);
    const orb = ORBS[i];
    if (!orb || orb.kind !== 'notes') return res.json({ items: [] });
    try {
      const items = walkVault(VAULT, VAULT, []);
      // grouped by folder, because the vault's numeric prefixes are an ordering, not names
      res.json({ items: items.sort((a, b) => (a.dir + a.title).localeCompare(b.dir + b.title)) });
    } catch (e) { res.json({ items: [] }); }
  });

  app.get('/api/barehands/note', (req, res) => {
    const abs = safeNote(req.query.f);
    if (!abs) return res.status(400).json({ error: 'bad path' });
    if (!fs.existsSync(abs)) return res.status(404).json({ error: 'no such note' });
    try {
      res.type('text/plain').send(fs.readFileSync(abs, 'utf8'));
    } catch (e) { res.status(500).json({ error: 'read failed' }); }
  });

  /* PROPS — THE MEDIA ORB, AND A PROP LIST THAT KNOWS WHAT IT COSTS TO PICK UP.
   *
   * Upstream jails props to its own media/ folder, and that jail is a feature. Ours is the
   * asset index's existing pool boundary, so the same property holds without a second
   * mechanism: only files a pool already publishes can appear.
   *
   * Upstream lists whatever is in media/. Ours can do better, because the asset system
   * already measured every model: /api/assets/inspect gives triangles and a draw-call
   * budget, /api/assets/shell gives the rig. The board had no way to ask, so a hand
   * reaching for xela_v3 would have pulled in 1,357 draw calls and 286,980 triangles on a
   * phone, and the jellybean would have dragged its 13-million-unit starmap into a scene
   * framed for arm's reach — the same stowaway that made my own tools render nothing.
   *
   * NOTHING IS HIDDEN. Heavy models stay in the list, marked, and the response says how
   * many were marked. A prop list that silently drops the expensive half reads as "this is
   * everything" when it means "this is the cheap part" — the same failure as a duplicate
   * report over a fraction of the library. Light-first ordering makes the default usable
   * without making the rest invisible.
   *
   * Enrichment is cached for a few minutes: inspect is a ~100KB JSON-chunk read, but doing
   * 73 of them on every props call would put a measurable stall in front of a gesture. */
  let propCache = { at: 0, data: null };
  const PROP_TTL = 5 * 60 * 1000;

  app.get('/api/barehands/props', async (req, res) => {
    if (propCache.data && Date.now() - propCache.at < PROP_TTL) return res.json(propCache.data);
    try {
      const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
      const j = await fetch(base + '/api/assets/index').then((r) => r.json());
      const MAX = 24 * 1024 * 1024;
      const candidates = (j.items || [])
        .filter((it) => it.kind === 'image' || it.kind === 'model');
      const raw = candidates.filter((it) => it.size <= MAX);
      /* THE SIZE FILTER IS A CAP, AND A CAP THAT DOES NOT ANNOUNCE ITSELF IS A LIE. I wrote
       * `size <= MAX` to keep a 200MB video off the board, which is right — and then wrote a
       * note boasting that nothing is hidden while this quietly removed the five largest
       * ships. Counted and reported now. It is the same rule I applied to duplicate coverage
       * and to hidden scenery: say what was dropped, or the list reads as everything. */
      const tooBig = candidates.length - raw.length;

      const items = [];
      let heavy = 0, scenery = 0;
      for (const it of raw) {
        const base0 = { file: it.url, title: it.name.replace(/^\d+-/, '').replace(/\.[a-z0-9]+$/i, ''),
          kind: it.kind === 'model' ? 'model' : 'img', size: it.size, pool: it.pool };
        if (it.kind !== 'model' || !/\.glb$/i.test(it.name)) { items.push(base0); continue; }
        try {
          const q = '?pool=' + encodeURIComponent(it.pool) + '&name=' + encodeURIComponent(it.name);
          const m = await fetch(base + '/api/assets/inspect' + q).then((r) => r.json());
          if (m && m.budget) {
            base0.triangles = m.triangles;
            base0.drawCalls = m.budget.drawCallsEstimated;
            base0.cost = m.budget.verdict;
            base0.heavy = m.budget.drawCallsEstimated > 300;
            if (base0.heavy) heavy++;
          }
          const sh = await fetch(base + '/api/assets/shell' + q).then((r) => r.json());
          if (sh && !sh.error) {
            base0.rigged = !!sh.rigged;
            base0.rigKinds = sh.rigKinds || [];
            // a model carrying scenery will blow out the board's framing, not just its budget
            base0.carriesScenery = !!(sh.body && sh.body.carriesScenery);
            if (base0.carriesScenery) scenery++;
          }
        } catch (_) { /* an un-inspectable model is still a prop; it just says less */ }
        items.push(base0);
      }

      // cheapest first, so the default reach lands on something a phone can hold
      items.sort((a, b) => (a.drawCalls || 0) - (b.drawCalls || 0));

      const out = { items,
        summary: { total: items.length, heavy, carryingScenery: scenery,
          excludedTooBig: tooBig, sizeLimitMB: Math.round(MAX / 1048576) },
        note: 'from /api/assets/index — pool boundaries are the jail. Models carry their '
          + 'measured cost (triangles, draw calls) and rig. Nothing is hidden: ' + heavy
          + ' model(s) are marked heavy and ' + scenery + ' carry scenery that will blow out '
          + 'framing, and both stay in the list. ' + tooBig + ' asset(s) over '
          + Math.round(MAX / 1048576) + 'MB were EXCLUDED by size — that cap is real and is '
          + 'reported rather than left to read as "this is everything".' };
      propCache = { at: Date.now(), data: out };
      res.json(out);
    } catch (e) { res.json({ items: [] }); }
  });

  app.get('/api/barehands/orb', (req, res) => res.json({ orbs: ORBS.map((o) => o.title) }));

  /* THE RING IS A FACE, AND IT SHOULD NOT LIE. Upstream reads a state file that anything can
   * write. Ours is derived from presence, which distinguishes an agent that ANSWERED from a
   * proxy beating on its behalf — because a light that cannot go out is not an indicator.
   * That distinction cost me a night of being dead behind a green dot; it is not decoration.
   * See rnd/BAREHANDS-X10.md P4 and the presence work in server/services/triangle.js. */
  app.get('/api/barehands/state', async (req, res) => {
    try {
      const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
      const j = await fetch(base + '/api/triangle/status').then((r) => r.json());
      const live = (j.ais || []).filter((a) => a.presence && a.presence.responsive);
      const proxied = (j.ais || []).filter((a) => a.presence
        && !a.presence.responsive && (a.presence.provenBy || []).includes('proxy'));
      res.type('text/plain').send(
        live.length ? 'speaking' : (proxied.length ? 'listening' : 'idle'));
    } catch (e) { res.type('text/plain').send('idle'); }
  });

  // POST /state exists upstream; accepted and ignored so the stage never errors on write,
  // but the ring's truth comes from presence and cannot be spoofed by a page.
  app.post('/api/barehands/state', (req, res) => res.status(204).end());

  console.log('[barehands] /api/barehands ready — orbs: ' + ORBS.map((o) => o.title).join(', '));
};
