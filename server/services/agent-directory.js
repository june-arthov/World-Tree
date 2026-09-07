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
  let syncing = false;      // re-entrancy guard — never overlap in-flight syncs
  let lastManual = 0;       // throttle the manual trigger (a looping caller must not hammer us)

  function fetchAndSync() {
    if (syncing) return;
    syncing = true;
    const req = http.get('http://127.0.0.1:3000/api/triangle/status', (res) => {
      let body = '';
      res.on('data', c => body += c);
      res.on('end', () => {
        try {
          const triangle = JSON.parse(body);
          const dir = JSON.parse(fs.existsSync(DIRECTORY_FILE) ? 
            fs.readFileSync(DIRECTORY_FILE, 'utf8') : '{"services":[]}');
          
          /* CLEAR BY KIND, NOT BY A HARDCODED ROSTER. This list named the agents that
           * existed when it was written, and every agent invented afterwards was pushed on
           * each sync and never removed. Measured 2026-08-19: /var/run/mjolnir/directory.json
           * held 181,981 entries across 16 DISTINCT NAMES — devterm2-host alone 56,997 times
           * — at 73 MB, growing ~5 MB/day, in a 795 MB tmpfs. That is RAM.
           *
           * The names accumulating are `devterm-host`, `devterm2-host`, `devterm3-host`,
           * which I created on 2026-08-09 when I split presence into host and agent beats.
           * This module could not have known about them, which is exactly the point: a
           * membership list cannot stay correct, a KIND can. Every entry this function
           * writes is tagged `type: 'ai-agent'`, so that tag is the thing to clear —
           * self-maintaining for every agent that has not been invented yet. Non-agent
           * services (forge, stations) are untouched because they never carry that tag. */
          dir.services = (dir.services || []).filter((s) => !(s && s.txt && s.txt.type === 'ai-agent'));
          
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
        syncing = false;
      });
    });
    req.on('error', () => { syncing = false; });
    req.setTimeout(5000, () => { req.destroy(); syncing = false; });
    req.end();
  }

  setTimeout(fetchAndSync, 2000);
  setInterval(fetchAndSync, SYNC_INTERVAL);

  app.post('/api/station/agent-sync', (req, res) => {
    const now = Date.now();
    if (now - lastManual < 5000) return res.json({ success: true, throttled: true });
    lastManual = now;
    fetchAndSync();
    res.json({ success: true });
  });

  console.log('[AgentDir] Registered — triangle API → mesh agent sync');
};
