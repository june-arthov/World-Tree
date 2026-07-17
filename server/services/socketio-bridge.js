// ═══ SOCKET.IO BRIDGE — Connects DingDong ballroom to dreamballz scapes ═══
// Shares roomPlayers state between WS (scape) and Socket.io (DingDong)
// DingDong connects via socket.io-client → this server → same players

const { Server } = require('socket.io');

function setupSocketIO(server, { wss, roomPlayers, rooms, broadcastToRoom }) {
  const io = new Server(server, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    pingTimeout: 60000,
    pingInterval: 25000,
    path: '/socket.io',
  });

  const sioPlayers = {}; // socketId → playerData
  const sioRooms = {};   // roomSlug → Set of socketIds

  io.on('connection', (socket) => {
    console.log('[Socket.IO] Client connected:', socket.id);

    // Join a room
    socket.on('room-join', (data) => {
      const slug = data.slug || data.room;
      if (!slug) return;

      socket.join(slug);
      if (!sioRooms[slug]) sioRooms[slug] = new Set();
      sioRooms[slug].add(socket.id);

      const player = {
        id: socket.id,
        name: data.name || 'Player',
        x: data.x || 0, y: data.y || 0, z: data.z || 0,
        rotY: data.rotY || 0,
        hue: data.hue || Math.random() * 360,
        joinedAt: Date.now(),
      };
      sioPlayers[socket.id] = player;

      // Sync with WS roomPlayers
      if (!roomPlayers[slug]) roomPlayers[slug] = [];
      const existing = roomPlayers[slug].find(p => p.id === socket.id);
      if (!existing) roomPlayers[slug].push(player);

      // Broadcast to all (WS + Socket.io)
      broadcastToRoom(slug, { type: 'player-joined', player: player });
      io.to(slug).emit('player-joined', player);

      // Send current player list
      const allPlayers = roomPlayers[slug] || [];
      socket.emit('players-list', allPlayers);

      console.log(`[Socket.IO] ${player.name} joined room ${slug} (${allPlayers.length} players)`);
    });

    // Player position update
    socket.on('player-move', (data) => {
      const player = sioPlayers[socket.id];
      if (!player) return;
      const slug = data.slug || Object.keys(socket.rooms).find(r => r !== socket.id);
      if (!slug) return;

      player.x = data.x; player.y = data.y; player.z = data.z;
      player.rotY = data.rotY;
      player.lastMove = Date.now();

      // Forward to WS clients in same room
      broadcastToRoom(slug, { type: 'player-move', id: socket.id, x: data.x, y: data.y, z: data.z, rotY: data.rotY }, null);
      // Forward to other Socket.io clients
      socket.to(slug).emit('player-move', { id: socket.id, x: data.x, y: data.y, z: data.z, rotY: data.rotY });
    });

    // Cross-scape message
    socket.on('cross-scape-chat', (data) => {
      if (data.to && io.sockets.adapter.rooms.has(data.to)) {
        io.to(data.to).emit('cross-scape-chat', data);
      }
      broadcastToRoom(data.to, data);
    });

    // Bot dialogue relay
    socket.on('bot-speak', (data) => {
      const slug = data.slug || Object.keys(socket.rooms).find(r => r !== socket.id);
      if (!slug) return;
      broadcastToRoom(slug, { type: 'bot-speak', ...data });
      io.to(slug).emit('bot-speak', data);
    });

    // Disconnect
    socket.on('disconnect', () => {
      const player = sioPlayers[socket.id];
      if (player) {
        Object.keys(sioRooms).forEach(slug => {
          if (sioRooms[slug] && sioRooms[slug].has(socket.id)) {
            sioRooms[slug].delete(socket.id);
            broadcastToRoom(slug, { type: 'player-left', id: socket.id, name: player.name });
            io.to(slug).emit('player-left', { id: socket.id, name: player.name });

            // Remove from roomPlayers
            if (roomPlayers[slug]) {
              roomPlayers[slug] = roomPlayers[slug].filter(p => p.id !== socket.id);
            }
          }
        });
        delete sioPlayers[socket.id];
      }
      console.log('[Socket.IO] Client disconnected:', socket.id);
    });

    // Get room info
    socket.on('get-room-info', (slug, cb) => {
      if (typeof cb === 'function') {
        const players = roomPlayers[slug] || [];
        cb({ slug, players, count: players.length });
      }
    });
  });

  console.log('[Socket.IO] Bridge active — DingDong ↔ dreamballz scapes share player state');
  return io;
}

module.exports = { setupSocketIO };
