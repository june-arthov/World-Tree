// reach.js — SN1 reach-awareness (plan 56): KNOW when a whole cohort/region can't reach us (the VPN/PH
// case). SECURITY + ENCAPSULATION by design: clients self-report only their coarse TIMEZONE (e.g.
// "Asia/Manila") — NO IP geo-lookup, NO third-party call, NO PII. The store keeps only PER-TIMEZONE hourly
// COUNTS (never who), so a "region went dark" alert costs zero privacy. Public PII-free beacon (POST
// /api/reach); OWNER-ONLY aggregate (GET /api/reach/map, via requireAuth in index.js). Self-contained,
// additive — touches nothing of June's dashboard structure. data/reach.json. Node-testable helpers.
const fs = require('fs');
const path = require('path');

const HOUR = 3600e3, KEEP = 48;                 // keep 48 hourly buckets
function bucketHour(ts) { return Math.floor((ts || 0) / HOUR); }
function cleanTz(s) { s = String(s == null ? '' : s).replace(/[^A-Za-z0-9_\/+-]/g, '').slice(0, 40); return s || 'unknown'; }
// summarize one tz's {hour:count} → recent (this+last hour), baseline (avg of the prior up-to-12h), state
function summarize(hours, nowHour) {
  hours = hours || {};
  var recent = (hours[nowHour] || 0) + (hours[nowHour - 1] || 0);
  var prior = [], h;
  for (h = nowHour - 2; h >= nowHour - 13; h--) if (hours[h] != null) prior.push(hours[h]);
  var baseline = prior.length ? prior.reduce(function (a, b) { return a + b; }, 0) / prior.length : 0;
  var dropoff = baseline >= 3 && recent === 0;   // was steady, now silent = probable block
  return { recent: recent, baseline: +baseline.toFixed(1), present: recent > 0, dropoff: dropoff };
}

module.exports = function (app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'reach.json');
  let db = {};
  try { const j = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (j && typeof j === 'object') db = j; } catch (e) {}
  let saveT = null;
  function save() { clearTimeout(saveT); saveT = setTimeout(function () {
    var nowH = bucketHour(Date.now());
    Object.keys(db).forEach(function (tz) { Object.keys(db[tz].h || {}).forEach(function (hh) { if (nowH - (+hh) > KEEP) delete db[tz].h[hh]; }); });  // prune old
    try { fs.writeFileSync(FILE, JSON.stringify(db)); } catch (e) {}
  }, 2000); }

  // PII-free beacon: a client reports it CAN reach us + its coarse timezone. No IP stored.
  app.post('/api/reach', function (req, res) {
    var tz = cleanTz(req.body && req.body.tz), nowH = bucketHour(Date.now());
    var rec = db[tz] || (db[tz] = { h: {}, last: 0 });
    rec.h[nowH] = (rec.h[nowH] || 0) + 1; rec.last = Date.now();
    save();
    res.json({ ok: true });
  });

  // owner-only aggregate reach-map (auth-gated in index.js — NOT in the public allow-list)
  app.get('/api/reach/map', function (req, res) {
    var nowH = bucketHour(Date.now());
    var zones = Object.keys(db).map(function (tz) {
      var s = summarize(db[tz].h, nowH);
      return { tz: tz, recent: s.recent, baseline: s.baseline, present: s.present, dropoff: s.dropoff, last: db[tz].last };
    }).sort(function (a, b) { return b.recent - a.recent; });
    res.json({ now: Date.now(), zones: zones, dark: zones.filter(function (z) { return z.dropoff; }).map(function (z) { return z.tz; }) });
  });

  console.log('[reach] /api/reach ready — PII-free timezone reach-awareness (' + Object.keys(db).length + ' zones)');
};
module.exports.bucketHour = bucketHour;
module.exports.cleanTz = cleanTz;
module.exports.summarize = summarize;

if (require.main === module) {
  const assert = require('assert');
  assert.strictEqual(cleanTz('Asia/Manila'), 'Asia/Manila');
  assert.strictEqual(cleanTz('<script>'), 'script');
  assert.strictEqual(cleanTz(''), 'unknown');
  var nowH = 1000;
  var steady = {}; for (var i = 2; i <= 13; i++) steady[nowH - i] = 5;   // steady baseline, silent now
  var s = summarize(steady, nowH);
  assert.strictEqual(s.recent, 0); assert.ok(s.baseline >= 3); assert.strictEqual(s.dropoff, true);
  var live = {}; live[nowH] = 4; var s2 = summarize(live, nowH);
  assert.strictEqual(s2.present, true); assert.strictEqual(s2.dropoff, false);
  assert.strictEqual(summarize({}, nowH).dropoff, false);   // no baseline → no false alarm
  console.log('reach self-test: 7/7 OK');
}
