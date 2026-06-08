const { saveJsonAtomic } = require('../config');

module.exports = function(app, gameServers, GAME_SERVERS_FILE, broadcast) {
  // List game servers
  app.get('/api/servers', (req, res) => {
    res.json(gameServers);
  });

  // Control game server
  app.post('/api/servers/control', (req, res) => {
    const { serverId, action } = req.body;
    const server = gameServers[serverId];
    if (!server) return res.status(404).json({ error: 'Game server target not found' });

    if (action === 'start') {
      server.status = 'running';
      server.uptime = 1;
      server.players = Math.floor(Math.random() * 5) + 1;
    } else if (action === 'stop') {
      server.status = 'stopped';
      server.uptime = 0;
      server.players = 0;
    } else if (action === 'restart') {
      server.status = 'restarting';
      setTimeout(() => {
        server.status = 'running';
        server.uptime = 1;
        server.players = Math.floor(Math.random() * 5) + 1;
        saveJsonAtomic(GAME_SERVERS_FILE, gameServers);
        broadcast({ type: 'server-state-update', gameServers });
      }, 1500);
    }

    saveJsonAtomic(GAME_SERVERS_FILE, gameServers);
    broadcast({ type: 'server-state-update', gameServers });
    res.json({ success: true, server });
  });

  // Periodic snapshot (every 60s)
  setInterval(() => {
    try { saveJsonAtomic(GAME_SERVERS_FILE, gameServers); } catch {}
  }, 60 * 1000).unref?.();

  // Uptime/players tick (every 1s)
  setInterval(() => {
    let updated = false;
    for (let sId in gameServers) {
      if (gameServers[sId].status === 'running') {
        gameServers[sId].uptime += 1;
        if (Math.random() > 0.85) {
          const delta = Math.random() > 0.5 ? 1 : -1;
          gameServers[sId].players = Math.max(0, Math.min(gameServers[sId].maxPlayers, gameServers[sId].players + delta));
        }
        updated = true;
      }
    }
    if (updated) broadcast({ type: 'server-state-update', gameServers });
  }, 1000);
};
