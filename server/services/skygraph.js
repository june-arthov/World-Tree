// SkyGraph Composer API — save/load named node-graph compositions (plan 38).
// Data-only, guest-reachable (share-first, like /api/wishlist). Writes ONLY under data/skygraph/.
// No shell, no arbitrary paths: names are sanitised, payloads capped, file count capped.
const fs = require("fs");
const path = require("path");

module.exports = function(app, DATA_DIR) {
  const DIR = path.join(DATA_DIR, "skygraph");
  try { fs.mkdirSync(DIR, { recursive: true }); } catch (e) {}

  const MAX_BYTES = 2 * 1024 * 1024;   // 2MB per composition
  const MAX_FILES = 200;               // stop unbounded disk growth
  // sanitise to a safe basename: letters/digits/dash/underscore only, no traversal
  const safeName = s => String(s || "untitled").toLowerCase().replace(/[^a-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "untitled";
  const fileOf = name => path.join(DIR, safeName(name) + ".json");

  function list() {
    try {
      return fs.readdirSync(DIR).filter(f => f.endsWith(".json")).map(f => {
        const full = path.join(DIR, f);
        let nodes = 0, edges = 0, savedBy = "", savedAt = 0, title = "", owner = "";
        try {
          const j = JSON.parse(fs.readFileSync(full, "utf8"));
          nodes = (j.nodes || []).length; edges = (j.edges || j.links || []).length;
          savedBy = j.meta && j.meta.savedBy || ""; savedAt = j.meta && j.meta.savedAt || 0; title = j.meta && j.meta.title || ""; owner = j.meta && j.meta.owner || "";
        } catch (e) {}
        return { name: f.replace(/\.json$/, ""), title, nodes, edges, savedBy, savedAt, owner };
      }).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
    } catch (e) { return []; }
  }

  // list saved compositions — MyScape (H): filter to an owner with ?owner=<id>
  app.get("/api/skygraph", (req, res) => {
    let comps = list();
    if (req.query.owner) comps = comps.filter(c => c.owner === req.query.owner);
    res.json({ success: true, compositions: comps });
  });

  // load one composition
  app.get("/api/skygraph/:name", (req, res) => {
    const f = fileOf(req.params.name);
    if (!fs.existsSync(f)) return res.status(404).json({ error: "not found" });
    try { res.json({ success: true, name: safeName(req.params.name), composition: JSON.parse(fs.readFileSync(f, "utf8")) }); }
    catch (e) { res.status(500).json({ error: "read failed" }); }
  });

  // save a composition
  app.post("/api/skygraph", (req, res) => {
    const { name, composition } = req.body || {};
    const comp = composition || req.body;
    if (!comp || !Array.isArray(comp.nodes)) return res.status(400).json({ error: "composition.nodes[] required" });
    const nm = safeName(name || (comp.meta && comp.meta.title));
    // enforce file-count cap (don't grow forever); allow overwrite of an existing name
    const f = fileOf(nm);
    if (!fs.existsSync(f)) {
      try { if (fs.readdirSync(DIR).filter(x => x.endsWith(".json")).length >= MAX_FILES) return res.status(429).json({ error: "composition limit reached" }); } catch (e) {}
    }
    comp.meta = Object.assign({}, comp.meta, { title: (comp.meta && comp.meta.title) || nm, savedAt: Date.now() });
    const out = JSON.stringify(comp);
    if (out.length > MAX_BYTES) return res.status(413).json({ error: "composition too large" });
    try { fs.writeFileSync(f, out); res.json({ success: true, name: nm }); }
    catch (e) { res.status(500).json({ error: "write failed" }); }
  });
};
