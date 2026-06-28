// agent-room.js — S6: config-only agents in-world via the WS chat path (FR7).
//
// Any game-workspace/agents/<id>.json becomes an in-world, conversational agent
// addressed as "@<id>" (or "/<id>") in room chat — NO JS changes to add one,
// delete the JSON to remove it. Appearance comes from the config `look` slot
// (-> the player avatar's bodyColor, which the client already renders); replies
// come from the unified runtime (executeSafe, so they degrade to fallback and
// never crash the WS handler). Mirrors the ai.js in-world NPC pattern:
// player-join / player-move / player-leave + room-chat broadcasts.

const { executeSafe } = require("./agent-runtime");
const agentConfig = require("./agent-config");

// Require an explicit @ or / sigil so ordinary chat never triggers a lookup.
const TRIGGER = /^\s*[@/]([a-z0-9_-]+)\b[:,]?\s*/i;
// Handled by ai.js's own in-world NPC — don't double-spawn / double-respond.
const RESERVED = new Set(["merlin", "ai"]);
const ID_PREFIX = "agent:";
const IDLE_MS = 5 * 60 * 1000;
const MAX_PER_MIN = 10;

module.exports = function (app, ROOMS_DIR, rooms, roomPlayers, broadcastToRoom, opts = {}) {
  const dirOpt = opts.agentsDir ? { dir: opts.agentsDir } : {};
  const runExec = opts.executeSafe || executeSafe;

  // slug -> agentId -> { stamps:[], lastUsed, timer }
  const state = {};
  function agentState(slug, id) {
    const s = state[slug] || (state[slug] = {});
    return s[id] || (s[id] = { stamps: [], lastUsed: 0, timer: null });
  }
  function playerId(id) { return ID_PREFIX + id; }

  function bodyColorOf(cfg) {
    const look = cfg.look || {};
    return look.bodyColor || look.color || undefined;
  }
  function isPresent(slug, id) {
    return (roomPlayers[slug] || []).some((p) => p.id === playerId(id));
  }

  function spawn(slug, cfg) {
    const id = cfg.id;
    const pid = playerId(id);
    const players = roomPlayers[slug] = roomPlayers[slug] || [];
    if (players.some((p) => p.id === pid)) return;
    const look = cfg.look || {};
    const pos = look.position || { x: 2.5, y: 1.2, z: -2.5 };
    const color = bodyColorOf(cfg);
    const npc = {
      id: pid,
      name: cfg.name || id,
      avatar: color ? { bodyColor: color } : {},
      position: { x: pos.x, y: pos.y, z: pos.z },
      rotation: { x: 0, y: 0, z: 0 },
      animState: "idle",
      isAgent: true,
    };
    players.push(npc);
    broadcastToRoom(slug, { type: "player-join", player: npc });

    const st = agentState(slug, id);
    let phase = 0;
    st.timer = setInterval(() => {
      phase += 0.06;
      npc.position.x = pos.x + Math.cos(phase * 0.35) * 1.2;
      npc.position.z = pos.z + Math.sin(phase * 0.35) * 1.2;
      npc.position.y = pos.y + Math.sin(phase) * 0.12;
      npc.rotation.y = phase * 0.35 + Math.PI / 2;
      broadcastToRoom(slug, {
        type: "player-move", playerId: pid,
        position: npc.position, rotation: npc.rotation, animState: "idle",
      });
    }, 250);
    if (st.timer.unref) st.timer.unref();
  }

  function despawn(slug, id) {
    const st = state[slug] && state[slug][id];
    if (st && st.timer) { clearInterval(st.timer); st.timer = null; }
    const players = roomPlayers[slug];
    if (!players) return;
    const pid = playerId(id);
    const i = players.findIndex((p) => p.id === pid);
    if (i >= 0) {
      players.splice(i, 1);
      broadcastToRoom(slug, { type: "player-leave", playerId: pid });
    }
  }

  function say(slug, cfg, text) {
    broadcastToRoom(slug, {
      type: "room-chat",
      playerId: playerId(cfg.id),
      playerName: cfg.name || cfg.id,
      text: String(text).slice(0, 1000),
      timestamp: new Date().toISOString(),
    });
  }

  // Called by the onRoomChat chain for every room message. Cheap no-op unless
  // the message is "@<id>" / "/<id>" for a real, non-reserved config agent.
  async function onRoomChat(slug, playerData, text) {
    try {
      const m = TRIGGER.exec(text || "");
      if (!m) return null;
      const id = m[1].toLowerCase();
      if (RESERVED.has(id)) return null;

      // Deleting the JSON removes the agent: if it's gone, despawn any presence.
      if (!agentConfig.hasAgent(id, dirOpt)) {
        if (isPresent(slug, id)) despawn(slug, id);
        return null;
      }

      let cfg;
      try { cfg = agentConfig.loadAgentConfig(id, dirOpt); }
      catch (e) { return null; } // invalid config -> treat as not-an-agent

      // Per-(room, agent) rate limit.
      const st = agentState(slug, id);
      const now = Date.now();
      st.stamps = st.stamps.filter((t) => now - t < 60 * 1000);
      if (st.stamps.length >= MAX_PER_MIN) return true; // silent drop over cap
      st.stamps.push(now);
      st.lastUsed = now;

      spawn(slug, cfg);

      const question = text.replace(TRIGGER, "").trim().slice(0, 500);
      if (!question) return true;

      const out = await runExec(id, question, {
        session: slug + ":" + ((playerData && playerData.id) || "anon"),
        envPrompt: 'You are an agent present in the World-Tree OS room "' + slug + '". Stay in character and reply concisely.',
        ...dirOpt,
      });
      st.lastUsed = Date.now();
      say(slug, cfg, out.text);
      return true;
    } catch (e) {
      console.error("[agent-room] chat failed:", e.message);
      return null;
    }
  }

  // Idle sweep: despawn agents idle too long, or alone in a room (no humans).
  const sweep = setInterval(() => {
    for (const slug of Object.keys(state)) {
      const humans = (roomPlayers[slug] || []).some(
        (p) => !p.id.startsWith(ID_PREFIX) && p.id.indexOf("npc-") !== 0
      );
      for (const id of Object.keys(state[slug])) {
        const st = state[slug][id];
        if (!st.timer) continue;
        if (!humans || Date.now() - st.lastUsed > IDLE_MS) despawn(slug, id);
      }
    }
  }, 60 * 1000);
  if (sweep.unref) sweep.unref();

  // Read-only roster — lets ops/clients discover config agents.
  if (app && app.get) {
    app.get("/api/agents", (req, res) => {
      const list = agentConfig.listAgents(dirOpt).map((id) => {
        try {
          const c = agentConfig.loadAgentConfig(id, dirOpt);
          return { id: c.id, name: c.name, model: c.model, look: c.look };
        } catch (e) {
          return { id, error: "invalid" };
        }
      });
      res.json({ agents: list });
    });
  }

  return { onRoomChat, _internals: { spawn, despawn, say, bodyColorOf, isPresent, TRIGGER } };
};
