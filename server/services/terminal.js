const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');

module.exports = function(app, WORKSPACE_DIR) {
  let currentTerminalDir = WORKSPACE_DIR;

  function getPromptDirName() {
    if (currentTerminalDir === WORKSPACE_DIR) return '~/game-workspace';
    else if (currentTerminalDir.startsWith(WORKSPACE_DIR)) {
      const rel = path.relative(WORKSPACE_DIR, currentTerminalDir).replace(/\\/g, '/');
      return `~/game-workspace/${rel}`;
    } else return currentTerminalDir.replace(/\\/g, '/');
  }

  app.post('/api/terminal/execute', (req, res) => {
    const { command } = req.body;
    if (!command) return res.json({ output: '' });
    const cleanCmd = command.trim();
    if (cleanCmd === '') return res.json({ output: '' });
    if (cleanCmd === 'clear') return res.json({ output: 'CLEAR_SCREEN' });

    if (cleanCmd === 'help') {
      const output = `World-Tree OS Game Portal Shell Terminal - Available Actions:
  help                     Show this command instructions overview
  clear                    Wipe screen lines
  cd [directory]           Change active working directory on the host VPS
  [any bash command]       Runs real command on the remote VPS shell environment! (e.g. ls -la, pm2 list, node -v)`;
      return res.json({ output, currentDirName: getPromptDirName() });
    }

    if (cleanCmd === 'cd' || cleanCmd.startsWith('cd ')) {
      let target = cleanCmd === 'cd' ? WORKSPACE_DIR : cleanCmd.substring(3).trim();
      if (!target) target = WORKSPACE_DIR;
      let targetResolved = path.resolve(currentTerminalDir, target);
      if (fs.existsSync(targetResolved) && fs.statSync(targetResolved).isDirectory()) {
        currentTerminalDir = targetResolved;
        return res.json({ output: '', currentDirName: getPromptDirName() });
      } else {
        return res.json({ output: `cd: no such file or directory: ${target}`, currentDirName: getPromptDirName() });
      }
    }

    const shellOption = os.platform() === 'win32' ? 'powershell.exe' : '/bin/bash';
    exec(cleanCmd, { cwd: currentTerminalDir, timeout: 10000, shell: shellOption }, (error, stdout, stderr) => {
      let output = '';
      if (error) output = stderr || stdout || `Execution Error: ${error.message}`;
      else output = stdout || stderr || 'Command executed with no output.';
      res.json({ output, currentDirName: getPromptDirName() });
    });
  });

  // Cloud backup
  app.post('/api/cloud/backup', (req, res) => {
    const backupDir = path.join(WORKSPACE_DIR, 'backups');
    if (!fs.existsSync(backupDir)) fs.mkdirSync(backupDir, { recursive: true });
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupFile = path.join(backupDir, `backup-${timestamp}.json`);
    try {
      const files = fs.readdirSync(WORKSPACE_DIR);
      const backupData = { timestamp: new Date().toISOString(), files: {} };
      files.forEach(file => {
        const filePath = path.join(WORKSPACE_DIR, file);
        const stat = fs.statSync(filePath);
        if (stat.isFile()) backupData.files[file] = fs.readFileSync(filePath, 'utf8');
      });
      fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
      res.json({ success: true, filename: `backups/backup-${timestamp}.json` });
    } catch (err) {
      res.status(500).json({ success: false, error: err.message });
    }
  });
};
