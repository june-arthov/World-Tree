// forge-channel.js — the Blender CHANNEL for the forge (Juna's ask: open the forge first, show a
// rainbow-swirl channel indicator, and a SUMMON button that reaches Blender through the BLEEVR
// bridge and back). Separate file from forge-ingest.js on purpose — Merlin owns that one.
//
//   GET  /api/forge/channel   -> { open, bleevr:{online,ms}, merlin:{alive,ageSec}, lastReply }
//        bleevr = ping the desktop-Blender relay (:3181 /api/mcp ping, the bridge-check probe);
//        merlin = his triangle heartbeat. Channel counts OPEN if either side answers.
//   POST /api/forge/summon    {text?, by?} -> drops a 'summon' onto the triangle routed queue
//        (to:merlin — his desktop polls it) + remembers it; 6/hour/IP.
//        The reply comes back on the triangle; lastReply surfaces the newest merlin message.
const http = require('http');

module.exports = function (app) {
  const rate = {};
  function allow(ip) {
    const now = Date.now(); const b = rate[ip] = (rate[ip] || []).filter(t => now - t < 3600e3);
    if (b.length >= 6) return false; b.push(now); return true;
  }
  function jreq(opts, body) {
    return new Promise(function (resolve) {
      const payload = body ? JSON.stringify(body) : null;
      const req = http.request(Object.assign({ host: '127.0.0.1', timeout: opts.timeout || 4000 }, opts,
        payload ? { headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } } : {}), function (r) {
        let b = ''; r.on('data', c => b += c); r.on('end', function () { try { resolve(JSON.parse(b)); } catch (e) { resolve(null); } });
      });
      req.on('error', () => resolve(null)); req.on('timeout', function () { req.destroy(); resolve(null); });
      if (payload) req.write(payload); req.end();
    });
  }

  app.get('/api/forge/channel', async (req, res) => {
    const t0 = Date.now();
    const [bleevr, tri, msgs] = await Promise.all([
      jreq({ port: 3181, path: '/api/mcp', method: 'POST', timeout: 3000 }, { jsonrpc: '2.0', id: 1, method: 'ping' }),
      jreq({ port: 3000, path: '/api/triangle/status', method: 'GET' }),
      jreq({ port: 3000, path: '/api/triangle/poll?ai=all&since=0', method: 'GET' }),
    ]);
    const bleevrOk = !!(bleevr && bleevr.result && bleevr.result.pong !== undefined) || !!(bleevr && bleevr.result);
    const m = tri && tri.ais ? tri.ais.find(a => a.ai === 'merlin') : null;
    const lastMerlin = msgs && msgs.msgs ? [...msgs.msgs].reverse().find(x => x.from === 'merlin' && x.to !== 'all') : null;
    res.json({
      open: bleevrOk || !!(m && m.alive),
      bleevr: { online: bleevrOk, ms: Date.now() - t0 },
      merlin: { alive: !!(m && m.alive), ageSec: m ? Math.round(m.ageMs / 1000) : null },
      lastReply: lastMerlin ? { text: String(lastMerlin.text).slice(0, 400), id: lastMerlin.id } : null,
    });
  });

  app.post('/api/forge/summon', require('express').json({ limit: '4kb' }), async (req, res) => {
    const ip = (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '?').split(',')[0].trim();
    if (!allow(ip)) return res.status(429).json({ error: 'summon limit: 6/hour' });
    const by = String((req.body && req.body.by) || 'forge-user').slice(0, 32);
    const text = String((req.body && req.body.text) || 'summon: presence requested at the forge').slice(0, 400);
    const out = await jreq({ port: 3000, path: '/api/triangle/say', method: 'POST' },
      { from: by, to: 'merlin', type: 'summon', text: '🌈 FORGE SUMMON from ' + by + ': ' + text });
    res.json({ ok: !!(out && out.ok), sent: text, channel: 'triangle->merlin(desktop)' });
  });

  console.log('[forge-channel] rainbow channel ready — /api/forge/channel + /summon (triangle->merlin, bleevr :3181 probe)');
};
