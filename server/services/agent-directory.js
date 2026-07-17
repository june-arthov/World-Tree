// Agent Directory — Triangle API → Mesh service book bridge
const fs = require('fs');
const http = require('http');

const DIRECTORY_FILE = '/var/run/mjolnir/directory.json';
const SYNC_INTERVAL = 15000;

const AGENT_EMOJI = {
  'percy':'🐝','drxr':'🩺','merlin':'⚔️','alethia':'🔥',
  'merlin-vps':'⚔️','merlin-wsl':'⚔️','xibu-wsl':'👤','hermes-wsl':'🔮'
};

module.exports = function(app) {
  function fetchAndSync() {
    const req = http.get('http://127.0.0.1:3000/api/triangle/status', (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try {
          const triangle = JSON.parse(body);
          const dir = JSON.parse(fs.existsSync(DIRECTORY_FILE) ? 
            fs.readFileSync(DIRECTORY_FILE, 'utf8') : '{"services":[]}');
          
          dir.services = (dir.services || []).filter(s => 
            !['percy','drxr','merlin','alethia','merlin-vps','merlin-wsl','xibu-wsl','hermes-wsl','nemoclaw'].includes(s.name)
          );
          
          const now = Date.now();
          let count = 0;
          for (const ai of (triangle.ais || [])) {
            if (!ai.alive) continue;
            const name = ai.ai;
            if (name.startsWith('anchor-') || name.length < 3) continue;
            const ageMs = now - new Date(ai.time).getTime();
            if (ageMs > 120000) continue;
            
            dir.services.push({
              name, hostname: name + '.dreamballz.com', ip: '72.62.121.139',
              port: 443, protocol: 'https',
              txt: {
                type: 'ai-agent',
                emoji: AGENT_EMOJI[name] || '🤖',
                status: 'online',
                note: (ai.note || '').slice(0, 80),
                tokens: String(ai.tokens || 0),
                age_seconds: String(Math.round(ageMs / 1000))
              }
            });
            count++;
          }
          
          dir.updated = new Date().toISOString();
          fs.writeFileSync(DIRECTORY_FILE, JSON.stringify(dir, null, 2));
          if (count > 0) console.log('[AgentDir] Synced ' + count + ' agents to mesh');
        } catch(e) { console.error('[AgentDir] Error:', e.message); }
      });
    });
    req.on('error', () => {});
    req.end();
  }

  setTimeout(fetchAndSync, 2000);
  setInterval(fetchAndSync, SYNC_INTERVAL);

  app.post('/api/station/agent-sync', (req, res) => {
    fetchAndSync();
    res.json({ success: true });
  });

  console.log('[AgentDir] Registered — triangle API → mesh agent sync');
};
