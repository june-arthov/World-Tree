// agent-room.test.js — S6 (test:smoke), hermetic.
// A config-only agent (dropped-in JSON, no JS changes) appears in a room and
// replies via the WS chat path; deleting the JSON removes it. Anthropic client
// is stubbed; agents are read from a temp dir.

const { test, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const rt = require("../server/services/agent-runtime");
const makeAgentRoom = require("../server/services/agent-room");

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agent-room-"));
}
function writeStar(dir) {
  fs.writeFileSync(path.join(dir, "star.json"), JSON.stringify({
    id: "star",
    name: "Star",
    model: "claude-sonnet-4-6",
    look: { bodyColor: "#ffd54a" },
    personality: { system: "You are Star." },
    fallback: { strategy: "static", lines: ["(star rests)"] },
  }));
}

// A harness wiring the service to capture broadcasts.
function harness(dir) {
  const events = [];
  const roomPlayers = {};
  const routes = {};
  const app = { get: (p, h) => { routes[p] = h; } };
  const broadcast = (slug, msg) => events.push({ slug, msg });
  const hooks = makeAgentRoom(app, "/rooms", {}, roomPlayers, broadcast, { agentsDir: dir });
  return { hooks, events, roomPlayers, routes, broadcast };
}
const joins = (e) => e.filter((x) => x.msg.type === "player-join");
const chats = (e) => e.filter((x) => x.msg.type === "room-chat");
const leaves = (e) => e.filter((x) => x.msg.type === "player-leave");

beforeEach(() => {
  rt.clearHistory();
  rt.setLogger(() => {});
  rt.setCeiling({ tokens: 0, calls: 0 });
  rt.resetUsage();
  rt.setClient({
    messages: {
      create: async () => ({
        content: [{ type: "text", text: "Hi! I'm Star ✦" }],
        usage: { input_tokens: 3, output_tokens: 4 },
      }),
    },
  });
});

test("dropping star.json makes @star appear and reply (no JS changes)", async () => {
  const dir = tmpDir();
  writeStar(dir);
  const h = harness(dir);

  const handled = await h.hooks.onRoomChat("dojo", { id: "u1" }, "@star hello there");
  assert.equal(handled, true);

  // Appeared: a player-join with the config name + look color.
  const j = joins(h.events);
  assert.equal(j.length, 1);
  assert.equal(j[0].msg.player.id, "agent:star");
  assert.equal(j[0].msg.player.name, "Star");
  assert.equal(j[0].msg.player.avatar.bodyColor, "#ffd54a");

  // Replied via the room-chat path, driven by the runtime.
  const c = chats(h.events);
  assert.equal(c.length, 1);
  assert.equal(c[0].msg.playerName, "Star");
  assert.equal(c[0].msg.text, "Hi! I'm Star ✦");
});

test("a non-trigger message is ignored", async () => {
  const dir = tmpDir();
  writeStar(dir);
  const h = harness(dir);
  const handled = await h.hooks.onRoomChat("dojo", { id: "u1" }, "hello everyone");
  assert.equal(handled, null);
  assert.equal(h.events.length, 0);
});

test("@unknown (no config) is ignored", async () => {
  const dir = tmpDir();
  writeStar(dir);
  const h = harness(dir);
  const handled = await h.hooks.onRoomChat("dojo", { id: "u1" }, "@ghost hi");
  assert.equal(handled, null);
  assert.equal(joins(h.events).length, 0);
});

test("@merlin is reserved (left to ai.js) — agent-room ignores it", async () => {
  const dir = tmpDir();
  writeStar(dir);
  fs.writeFileSync(path.join(dir, "merlin.json"), JSON.stringify({
    id: "merlin", model: "m", personality: { system: "x" },
  }));
  const h = harness(dir);
  const handled = await h.hooks.onRoomChat("dojo", { id: "u1" }, "@merlin hi");
  assert.equal(handled, null);
  assert.equal(h.events.length, 0);
});

test("deleting the JSON removes the agent (despawn on next mention)", async () => {
  const dir = tmpDir();
  writeStar(dir);
  const h = harness(dir);

  await h.hooks.onRoomChat("dojo", { id: "u1" }, "@star hi"); // spawns
  assert.equal(h.roomPlayers.dojo.some((p) => p.id === "agent:star"), true);

  fs.unlinkSync(path.join(dir, "star.json")); // author deletes the config
  const handled = await h.hooks.onRoomChat("dojo", { id: "u1" }, "@star you still there?");
  assert.equal(handled, null);
  assert.equal(leaves(h.events).some((x) => x.msg.playerId === "agent:star"), true);
  assert.equal(h.roomPlayers.dojo.some((p) => p.id === "agent:star"), false);
});

test("agent only spawns once across repeated mentions", async () => {
  const dir = tmpDir();
  writeStar(dir);
  const h = harness(dir);
  await h.hooks.onRoomChat("dojo", { id: "u1" }, "@star one");
  await h.hooks.onRoomChat("dojo", { id: "u1" }, "@star two");
  assert.equal(joins(h.events).length, 1);
  assert.equal(chats(h.events).length, 2);
});

test("GET /api/agents lists config agents", async () => {
  const dir = tmpDir();
  writeStar(dir);
  const h = harness(dir);
  let body;
  await h.routes["/api/agents"]({}, { json: (b) => { body = b; } });
  assert.ok(body.agents.some((a) => a.id === "star" && a.name === "Star"));
});
