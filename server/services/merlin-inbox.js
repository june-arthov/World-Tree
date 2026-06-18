// Upgrade merlin-inbox.js — add respond + poll endpoints
module.exports = function(app, DATA_DIR, broadcastToRoom) {
  var fs = require("fs");
  var path = require("path");
  var INBOX = path.join(DATA_DIR, "merlin-inbox.json");
  var msgs = [];
  try { msgs = JSON.parse(fs.readFileSync(INBOX, "utf8")); } catch(e) {}

  function save() { try { fs.writeFileSync(INBOX, JSON.stringify(msgs.slice(-100))); } catch(e) {} }

  app.post("/api/merlin/chat", function(req, res) {
    var text = req.body.text || "";
    var room = req.body.room || "sovrians-box";
    if (!text) return res.status(400).json({ error: "text required" });
    var msg = { id: Date.now(), text: text, time: new Date().toISOString(), from: "user", room: room };
    msgs.push(msg);
    save();
    res.json({ ok: true, id: msg.id });
  });

  // MERLIN responds — broadcasts to room chat
  app.post("/api/merlin/respond", function(req, res) {
    var text = req.body.text || "";
    var room = req.body.room || "sovrians-box";
    if (!text) return res.status(400).json({ error: "text required" });
    var msg = { id: Date.now(), text: text, time: new Date().toISOString(), from: "merlin", room: room };
    msgs.push(msg);
    save();
    // Broadcast to room via existing WS if available
    if (broadcastToRoom) {
      broadcastToRoom(room, { type: "room-chat", playerId: "merlin", playerName: "MERLIN", text: text, room: room, time: Date.now() });
    }
    res.json({ ok: true });
  });

  // Poll for new messages since last ID
  app.get("/api/merlin/poll", function(req, res) {
    var since = parseInt(req.query.since) || 0;
    var room = req.query.room || "";
    var newMsgs = msgs.filter(function(m) { return m.id > since && (!room || m.room === room); });
    var lastId = msgs.length > 0 ? msgs[msgs.length-1].id : since;
    res.json({ msgs: newMsgs, lastId: lastId });
  });

  app.get("/api/merlin/inbox", function(req, res) {
    res.json({ msgs: msgs });
  });
};
