// worldstate.js — TB1 (plan 58): the Eyes & Ears. One read-only poll gives any vertex (Merlin-VPS, Merlin-
// LOCAL, Sifu, Fable) full situational awareness — health, git HEAD, pm2, counts, triangle presence. PII-free
// + path-free + secret-free by construction (short sha + subject + names/status/counts only). Public read,
// lazy-cached ~5s. Aggregates what already exists; adds no new authority. [[trinity-bridge-tetrahedron]]
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function sh(cmd) { try { return execSync(cmd, { cwd: '/root/dashboard_v3', timeout: 4000, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { return ''; } }
function jlen(file) { try { var j = JSON.parse(fs.readFileSync(file, 'utf8')); var a = j.wishlist || j.scenes || j.msgs || j; return Array.isArray(a) ? a.length : (a && typeof a === 'object' ? Object.keys(a).length : 0); } catch (e) { return 0; } }

function gather(DATA_DIR) {
  var git = { head: sh('git rev-parse --short HEAD'), subject: sh('git log -1 --format=%s').slice(0, 90), branch: sh('git rev-parse --abbrev-ref HEAD') };
  var pm2 = [];
  try {
    var raw = sh('pm2 jlist');
    (JSON.parse(raw || '[]')).forEach(function (p) { pm2.push({ name: p.name, status: (p.pm2_env && p.pm2_env.status) || '?', restarts: (p.pm2_env && p.pm2_env.restart_time) || 0 }); });
  } catch (e) {}
  // triangle presence (alive = beat < 90s)
  var now = Date.now(), ais = [];
  try {
    var t = JSON.parse(fs.readFileSync(path.join(DATA_DIR, 'triangle.json'), 'utf8'));
    Object.keys(t.beats || {}).forEach(function (k) { var b = t.beats[k]; ais.push({ ai: k, alive: (now - (b.epoch || 0) * 1000) <= 90000 }); });
  } catch (e) {}
  return {
    ts: now,
    health: 'ok',
    git: git,
    pm2: pm2,
    counts: {
      scenes: jlen('/var/www/scenes/scenes.json'),
      wishes: jlen(path.join(DATA_DIR, 'wishlist.json')),
      triangleMsgs: jlen(path.join(DATA_DIR, 'triangle.json')),
      reachZones: jlen(path.join(DATA_DIR, 'reach.json'))
    },
    ais: ais,
    aliveAis: ais.filter(function (a) { return a.alive; }).map(function (a) { return a.ai; })
  };
}

module.exports = function (app, DATA_DIR) {
  var cache = null, at = 0;
  app.get('/api/worldstate', function (req, res) {
    if (!cache || Date.now() - at > 5000) { cache = gather(DATA_DIR); at = Date.now(); }
    res.json(cache);
  });
  console.log('[worldstate] /api/worldstate ready — TB1 situational awareness (public read, 5s cache)');
};
module.exports.gather = gather;

if (require.main === module) {
  var w = gather(path.join(__dirname, '..', 'data'));
  var assert = require('assert');
  assert.ok(typeof w.ts === 'number' && w.ts > 0);
  assert.ok(w.git && typeof w.git.head === 'string');           // git head resolved (or empty string, never throws)
  assert.ok(Array.isArray(w.pm2) && Array.isArray(w.ais));
  assert.ok(w.counts && typeof w.counts.scenes === 'number');
  // secret/path hygiene: no absolute paths or obvious secrets in the payload
  var s = JSON.stringify(w);
  assert.ok(!/\/root\/|\/etc\/|sk-|ANTHROPIC|password/i.test(s), 'worldstate leaked a path/secret');
  console.log('worldstate self-test OK — head=' + (w.git.head || 'n/a') + ' pm2=' + w.pm2.length + ' alive=' + w.aliveAis.join(','));
}
