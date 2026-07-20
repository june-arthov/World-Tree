#!/usr/bin/env node
const { execSync } = require('child_process');
const fs = require('fs');

const INTERVAL = 60000;
const LOG = '/tmp/ambient-agent.log';
const STATUS_FILE = '/tmp/ecosystem-status.json';
const CRITICAL_SERVICES = ['blenderz', 'dashboard', 'dingdong', 'scene-watcher'];

function log(msg) {
  const ts = new Date().toISOString();
  const line = '[' + ts + '] ' + msg;
  console.log(line);
  fs.appendFileSync(LOG, line + '\n');
}

function checkDisk() {
  try {
    var out = execSync("df -h / | tail -1 | awk '{print $5}'", { encoding: 'utf-8' }).trim();
    return parseInt(out) || 0;
  } catch (e) { return -1; }
}

function checkMemory() {
  try {
    var out = execSync("free -m | awk '/Mem:/{printf \"%.0f\", $3*100/$2}'", { encoding: 'utf-8' }).trim();
    return parseInt(out) || 0;
  } catch (e) { return -1; }
}

function checkBLEEVR() {
  try {
    var out = execSync("curl -s -X POST http://127.0.0.1:3181/api/mcp -H 'Content-Type: application/json' -d '{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"ping\"}' --max-time 10 2>/dev/null", { encoding: 'utf-8' });
    var resp = JSON.parse(out);
    return resp.result && resp.result.pong ? { online: true } : { online: false, error: resp.error || 'unknown' };
  } catch (e) { return { online: false, error: e.message }; }
}

function checkPM2() {
  try {
    var out = execSync('pm2 jlist 2>/dev/null', { encoding: 'utf-8' });
    var processes = JSON.parse(out);
    var status = {};
    for (var i = 0; i < processes.length; i++) {
      var p = processes[i];
      var name = p.name;
      var isOnline = p.pm2_env.status === 'online';
      var memory = p.monit ? (p.monit.memory / 1024 / 1024).toFixed(1) + 'MB' : '?';
      status[name] = { online: isOnline, memory: memory, restarts: p.pm2_env.restart_time || 0 };
      if (!isOnline && CRITICAL_SERVICES.indexOf(name) >= 0) {
        log('RESTARTING: ' + name);
        try { execSync('pm2 restart ' + name, { encoding: 'utf-8' }); log('Restarted: ' + name); }
        catch (e) { log('Failed to restart ' + name + ': ' + e.message); }
      }
    }
    return status;
  } catch (e) { log('PM2 check failed: ' + e.message); return {}; }
}

function checkNginx() {
  try {
    var out = execSync("curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1/blenderz/ --max-time 5 2>/dev/null", { encoding: 'utf-8' });
    return out === '200' || out === '301' || out === '302';
  } catch (e) { return false; }
}

function scanScenes() {
  try {
    if (!fs.existsSync('/var/www/scenes')) return 0;
    return fs.readdirSync('/var/www/scenes').filter(function(f) { return f.endsWith('.glb') || f.endsWith('.gltf'); }).length;
  } catch (e) { return 0; }
}

function tick() {
  var disk = checkDisk();
  var mem = checkMemory();
  var pm2 = checkPM2();
  var nginx = checkNginx();
  var bleevr = checkBLEEVR();
  var scenes = scanScenes();

  var onlineCount = 0, totalCount = 0;
  for (var k in pm2) { totalCount++; if (pm2[k].online) onlineCount++; }

  // Write status file for blenderz /status.json endpoint
  var statusFile = {
    timestamp: new Date().toISOString(),
    bleevr: bleevr,
    services: pm2,
    disk_pct: disk,
    mem_pct: mem,
    nginx: nginx,
    scenes_count: scenes,
    online: onlineCount,
    total: totalCount,
  };
  try { fs.writeFileSync(STATUS_FILE, JSON.stringify(statusFile, null, 2)); } catch(e) {}

  log('SUMMARY: PM2 ' + onlineCount + '/' + totalCount + ' | Nginx ' + (nginx ? 'OK' : 'DOWN') + ' | BLEEVR ' + (bleevr.online ? 'OK' : 'DOWN') + ' | Disk ' + disk + '% | Mem ' + mem + '% | Scenes ' + scenes);
}

log('Ambient Agent started');
tick();
setInterval(tick, INTERVAL);
process.on('SIGTERM', function() { log('Shutting down'); process.exit(0); });
