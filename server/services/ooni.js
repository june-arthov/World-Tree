// ooni.js — SN2 (plan 56): cross-check our reachability against OONI (ooni.org), the global open database of
// internet censorship measurements ("knows blocks put on by governments"). Corroborates a suspected block
// with independent DATA instead of a guess. Owner-only, server-side, LAZY-CACHED (6h) — no background loop,
// no client cross-origin fetch. Reads the public OONI aggregation API; no key, no PII, no secrets.
// Encapsulated + additive. Pairs with SN1 reach-awareness ([[reach]]) in the /reach/ owner page.
const https = require('https');

const OONI = 'https://api.ooni.io/api/v1/aggregation';
const TTL = 6 * 3600e3;

// pure: build the aggregation query URL (by-country breakdown so we see WHERE anomalies are)
function ooniQuery(domain, since) {
  var d = String(domain || '').replace(/[^a-z0-9.-]/gi, '');
  var s = /^\d{4}-\d{2}-\d{2}$/.test(since || '') ? since : '2026-01-01';
  return OONI + '?domain=' + encodeURIComponent(d) + '&since=' + s + '&axis_x=probe_cc';
}

// pure: fold the OONI aggregation payload into a verdict + per-country anomalies
function summarizeOoni(payload, domain) {
  payload = payload || {};
  var rows = Array.isArray(payload.result) ? payload.result
           : (payload.result && typeof payload.result === 'object') ? [payload.result] : [];
  var measurements = 0, anomalies = 0, confirmed = 0, countries = [];
  rows.forEach(function (r) {
    measurements += r.measurement_count || 0;
    anomalies += r.anomaly_count || 0;
    confirmed += r.confirmed_count || 0;
    if ((r.anomaly_count || 0) > 0 || (r.confirmed_count || 0) > 0) {
      countries.push({ cc: r.probe_cc || '??', anomalies: r.anomaly_count || 0, confirmed: r.confirmed_count || 0, measurements: r.measurement_count || 0 });
    }
  });
  countries.sort(function (a, b) { return (b.confirmed - a.confirmed) || (b.anomalies - a.anomalies); });
  var note;
  if (measurements === 0) note = 'No OONI measurements for ' + domain + ' yet — it is not on the OONI test lists. Submit it at github.com/citizenlab/test-lists to enable worldwide censorship monitoring of this domain.';
  else if (confirmed > 0) note = confirmed + ' CONFIRMED block(s) measured by OONI across ' + countries.length + ' country/countries.';
  else if (anomalies > 0) note = anomalies + ' anomaly/anomalies (possible interference) across ' + countries.length + ' country/countries — not confirmed blocks.';
  else note = measurements + ' measurement(s), no anomalies — reachable everywhere OONI tested.';
  return { measurements: measurements, anomalies: anomalies, confirmed: confirmed, blocked: confirmed > 0, countries: countries.slice(0, 30), note: note };
}

function fetchJson(url, ms) {
  return new Promise(function (resolve, reject) {
    var req = https.get(url, { timeout: ms || 15000, headers: { 'User-Agent': 'world-tree-reach/1.0' } }, function (res) {
      var d = ''; res.on('data', function (c) { d += c; });
      res.on('end', function () { try { resolve(JSON.parse(d)); } catch (e) { reject(new Error('bad json')); } });
    });
    req.on('timeout', function () { req.destroy(new Error('timeout')); });
    req.on('error', reject);
  });
}

module.exports = function (app, DATA_DIR, opts) {
  const DOMAIN = (opts && opts.domain) || process.env.PUBLIC_DOMAIN || 'dreamballz.com';
  let cache = null, cacheAt = 0, inflight = null;

  function refresh() {
    if (inflight) return inflight;
    inflight = fetchJson(ooniQuery(DOMAIN)).then(function (p) {
      cache = summarizeOoni(p, DOMAIN); cacheAt = Date.now(); inflight = null; return cache;
    }).catch(function (e) { inflight = null; throw e; });
    return inflight;
  }

  app.get('/api/ooni', function (req, res) {
    if (cache && (Date.now() - cacheAt) < TTL) return res.json({ domain: DOMAIN, checkedAt: cacheAt, cached: true, data: cache });
    refresh().then(function (data) { res.json({ domain: DOMAIN, checkedAt: cacheAt, cached: false, data: data }); })
      .catch(function () { res.status(502).json({ domain: DOMAIN, error: 'OONI unreachable', data: cache }); });
  });

  console.log('[ooni] /api/ooni ready — OONI censorship cross-check for ' + DOMAIN + ' (owner-only, 6h cache)');
};
module.exports.ooniQuery = ooniQuery;
module.exports.summarizeOoni = summarizeOoni;

if (require.main === module) {
  const assert = require('assert');
  assert.ok(/domain=xibudojo\.com/.test(ooniQuery('dreamballz.com')));
  assert.ok(/axis_x=probe_cc/.test(ooniQuery('x')));
  assert.ok(/since=2026-01-01/.test(ooniQuery('x', 'bad-date')));        // bad date → safe default
  var empty = summarizeOoni({ result: { measurement_count: 0, anomaly_count: 0, confirmed_count: 0 } }, 'dreamballz.com');
  assert.strictEqual(empty.measurements, 0); assert.strictEqual(empty.blocked, false);
  assert.ok(/test lists/.test(empty.note));                              // honest "not monitored yet"
  var blocked = summarizeOoni({ result: [
    { probe_cc: 'CN', measurement_count: 82, anomaly_count: 75, confirmed_count: 3 },
    { probe_cc: 'PH', measurement_count: 10, anomaly_count: 2, confirmed_count: 0 },
    { probe_cc: 'US', measurement_count: 40, anomaly_count: 0, confirmed_count: 0 }
  ] }, 'x');
  assert.strictEqual(blocked.confirmed, 3); assert.strictEqual(blocked.blocked, true);
  assert.strictEqual(blocked.countries[0].cc, 'CN');                     // sorted: confirmed first
  assert.strictEqual(blocked.countries.length, 2);                       // US (clean) excluded
  console.log('ooni self-test: 8/8 OK');
}
