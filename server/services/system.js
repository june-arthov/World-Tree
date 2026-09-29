const path = require('path');
const fs = require('fs');
const os = require('os');
const { execSync } = require('child_process');
const { WORKSPACE_DIR } = require('../config');

// ── CPU tracking ─────────────────────────────────────────────────────────────
let lastCpuMetrics = getCpuMetrics();

function getCpuMetrics() {
  const cpus = os.cpus();
  let totalIdle = 0, totalTick = 0;
  cpus.forEach(cpu => {
    for (let type in cpu.times) totalTick += cpu.times[type];
    totalIdle += cpu.times.idle;
  });
  return { totalIdle, totalTick };
}

// per-core CPU tracking (SkillFishOS Monitor: per-core load, from real /proc ticks, delta over calls)
let lastCores = null;
function getCoresMetrics() {
  const cpus = os.cpus();
  const now = cpus.map(c => {
    let idle = c.times.idle, tick = 0;
    for (let t in c.times) tick += c.times[t];
    return { idle, tick };
  });
  let out = null;
  if (lastCores && lastCores.length === now.length) {
    out = now.map((c, i) => {
      const dIdle = c.idle - lastCores[i].idle, dTick = c.tick - lastCores[i].tick;
      return dTick > 0 ? Math.min(100, Math.max(0, Math.round(100 * (1 - dIdle / dTick)))) : 0;
    });
  }
  lastCores = now;
  return out;
}

function getDiskSpaceLinux() {
  try {
    const stdout = execSync('df -BG /').toString();
    const lines = stdout.trim().split('\n');
    if (lines.length >= 2) {
      const parts = lines[1].replace(/\s+/g, ' ').split(' ');
      const total = parseInt(parts[1]);
      const used = parseInt(parts[2]);
      return { total, used, percentage: Math.round((used / total) * 100) };
    }
  } catch (e) { console.error('Error reading disk space:', e); }
  return null;
}

function getOSLinux() {
  try {
    if (fs.existsSync('/etc/os-release')) {
      const content = fs.readFileSync('/etc/os-release', 'utf8');
      const match = content.match(/^PRETTY_NAME="?([^"\n]+)"/m);
      if (match) return match[1];
    }
  } catch (e) { console.error('Error reading OS release:', e); }
  return null;
}

// real cumulative network bytes from /proc/net/dev (summed over interfaces) — never fabricated
function getNetBytes() {
  try {
    let rx = 0, tx = 0;
    fs.readFileSync('/proc/net/dev', 'utf8').split('\n').slice(2).forEach(line => {
      const m = line.trim().split(/\s+/);
      if (m.length < 10) return;
      rx += parseInt(m[1], 10); tx += parseInt(m[9], 10);
    });
    return { rx, tx };
  } catch (e) { return null; }
}

// live process count from /proc (numeric PIDs)
function getProcCount() {
  try { return fs.readdirSync('/proc').filter(n => /^\d+$/.test(n)).length; } catch (e) { return null; }
}

module.exports = function(app) {
  app.get('/api/system/stats', (req, res) => {
    const currentCpuMetrics = getCpuMetrics();
    const idleDiff = currentCpuMetrics.totalIdle - lastCpuMetrics.totalIdle;
    const totalDiff = currentCpuMetrics.totalTick - lastCpuMetrics.totalTick;
    lastCpuMetrics = currentCpuMetrics;
    let cpuPercentage = 0;
    if (totalDiff > 0) cpuPercentage = 100 * (1 - idleDiff / totalDiff);
    cpuPercentage = Math.min(100, Math.max(0, Math.round(cpuPercentage)));

    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const usedMem = totalMem - freeMem;
    const ramPercentage = Math.round((usedMem / totalMem) * 100);

    // REAL sensors — per-core load, network bytes, process count, node RSS (the SkillFishOS Monitor
    // standard: read the hardware, never invent it). The old Math.random network counters are gone.
    const cores = getCoresMetrics();
    const net = getNetBytes();
    const procs = getProcCount();
    const nodeMemMB = Math.round(process.memoryUsage().rss / (1024 * 1024));

    let diskTotal = 10, diskUsed = 9.15, diskPercentage = 92;
    if (os.platform() !== 'win32') {
      const diskInfo = getDiskSpaceLinux();
      if (diskInfo) { diskTotal = diskInfo.total; diskUsed = diskInfo.used; diskPercentage = diskInfo.percentage; }
    } else {
      ['cinematic_trailer.mp4', 'background_music.ogg', 'highres_textures.zip', 'backup_db_dump.sql'].forEach(f => {
        if (fs.existsSync(path.join(WORKSPACE_DIR, f))) diskUsed += 0.45;
      });
      diskPercentage = Math.round((diskUsed / diskTotal) * 100);
    }

    let platformName = os.platform()==='win32'?'Windows Server Host':'Linux Ubuntu LTS Host';
    if (os.platform()!=='win32') { const r = getOSLinux(); if (r) platformName = r; }

    res.json({
      cpu: cpuPercentage,
      cores: cores,           // per-core load (%) — real /proc ticks
      ram: { used: (usedMem/(1024*1024*1024)).toFixed(2), total: (totalMem/(1024*1024*1024)).toFixed(2), percentage: ramPercentage },
      disk: { used: diskUsed, total: diskTotal, percentage: diskPercentage },
      network: net,           // real cumulative bytes {rx, tx} from /proc/net/dev (null if unreadable)
      loadAverage: os.loadavg(),
      procs: procs,           // live process count
      nodeMemMB: nodeMemMB,   // this node's RSS — "is prod swelling?"
      platform: platformName,
      uptime: Math.round(os.uptime())
    });
  });
};

module.exports.getCpuMetrics = getCpuMetrics;
module.exports.getCoresMetrics = getCoresMetrics;
module.exports.getDiskSpaceLinux = getDiskSpaceLinux;
module.exports.getOSLinux = getOSLinux;
module.exports.getNetBytes = getNetBytes;
module.exports.getProcCount = getProcCount;
