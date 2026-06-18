// Wishlist API — receives bot-generated wishes, bridges to kanban
const fs = require("fs");
const path = require("path");

module.exports = function(app, WISHLIST_FILE, DATA_DIR) {
  // Load existing wishlist
  let wishlist = [];
  const file = WISHLIST_FILE || path.join(DATA_DIR, "wishlist.json");
  try {
    if (fs.existsSync(file)) wishlist = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch(e) { wishlist = []; }

  function save() {
    try { fs.writeFileSync(file, JSON.stringify(wishlist, null, 2)); } catch(e) {}
  }

  // Submit wish
  app.post("/api/wishlist", (req, res) => {
    const { agent, text, priority } = req.body;
    if (!text) return res.status(400).json({ error: "text required" });
    const wish = {
      id: "wish-" + Date.now(),
      agent: agent || "unknown",
      text: text,
      priority: priority || 4,
      status: "pending",
      time: new Date().toISOString()
    };
    wishlist.push(wish);
    if (wishlist.length > 200) wishlist.shift();
    save();
    res.json({ success: true, wish });
  });

  // List wishlist
  app.get("/api/wishlist", (req, res) => {
    res.json({ success: true, wishes: wishlist });
  });

  // Update wish status
  app.put("/api/wishlist/:id", (req, res) => {
    const w = wishlist.find(w => w.id === req.params.id);
    if (!w) return res.status(404).json({ error: "not found" });
    if (req.body.status) w.status = req.body.status;
    save();
    res.json({ success: true, wish: w });
  });

  // Percy screenshot submission
  app.post("/api/percy/capture", (req, res) => {
    const { screenshot, room } = req.body;
    const capDir = path.join(DATA_DIR, "percy-captures");
    if (!fs.existsSync(capDir)) fs.mkdirSync(capDir, { recursive: true });
    const fname = "capture-" + Date.now() + ".txt";
    fs.writeFileSync(path.join(capDir, fname), JSON.stringify({
      room: room || "unknown",
      time: new Date().toISOString(),
      dataUrl: (screenshot || "").slice(0, 200) + "..."
    }));
    res.json({ success: true, file: fname });
  });

  // Bridge to kanban
  app.post("/api/wishlist/:id/to-kanban", (req, res) => {
    const w = wishlist.find(w => w.id === req.params.id);
    if (!w) return res.status(404).json({ error: "not found" });
    // Read current kanban
    const kanbanFile = path.join(DATA_DIR, "kanban.json");
    let kanban = [];
    try { kanban = JSON.parse(fs.readFileSync(kanbanFile, "utf8")); } catch(e) {}
    kanban.push({
      id: "task-" + Date.now(),
      title: w.text.slice(0, 80),
      desc: "[AUTO from " + w.agent + "] " + w.text,
      status: "todo",
      assignee: w.agent === "percy" ? "dev1" : "dev2",
      wishId: w.id
    });
    fs.writeFileSync(kanbanFile, JSON.stringify(kanban, null, 2));
    w.status = "kanban";
    save();
    res.json({ success: true, kanban });
  });

  // Dispatch batch (X2 wishlist pipeline)
  app.post("/api/wishlist/dispatch", (req, res) => {
    var wishes = req.body.wishes || [];
    var count = req.body.count || wishes.length;
    wishes.forEach(function(w) {
      w.status = "dispatched";
      w.dispatchedAt = new Date().toISOString();
      wishlist.push(w);
    });
    save();
    res.json({ success: true, dispatched: count, total: wishlist.length });
  });

  return { wishlist, save };


};