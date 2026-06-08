const path = require('path');
const fs = require('fs');
const os = require('os');
const { execSync } = require('child_process');
const { WORKSPACE_DIR } = require('../config');

// CPU tracking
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
      const match = content.match(/^PRETTY_NAME="?([^"\n]+)"?/m);
      if (match) return match[1];
    }
  } catch (e) { console.error('Error reading OS release:', e); }
  return null;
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

    const networkTx = Math.floor(Math.random() * 50) + 10;
    const networkRx = Math.floor(Math.random() * 300) + 50;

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
      ram: { used: (usedMem/(1024*1024*1024)).toFixed(2), total: (totalMem/(1024*1024*1024)).toFixed(2), percentage: ramPercentage },
      disk: { used: diskUsed, total: diskTotal, percentage: diskPercentage },
      network: { tx: networkTx, rx: networkRx },
      loadAverage: os.loadavg(),
      platform: platformName,
      uptime: Math.round(os.uptime())
    });
  });
};

module.exports.getCpuMetrics = getCpuMetrics;
module.exports.getDiskSpaceLinux = getDiskSpaceLinux;
module.exports.getOSLinux = getOSLinux;
