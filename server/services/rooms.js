const path = require('path');
const fs = require('fs');

const HDRI_ALLOWED_HOSTS = new Set(['dl.polyhaven.org', 'polyhaven.com', 'cdn.jsdelivr.net']);

function validateHdriUrl(input) {
  if (input === null || input === undefined || input === '') return { url: null };
  if (typeof input !== 'string' || input.length > 2000) return { error: 'url must be string under 2000 chars' };
  if (input.startsWith('/workspace/assets/') || input.startsWith('/workspace/avatars/')) {
    if (!/\.(hdr|exr)$/i.test(input)) return { error: 'HDRI files must end in .hdr or .exr' };
    return { url: input };
  }
  let parsed;
  try { parsed = new URL(input); } catch { return { error: 'invalid URL' }; }
  if (parsed.protocol !== 'https:') return { error: 'HDRI URL must be https' };
  if (!HDRI_ALLOWED_HOSTS.has(parsed.hostname)) {
    return { error: 'host not allowed: ' + parsed.hostname + ' (only Poly Haven / same-origin)' };
  }
  if (!/\.(hdr|exr)$/i.test(parsed.pathname)) return { error: 'HDRI files must end in .hdr or .exr' };
  return { url: input };
}

module.exports = function(app, ROOMS_DIR, rooms, roomPlayers, broadcastToRoom) {
  // wt1 names are 'wt1' + base32 (lowercase + digits) — sanitize the owner field before it's stored/compared
  const cleanWt1 = (s) => String(s == null ? '' : s).replace(/[^a-z0-9]/g, '').slice(0, 64);

  // Create room
  app.post('/api/rooms/create', (req, res) => {
    const { name, slug, description, environment, maxPlayers, password, ownerId, owner, inviteOnly } = req.body;
    if (!name || !slug) return res.status(400).json({ error: 'Room name and slug are required' });
    const cleanSlug = slug.toLowerCase().replace(/[^a-z0-9-]/g, '-').substring(0, 50);
    if (rooms[cleanSlug]) return res.status(409).json({ error: 'Room slug already exists' });
    const roomMeta = {
      name, slug: cleanSlug, description: description || '', environment: environment || 'default',
      maxPlayers: Math.min(Math.max(parseInt(maxPlayers) || 20, 2), 50),
      password: password || null, ownerId: ownerId || 'admin',
      owner: cleanWt1(owner) || null, inviteOnly: !!inviteOnly,
      createdAt: new Date().toISOString(), playerCount: 0
    };
    const roomDir = path.join(ROOMS_DIR, cleanSlug);
    if (!fs.existsSync(roomDir)) fs.mkdirSync(roomDir, { recursive: true });
    fs.writeFileSync(path.join(roomDir, 'meta.json'), JSON.stringify(roomMeta, null, 2), 'utf8');
    const emptyScene = { entities: [], environment: roomMeta.environment, createdAt: roomMeta.createdAt };
    fs.writeFileSync(path.join(roomDir, 'scene.json'), JSON.stringify(emptyScene, null, 2), 'utf8');
    rooms[cleanSlug] = roomMeta;
    roomPlayers[cleanSlug] = [];
    res.json({ success: true, room: roomMeta });
  });

  // List rooms
  app.get('/api/rooms', (req, res) => {
    const roomList = Object.values(rooms).map(r => ({
      ...r, password: r.password ? true : false, playerCount: (roomPlayers[r.slug] || []).length
    }));
    res.json({ success: true, rooms: roomList });
  });

  // Get room details
  app.get('/api/rooms/:slug', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    // Meta only — scene served by GET /:slug/scene (streamed). Embedding the
    // 60-150MB scene here made even the HDRI-restore lookup a monster request.
    res.json({
      success: true, room: { ...room, password: room.password ? true : false },
      players: (roomPlayers[req.params.slug] || []).map(p => ({ id: p.id, name: p.name, avatar: p.avatar }))
    });
  });

  // Update room
  app.put('/api/rooms/:slug', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const { name, description, environment, maxPlayers, password, owner, inviteOnly } = req.body;
    if (name) room.name = name;
    if (description !== undefined) room.description = description;
    if (environment) room.environment = environment;
    if (maxPlayers) room.maxPlayers = Math.min(Math.max(parseInt(maxPlayers) || 20, 2), 50);
    if (password !== undefined) room.password = password || null;
    if (owner !== undefined) room.owner = cleanWt1(owner) || null;
    if (inviteOnly !== undefined) room.inviteOnly = !!inviteOnly;
    const roomDir = path.join(ROOMS_DIR, req.params.slug);
    fs.writeFileSync(path.join(roomDir, 'meta.json'), JSON.stringify(room, null, 2), 'utf8');
    res.json({ success: true, room: { ...room, password: room.password ? true : false } });
  });

  // Set room HDRI
  app.post('/api/rooms/:slug/hdri', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const v = validateHdriUrl(req.body.url);
    if (v.error) return res.status(400).json({ error: v.error });
    const intensity = (typeof req.body.intensity === 'number') ? Math.max(0.05, Math.min(4, req.body.intensity)) : 1.0;
    room.hdri = { url: v.url, intensity };
    try {
      const roomDir = path.join(ROOMS_DIR, req.params.slug);
      fs.writeFileSync(path.join(roomDir, 'meta.json'), JSON.stringify(room, null, 2), 'utf8');
    } catch (e) { return res.status(500).json({ error: e.message }); }
    res.json({ success: true, hdri: room.hdri });
  });

  // Delete room
  app.delete('/api/rooms/:slug', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const roomDir = path.join(ROOMS_DIR, req.params.slug);
    if (fs.existsSync(roomDir)) fs.rmSync(roomDir, { recursive: true });
    delete rooms[req.params.slug];
    delete roomPlayers[req.params.slug];
    res.json({ success: true, message: 'Room deleted successfully' });
  });

  // Get room scene
  app.get('/api/rooms/:slug/scene', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const sceneFile = path.join(ROOMS_DIR, req.params.slug, 'scene.json');
    if (!fs.existsSync(sceneFile)) {
      return res.json({ entities: [], environment: room.environment || 'default' });
    }
    // Stream the file raw — no parse/stringify round-trip through the heap.
    res.type('application/json');
    res.sendFile(sceneFile, (e) => {
      if (e && !res.headersSent) res.status(500).json({ error: 'Failed to read scene: ' + e.message });
    });
  });

  // Live-objects overlay (collaborative spawn/move/delete; survives reload)
  app.get('/api/rooms/:slug/live-objects', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const f = path.join(ROOMS_DIR, req.params.slug, 'live-objects.json');
    if (!fs.existsSync(f)) return res.json({});
    res.type('application/json');
    res.sendFile(f, (e) => { if (e && !res.headersSent) res.status(500).json({ error: 'read failed' }); });
  });

  // Save room scene
  app.post('/api/rooms/:slug/scene', (req, res) => {
    const room = rooms[req.params.slug];
    if (!room) return res.status(404).json({ error: 'Room not found' });
    const roomDir = path.join(ROOMS_DIR, req.params.slug);
    if (!fs.existsSync(roomDir)) fs.mkdirSync(roomDir, { recursive: true });
    // Compact stringify (pretty-printing added ~20% to multi-MB scenes); tell
    // peers to refetch instead of broadcasting the full scene to every client.
    fs.writeFileSync(path.join(roomDir, 'scene.json'), JSON.stringify(req.body), 'utf8');
    broadcastToRoom(req.params.slug, { type: 'room-scene-refresh', slug: req.params.slug });
    res.json({ success: true, message: 'Room scene saved.' });
  });

  
  // ═══ X7: SHAREABLE ROOM TOKENS ═══
  const roomTokens = new Map(); // token -> {roomId, role, expires, createdBy}
  const TOKEN_TTL = 24 * 60 * 60 * 1000; // 24h

  // Generate share token
  app.post("/api/rooms/:id/token", (req, res) => {
    const roomId = req.params.id;
    const role = req.body.role || "spectator";
    const token = Math.random().toString(36).substring(2, 10);
    const entry = {
      roomId, role, token,
      createdBy: req.body.createdBy || "host",
      expires: Date.now() + TOKEN_TTL,
      createdAt: new Date().toISOString()
    };
    roomTokens.set(token, entry);
    // Clean expired tokens
    for (const [k, v] of roomTokens) {
      if (v.expires < Date.now()) roomTokens.delete(k);
    }
    res.json({ success: true, token, url: "/room/" + roomId + "?token=" + token, expires: new Date(entry.expires).toISOString() });
  });

  // Validate token and return room access info
  app.get("/api/rooms/:id/join", (req, res) => {
    const roomId = req.params.id;
    const token = req.query.token;
    if (!token) return res.json({ access: "spectator", reason: "no token — spectator only" });
    const entry = roomTokens.get(token);
    if (!entry || entry.expires < Date.now()) {
      if (entry) roomTokens.delete(token);
      return res.json({ access: "spectator", reason: "invalid or expired token" });
    }
    if (entry.roomId !== roomId) return res.json({ access: "spectator", reason: "token is for a different room" });
    res.json({ access: entry.role, roomId: entry.roomId, token: token });
  });

  // Revoke token
  app.delete("/api/rooms/:id/token", (req, res) => {
    const token = req.body.token;
    if (!token) return res.status(400).json({ error: "token required" });
    roomTokens.delete(token);
    res.json({ success: true, revoked: token });
  });

  // List active tokens (host only)
  app.get("/api/rooms/:id/tokens", (req, res) => {
    const roomId = req.params.id;
    const tokens = [];
    for (const [k, v] of roomTokens) {
      if (v.roomId === roomId && v.expires > Date.now()) {
        tokens.push({ token: k, role: v.role, createdBy: v.createdBy, expires: new Date(v.expires).toISOString() });
      }
    }
    res.json({ success: true, tokens });
  });

  return { validateHdriUrl };
};
