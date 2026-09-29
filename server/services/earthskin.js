// earthskin.js — GET /api/dreamfield/earthskin?date=YYYY-MM-DD — the living Earth, one day per skin.
// NASA GIBS law (grimoire ch06 / rnd/SPLAT-EARTH-RESEARCH.md): 1,000+ layers, plain OGC WMS, no key,
// effectively CC0 with derivatives allowed — the open antithesis of the poisoned tiles. We pull ONE
// whole-earth MODIS TrueColor frame per requested day, cache it forever (a finished day never changes),
// and the dreamfield wears real weather. Tau law: dates are slices; scrubbing days = scrubbing time.
module.exports = function (app) {
  const https = require('https');
  const fs = require('fs');
  const path = require('path');
  const DIR = path.join(__dirname, '..', '..', 'data', 'earthskin');
  const W = 2048, H = 1024;
  const inflight = {};

  function gibsUrl(date) {
    return 'https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi'
      + '?SERVICE=WMS&REQUEST=GetMap&VERSION=1.3.0'
      + '&LAYERS=MODIS_Terra_CorrectedReflectance_TrueColor'
      + '&CRS=CRS:84&BBOX=-180,-90,180,90'
      + '&WIDTH=' + W + '&HEIGHT=' + H + '&FORMAT=image/jpeg&TIME=' + date;
  }

  function valid(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
    const t = Date.parse(d + 'T00:00:00Z');
    return t > Date.parse('2020-01-01') && t < Date.now() + 86400e3;
  }

  app.get('/api/dreamfield/earthskin', (req, res) => {
    // default: yesterday UTC — today's satellite swaths are still being stitched
    const yesterday = new Date(Date.now() - 86400e3).toISOString().slice(0, 10);
    const d = String(req.query.date || yesterday);
    if (!valid(d)) return res.status(400).json({ ok: false, error: 'date must be YYYY-MM-DD (2020..today)' });
    const file = path.join(DIR, d + '.jpg');
    const send = () => { res.set('Cache-Control', 'public, max-age=86400'); res.type('jpeg'); fs.createReadStream(file).pipe(res); };
    if (fs.existsSync(file)) return send();
    if (inflight[d]) return setTimeout(() => fs.existsSync(file) ? send() : res.status(503).json({ ok: false, error: 'skin still weaving — retry' }), 4000);
    inflight[d] = true;
    fs.mkdirSync(DIR, { recursive: true });
    const rq = https.get(gibsUrl(d), (r) => {
      if (r.statusCode !== 200 || !/image/.test(String(r.headers['content-type']))) {
        r.resume(); inflight[d] = false;
        return res.status(502).json({ ok: false, error: 'gibs said ' + r.statusCode + ' ' + (r.headers['content-type'] || '') });
      }
      const tmp = file + '.part';
      const w = fs.createWriteStream(tmp);
      r.pipe(w);
      w.on('finish', () => { try { fs.renameSync(tmp, file); } catch (e) {} inflight[d] = false; send(); });
      w.on('error', () => { inflight[d] = false; try { fs.unlinkSync(tmp); } catch (e) {} res.status(500).json({ ok: false, error: 'cache write failed' }); });
    });
    rq.on('error', (e) => { inflight[d] = false; res.status(502).json({ ok: false, error: String(e.message || e) }); });
    rq.setTimeout(60000, () => rq.destroy());
  });

  console.log('[earthskin] /api/dreamfield/earthskin ready — GIBS MODIS TrueColor, cached per day (the living skin)');
};
