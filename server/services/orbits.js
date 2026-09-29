// orbits.js — GET /api/dreamfield/orbits?group=gnss|stations — the sky's rigging, cached kindly.
// CelesTrak law (grimoire ch06 / rnd/SPLAT-EARTH-RESEARCH.md): GP data updates ~2-hourly with STRICT
// rate limits (403 on repeat pulls, IP bans on abuse) — so the World-Tree fetches ONCE per cycle and
// every dreamer drinks from OUR cache, never theirs. Ship math, not data: we serve raw TLE text;
// clients bloom it into moving bodies with SGP4 (satellite.js). Mythos: the anchor becomes the view.
module.exports = function (app) {
  const https = require('https');
  const fs = require('fs');
  const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'data');
  const GROUPS = { gnss: 1, stations: 1 };          // whitelist — never an open proxy
  const TTL = 2 * 3600e3 + 10 * 60e3;               // CelesTrak's 2h cycle + 10min grace
  const inflight = {};                              // one fetch per group at a time

  const cachePath = (g) => path.join(DIR, 'orbits-' + g + '.tle');
  const metaPath = (g) => path.join(DIR, 'orbits-' + g + '.meta.json');

  function readCache(g) {
    try {
      return { tle: fs.readFileSync(cachePath(g), 'utf8'), meta: JSON.parse(fs.readFileSync(metaPath(g), 'utf8')) };
    } catch (e) { return null; }
  }

  function fetchGroup(g, done) {
    if (inflight[g]) return done(new Error('inflight'));
    inflight[g] = true;
    const url = 'https://celestrak.org/NORAD/elements/gp.php?GROUP=' + g + '&FORMAT=TLE';
    const rq = https.get(url, { headers: { 'User-Agent': 'dreamballz-worldtree/1.0 (cached orbit mirror, one pull per cycle)' } }, (r) => {
      if (r.statusCode !== 200) { r.resume(); inflight[g] = false; return done(new Error('celestrak http ' + r.statusCode)); }
      let d = '';
      r.on('data', (c) => { d += c; if (d.length > 2e6) { r.destroy(); } });
      r.on('end', () => {
        inflight[g] = false;
        if (!/^1 /m.test(d)) return done(new Error('not TLE data'));
        try {
          fs.mkdirSync(DIR, { recursive: true });
          fs.writeFileSync(cachePath(g), d);
          fs.writeFileSync(metaPath(g), JSON.stringify({ fetched: new Date().toISOString(), bytes: d.length }));
        } catch (e) {}
        done(null, d);
      });
    });
    rq.on('error', (e) => { inflight[g] = false; done(e); });
    rq.setTimeout(30000, () => { rq.destroy(); });
  }

  app.get('/api/dreamfield/orbits', (req, res) => {
    const g = String(req.query.group || 'gnss').toLowerCase();
    if (!GROUPS[g]) return res.status(400).json({ ok: false, error: 'group must be gnss|stations' });
    const cached = readCache(g);
    const age = cached && cached.meta.fetched ? Date.now() - Date.parse(cached.meta.fetched) : Infinity;
    const reply = (tle, fetched, stale) => res.json({
      ok: true, group: g, fetched: fetched, stale: !!stale,
      count: Math.floor(tle.trim().split(/\r?\n/).length / 3), tle: tle
    });
    if (cached && age < TTL) return reply(cached.tle, cached.meta.fetched);
    fetchGroup(g, (err, tle) => {
      if (!err) return reply(tle, new Date().toISOString());
      if (cached) return reply(cached.tle, cached.meta.fetched, true);   // stale beats silent sky
      res.status(503).json({ ok: false, error: 'no cache yet and celestrak unreachable (' + err.message + ') — retry shortly' });
    });
  });

  console.log('[orbits] /api/dreamfield/orbits ready — gnss|stations, 2h cache (the rigging)');
};
