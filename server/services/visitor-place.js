// visitor-place.js — GET /api/dreamfield/where — WHERE THE VISITOR IS, coarsely and privately.
//
// Master: "Implement rotation based on visitors' IP addresses." So the dreamfield arrives above YOUR own
// patch of the Earth rather than always above Bali. The globe's own rotation is untouched — that follows the
// clock and the IAU prime meridian, as it must — what turns is the CAMERA, to put your location under it.
//
// PRIVACY, deliberately, because this is a production box with real users and an IP is personal data:
//   • the lookup happens SERVER-side, so a visitor's browser never talks to a geolocation provider and no
//     third party learns who is looking at the page;
//   • only the /24 PREFIX is ever used or stored — the last octet is zeroed before the query leaves this
//     box, so the provider sees 203.0.113.0 rather than the visitor's actual address. City-level accuracy
//     is unaffected: geolocation databases are organised by netblock, not by host;
//   • nothing identifying is written to disk. The cache file holds prefixes and coarse coordinates, and it
//     is the reason this honours the rate-limit law in CLAUDE.md: one third-party call per /24 ever, not
//     one per visitor per load.
//
// FALLBACK, always: private, loopback and unresolvable addresses return Bali — master's own reference point,
// and the anchor the legacy field used — flagged with source:'default' so the client never mistakes a
// fallback for a fix.
module.exports = function (app) {
  const http = require('http');
  const fs = require('fs');
  const path = require('path');

  const DIR = path.join(__dirname, '..', '..', 'data', 'visitor');
  const CACHE = path.join(DIR, 'prefix-places.json');
  const BALI = { latDeg: -8.525464, lonDeg: 115.256483, city: 'Bali', country: 'Indonesia', tzOffsetHours: 8 };
  const TTL_MS = 90 * 86400e3;        // a netblock's city does not move; 90 days is conservative
  const inflight = {};

  let cache = {};
  try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch (e) { cache = {}; }
  function persist() {
    try {
      fs.mkdirSync(DIR, { recursive: true });
      fs.writeFileSync(CACHE, JSON.stringify(cache));
    } catch (e) { /* a cache miss is survivable; a crash is not */ }
  }

  // ── pure helpers, exported for the test ─────────────────────────────────────────────────────
  // The client's address as nginx reports it. X-Forwarded-For may be a chain; the first entry is the client.
  function clientIp(req) {
    const fwd = req.headers['x-forwarded-for'];
    const raw = (fwd ? String(fwd).split(',')[0] : (req.socket && req.socket.remoteAddress) || '').trim();
    return raw.replace(/^::ffff:/, '');          // unwrap IPv4-mapped IPv6
  }
  // Truncate to the /24 prefix. This is BOTH the cache key and what is sent onward, so a visitor's exact
  // address never leaves this machine.
  function prefixOf(ip) {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.\d{1,3}$/.exec(ip);
    if (!m) return null;
    return m[1] + '.' + m[2] + '.' + m[3] + '.0';
  }
  // Addresses that cannot be geolocated: loopback, RFC1918, link-local, CGNAT.
  function isPrivate(ip) {
    if (!ip) return true;
    if (ip === '::1' || ip.startsWith('fe80:') || ip.startsWith('fc') || ip.startsWith('fd')) return true;
    const p = ip.split('.').map(Number);
    if (p.length !== 4 || p.some(isNaN)) return true;
    if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    return false;
  }
  // Longitude → a rough UTC offset, used only when the provider gives no timezone. 15° per hour.
  function offsetFromLongitude(lonDeg) {
    return Math.round(lonDeg / 15);
  }

  function lookup(prefix) {
    if (inflight[prefix]) return inflight[prefix];
    inflight[prefix] = new Promise((resolve) => {
      // HTTP, not HTTPS: this provider's free tier answers {"status":"fail"} over TLS (verified from this
      // box). Ordinarily that would be unacceptable, but the entire payload is a TRUNCATED /24 prefix and a
      // city name — nothing personal is in flight, because the visitor's real address was discarded before
      // this call was built. If the endpoint is ever given a full address, this must become HTTPS first.
      const url = 'http://ip-api.com/json/' + prefix + '?fields=status,country,city,lat,lon,timezone,offset';
      const req = http.get(url, { timeout: 4000 }, (r) => {
        let body = '';
        r.on('data', (c) => { body += c; if (body.length > 4096) r.destroy(); });
        r.on('end', () => {
          try {
            const j = JSON.parse(body);
            if (j.status === 'success' && isFinite(j.lat) && isFinite(j.lon)) {
              resolve({
                latDeg: +Number(j.lat).toFixed(3),      // three decimals ≈ 100 m: coarse on purpose
                lonDeg: +Number(j.lon).toFixed(3),
                city: j.city || null, country: j.country || null,
                tzOffsetHours: isFinite(j.offset) ? j.offset / 3600 : offsetFromLongitude(j.lon),
                timezone: j.timezone || null
              });
              return;
            }
          } catch (e) { /* fall through */ }
          resolve(null);
        });
      });
      req.on('timeout', () => { req.destroy(); resolve(null); });
      req.on('error', () => resolve(null));
    }).then((v) => { delete inflight[prefix]; return v; });
    return inflight[prefix];
  }

  app.get('/api/dreamfield/where', (req, res) => {
    const ip = clientIp(req);
    const prefix = prefixOf(ip);
    const reply = (place, source, extra) => {
      res.set('Cache-Control', 'private, max-age=600');
      res.json(Object.assign({
        latDeg: place.latDeg, lonDeg: place.lonDeg,
        city: place.city || null, country: place.country || null,
        tzOffsetHours: place.tzOffsetHours,
        timezone: place.timezone || null,
        source: source,
        note: 'located from the /24 prefix only — the full address never leaves the server'
      }, extra || {}));
    };

    if (isPrivate(ip) || !prefix) return reply(BALI, 'default');

    const hit = cache[prefix];
    if (hit && Date.now() - hit.at < TTL_MS) return reply(hit.place, 'cache');

    lookup(prefix).then((place) => {
      if (!place) return reply(BALI, 'default');
      cache[prefix] = { at: Date.now(), place: place };
      persist();
      reply(place, 'lookup');
    }).catch(() => reply(BALI, 'default'));
  });

  // exported so test/ can check the pure parts without a network or a request
  return { clientIp, prefixOf, isPrivate, offsetFromLongitude, BALI };
};
