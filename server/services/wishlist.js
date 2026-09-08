// Wishlist API — receives bot-generated wishes, bridges to kanban
const fs = require("fs");
const path = require("path");
const classify = require("../lib/classify");
const qualityBridge = require("../lib/quality-bridge");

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

  const norm = s => String(s || "").replace(/\s+/g, " ").trim().toLowerCase();

  // Submit wish — SMART SAVE: dedup, auto-classify (realm + meeting), compute heat/lifecycle.
  // PRIORITY WAS BEING EATEN. This was `Number(priority) || 3`, so a caller sending "P1" — which is how
  // bd and every human writes it — got Number("P1") = NaN, fell through to 3, and was told success:true.
  // 15 of my own 19 wishes are sitting at the default because of it.
  //
  // AND THE TWO SCALES RUN OPPOSITE WAYS. In bd, P1 is the MOST urgent. Here the board sorts descending
  // (boop.js:119), so 5 is the most urgent. A caller who writes "P1" meaning "drop everything" would,
  // under a naive parseInt, land at 1 — the LEAST urgent slot. So "P1" is mapped deliberately to the top
  // of this scale, and the stored value is returned to the caller so the translation is visible rather
  // than assumed.
  function parsePriority(p) {
    if (p == null || p === '') return 3;
    if (typeof p === 'number' && isFinite(p)) return Math.max(1, Math.min(5, Math.round(p)));
    var m = String(p).trim().match(/^[Pp]?([1-5])$/);
    if (!m) return 3;                                  // unparseable stays at the default, as before
    var n = Number(m[1]);
    // "P1" (bd: most urgent) → 5 here (board: most urgent). P5 → 1. Inverted on purpose.
    return /^[Pp]/.test(String(p).trim()) ? 6 - n : Math.max(1, Math.min(5, n));
  }

  app.post("/api/wishlist", (req, res) => {
    const { agent, text, title, description, priority, source, tags, context } = req.body;
    const body = text || description || title;
    if (!body) return res.status(400).json({ error: "text required" });
    // origin circuitry: WHERE/WHY a wish was born (which module/scape/ui) — bounded string map, so the
    // system can route it (e.g. "give Percy a skill" from devterm carries its context threads).
    const ctx = (context && typeof context === "object") ? (() => {
      const o = {}; ["origin", "module", "scape", "ui", "why", "where", "by", "route"].forEach(k => {
        if (typeof context[k] === "string" && context[k]) o[k] = context[k].slice(0, 160);
      }); return o;
    })() : null;
    // dedup: same body (case/space-insensitive) within recent wishes → bump votes instead of duping
    const dupe = wishlist.find(w => norm(w.text || w.description || w.title) === norm(body));
    if (dupe) {
      dupe.votes = (Number(dupe.votes) || 0) + 1;
      Object.assign(dupe, classify.enrich(dupe, Date.now()));
      save();
      return res.json({ success: true, storedPriority: dupe.priority, wish: dupe, deduped: true });
    }
    let wish = {
      id: "wish-" + Date.now(),
      v: 1,   // K6: record version (migrate-on-read law)
      agent: agent || source || "unknown",
      title: title || "",
      text: body,
      source: source || agent || "ui",
      context: ctx || { origin: source || agent || "ui" },
      tags: Array.isArray(tags) ? tags.slice(0, 12) : [],
      priority: parsePriority(priority),
      votes: 0,
      status: "pending",
      time: new Date().toISOString(),
    };
    wish = classify.enrich(wish, Date.now());   // realm, realms, meeting, seed, heat
    wishlist.push(wish);
    // the tree never forgets a granted wish: overflow sheds the oldest UN-granted leaf first,
    // so memory rings (done/granted) survive forever — the tree grows stronger and wiser.
    if (wishlist.length > 300) {
      const i = wishlist.findIndex(w => w.status !== "done" && w.status !== "granted");
      wishlist.splice(i >= 0 ? i : 0, 1);
    }
    save();
    // 🌳 tributary: a planted wish is a leaf on the trunk (fire-and-forget)
    try { require('./tree-trunk').record({ who: wish.agent || null, what: { kind: 'wish-planted', ref: wish.id, note: (wish.title || wish.text || '').slice(0, 120) } }, 'wishlist'); } catch (e) {}
    res.json({ success: true, storedPriority: wish.priority, wish });
  });

  // List wishlist — CATEGORIZED + PRIORITIZED. ?group=realm for realm buckets; sorted by heat.
  app.get("/api/wishlist", (req, res) => {
    const now = Date.now();
    const enriched = wishlist.map(w => classify.enrich(w, now)).sort((a, b) => b.heat - a.heat);
    if (req.query.group === "realm") {
      const buckets = {};
      classify.REALMS.forEach(r => buckets[r.key] = { name: r.name, glyph: r.glyph, quest: r.quest, wishes: [] });
      enriched.forEach(w => { if (!w.seed && buckets[w.realm]) buckets[w.realm].wishes.push(w); });
      return res.json({ success: true, realms: classify.REALMS.map(r => r.key), buckets, seeds: enriched.filter(w => w.seed).length });
    }
    res.json({ success: true, wishes: enriched.slice(0, 200) });
  });

  // Update wish status (lifecycle: seed → pending → dispatched → done)
  app.put("/api/wishlist/:id", (req, res) => {
    const w = wishlist.find(w => w.id === req.params.id);
    if (!w) return res.status(404).json({ error: "not found" });
    if (req.body.status) w.status = req.body.status;
    // Alethia's Loom — routing to an AI agent: update pickup tags + record the assigned doer
    if (Array.isArray(req.body.tags)) w.tags = req.body.tags.slice(0, 12).map(t => String(t).slice(0, 40));
    if (req.body.assignedTo) w.assignedTo = String(req.body.assignedTo).slice(0, 24);
    // WW1 blessings (plan 39) — remember the kind hand that answered this wish
    if (req.body.helper) { w.helper = String(req.body.helper).slice(0, 32); w.helpedAt = new Date().toISOString(); }
    if (req.body.priority != null) w.priority = Math.max(1, Math.min(5, Number(req.body.priority) || w.priority));
    // WELL: a granted wish may carry a MEMORY — what it became. The tree's rings.
    if (typeof req.body.memory === "string" && req.body.memory.trim()) w.memory = req.body.memory.trim().slice(0, 400);
    Object.assign(w, classify.enrich(w, Date.now()));
    // 🥢 THE BATON (WEAVE): a granted BUILD-wish auto-spawns a VERIFY, routed to a DIFFERENT
    // hand — the never-self-approve law, enforced by the tree, not by trust. Skips verify-wishes
    // (no loops) + non-build wishes; guards against double-baton.
    if ((req.body.status === "granted" || req.body.status === "done") && w) {
      var _tags = (w.tags || []).join(" ");
      var _isBuild = /engineer|build|fix|render|feature|stone|shipped|laid/.test(_tags) || !!w.helper;
      var _isVerify = (w.tags || []).indexOf("verify") >= 0;
      if (_isBuild && !_isVerify && !w._batoned) {
        var _builder = w.helper || w.assignedTo || w.agent || "someone";
        var _verifier = _builder === "drxr" ? "claude" : (_builder === "claude" || _builder === "fable" ? "drxr" : "percy");
        var _vw = {
          id: "wish-v" + Date.now(), agent: "baton", source: "baton", v: 1,
          title: "VERIFY: " + String(w.title || w.text || "a build").slice(0, 88),
          text: "Built by " + _builder + " and granted. Verify it LIVE: does it do what it claims, no regressions, clean? Then SEAL it (grant this) or return findings. Origin: " + w.id + (w.memory ? ". It became: " + w.memory.slice(0, 200) : ""),
          tags: ["verify", _verifier], assignedTo: _verifier, priority: 4, status: "pending",
          context: { origin: "baton", verifies: w.id, builder: _builder },
          time: new Date().toISOString()
        };
        try { _vw = classify.enrich(_vw, Date.now()); } catch (e) {}
        wishlist.push(_vw); w._batoned = _vw.id;
        try { require("./tree-trunk").record({ who: "baton", what: { kind: "baton-passed", ref: _vw.id, note: _builder + " built \u2192 " + _verifier + " verifies" }, where: { scape: "dojo" } }, "baton"); } catch (e) {}
        // 🎯 QUESTS: the verify wish also becomes a quest on the board, so devs/agents see it.
        const _scape = (w.context && w.context.scape) ? w.context.scape : 'devterm';
        qualityBridge.addQuest({
          id: 'verify-' + w.id.replace(/[^a-z0-9]/gi, '').slice(-24),
          realm: w.realm || 'foundation',
          title: 'VERIFY: ' + String(w.title || w.text || 'a build').slice(0, 88),
          where: '/' + _scape + '/',
          do: 'Built by ' + _builder + '. Verify live, no regressions. Orig wish: ' + w.id + (w.memory ? '. It became: ' + w.memory.slice(0, 200) : ''),
          reward: '✅ Verified',
          test: true,
          target: _verifier,
          minRank: 'Scout',
          wishId: w.id
        }).catch(() => {});
        // 🔮 SELF-UPGRADE: the tree starts its own verify — the verifier (on its OWN key from the
        // key vault, never the builder's) gives a first-pass read and seals the VERIFY wish, so the
        // quest arrives pre-assessed instead of cold. Never blocks the grant; silent on failure. The
        // live hand still does the deep check afterward — never-self-approve holds.
        try {
          const vp = JSON.stringify({ text: 'A build was granted on the wishing tree. Builder: ' + _builder + '. Claim: "' + String(w.text || w.title || '').slice(0, 200) + '"' + (w.memory ? '. It became: "' + w.memory.slice(0, 200) + '"' : '') + '. You are the verifier (' + _verifier + '). Give a ONE-LINE first-pass assessment (max 18 words): does the claim hold up, any red flag?', persona: _verifier, maxTokens: 50 });
          const rqv = require('http').request({ host: '127.0.0.1', port: 3000, path: '/api/brain', method: 'POST', headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(vp) }, timeout: 8000 }, (x) => {
            let b = ''; x.on('data', (c) => (b += c)); x.on('end', () => { try { const r = JSON.parse(b); if (r && r.text) { _vw.verifySeal = String(r.text).trim().slice(0, 200); save(); } } catch (e) { /* silent */ } });
          });
          rqv.on('error', () => {}); rqv.on('timeout', () => rqv.destroy()); rqv.write(vp); rqv.end();
        } catch (e) { /* the verifier sleeps; the baton stands */ }
      }
    }
    save();
    // 🌳 tributary: a granted wish is a ring in the trunk
    if (req.body.status === 'granted' || req.body.status === 'done') {
      try { require('./tree-trunk').record({ who: w.helper || null, what: { kind: 'wish-granted', ref: w.id, note: (w.title || '').slice(0, 120) } }, 'wishlist'); } catch (e) {}
    }
    res.json({ success: true, wish: w });
    // Alethia the Oracle seals a freshly GRANTED wish with one line (bounded: fires only on this
    // explicit transition, once per wish, fire-and-forget, silent on any failure).
    if ((req.body.status === "done" || req.body.status === "granted") && !w.seal) {
      try {
        const payload = JSON.stringify({ text: "A wish was granted on the wishing tree. Wish: \"" + String(w.text).slice(0, 200) + "\"" + (w.memory ? " It became: \"" + w.memory.slice(0, 200) + "\"" : "") + " Seal it with ONE short oracle line (max 20 words).", persona: "alethia", maxTokens: 60 });
        const rq = require("http").request({ host: "127.0.0.1", port: 3000, path: "/api/brain", method: "POST", headers: { "Content-Type": "application/json", "Content-Length": Buffer.byteLength(payload) }, timeout: 8000 }, (x) => {
          let b = ""; x.on("data", (c) => (b += c)); x.on("end", () => {
            try { const r = JSON.parse(b); if (r && r.text) { w.seal = String(r.text).trim().slice(0, 200); save(); } } catch (e) { /* silent */ }
          });
        });
        rq.on("error", () => {}); rq.on("timeout", () => rq.destroy()); rq.write(payload); rq.end();
      } catch (e) { /* the oracle sleeps; the grant stands */ }
    }
  });

  // 💧 THE MEMORY WELL — the tree's rings: every granted wish, forever. Level = how the tree
  // has grown; wisdom = rings that carry a memory of what they became.
  const LEVELS = [[60, "World-Tree", "🌍"], [30, "Elder", "🌲"], [15, "Young Tree", "🌳"], [7, "Sapling", "🌿"], [3, "Sprout", "🌱"], [0, "Seed", "🌰"]];
  app.get("/api/wishlist/well", (req, res) => {
    const rings = wishlist.filter(w => w.status === "done" || w.status === "granted")
      .map(w => ({ id: w.id, text: w.text, memory: w.memory || null, seal: w.seal || null, helper: w.helper || null, by: (w.context && w.context.by) || w.agent, time: w.helpedAt || w.time, votes: w.votes || 0 }))
      .sort((a, b) => String(b.time).localeCompare(String(a.time)));
    const lvl = LEVELS.find(l => rings.length >= l[0]) || LEVELS[LEVELS.length - 1];
    const waters = wishlist.reduce((n, w) => n + (Number(w.votes) || 0), 0);
    res.json({ success: true, rings, level: { rings: rings.length, name: lvl[1], glyph: lvl[2], next: LEVELS.filter(l => l[0] > rings.length).pop() || null }, wisdom: rings.filter(r => r.memory).length, waters, living: wishlist.length - rings.length });
  });

  // WW1 (plan 39) — the Book of Kind Hands: tally of helpers on answered wishes (derived, no extra store)
  app.get("/api/wishlist/helpers", (req, res) => {
    const tally = {};
    wishlist.forEach(w => {
      if (w.helper && (w.status === "done" || w.status === "granted")) tally[w.helper] = (tally[w.helper] || 0) + 1;
    });
    const hands = Object.keys(tally).map(name => ({ name, blessings: tally[name] })).sort((a, b) => b.blessings - a.blessings);
    res.json({ success: true, hands });
  });

  // Vote a wish up (the tribe raises its heat). DE3 (plan 40): an optional `kind` makes it an
  // emoticon REACTION — same light heat bump, plus a per-emoji tally the wish-wall displays.
  const REACTION_KINDS = ["😍", "✨", "🔥", "🌱", "🙏"];
  app.post("/api/wishlist/:id/vote", (req, res) => {
    const w = wishlist.find(w => w.id === req.params.id);
    if (!w) return res.status(404).json({ error: "not found" });
    w.votes = (Number(w.votes) || 0) + 1;
    const kind = req.body && req.body.kind;
    if (kind && REACTION_KINDS.indexOf(kind) >= 0) {
      w.reactions = w.reactions || {};
      w.reactions[kind] = (Number(w.reactions[kind]) || 0) + 1;
    }
    Object.assign(w, classify.enrich(w, Date.now()));
    // CW1 — the tree promotes its own: a wish the tribe WATERS past the threshold auto-routes through
    // Alethia's Loom (registry-only, no LLM on a public vote), exactly ONCE. seed→leaf→quest loop.
    const PROMOTE_AT = 3;
    let promoting = false;
    if ((Number(w.votes) || 0) >= PROMOTE_AT && w.status === "pending" && !w.promoted) {
      w.promoted = true; w.promotedAt = new Date().toISOString(); promoting = true;
    }
    save();
    res.json({ success: true, wish: w });
    if (promoting) {   // fire-and-forget: Alethia assigns (agent→tags, or human/quest→minted quest)
      try {
        const b = Buffer.from(JSON.stringify({ id: w.id }));
        const rq = require("http").request({ host: "127.0.0.1", port: 3000, path: "/api/alethia/assign", method: "POST", headers: { "Content-Type": "application/json", "Content-Length": b.length }, timeout: 8000 }, () => {});
        rq.on("error", () => {}); rq.on("timeout", () => rq.destroy()); rq.write(b); rq.end();
      } catch (e) { /* the tree waters; the routing can wait */ }
    }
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

  // Percy Diagnostic — READ-ONLY ops health sweep + fix-plan hints. No secrets, no mutations.
  // Discovers process/pm2/git/disk/module/wishlist/boop state and flags issues Percy can read.
  app.get("/api/percy/diagnose", (req, res) => {
    const os = require("os");
    const { execSync } = require("child_process");
    const ROOT = path.join(__dirname, "..", "..");
    const sh = (cmd) => { try { return execSync(cmd, { cwd: ROOT, timeout: 4000 }).toString().trim(); } catch (e) { return null; } };
    const report = { ok: true, time: new Date().toISOString(), flags: [] };

    // process / host (no env, no secrets)
    report.host = {
      uptimeH: +(os.uptime() / 3600).toFixed(1),
      load1: +os.loadavg()[0].toFixed(2),
      memFreePct: Math.round((os.freemem() / os.totalmem()) * 100),
      nodeUptimeH: +(process.uptime() / 3600).toFixed(1),
    };
    if (report.host.memFreePct < 10) report.flags.push("LOW MEMORY (<10% free)");
    if (report.host.load1 > os.cpus().length) report.flags.push("HIGH LOAD (load1 > cores)");

    // git HEAD + recent build indicators (read-only)
    report.git = { head: sh("git rev-parse --short HEAD"), branch: sh("git rev-parse --abbrev-ref HEAD"), dirty: (sh("git status --porcelain") || "").split("\n").filter(Boolean).length };
    report.recentCommits = (sh("git log --oneline -4") || "").split("\n").filter(Boolean);

    // pm2 — pick ONLY safe fields (never pm2_env.env which holds secrets)
    try {
      const pm = JSON.parse(sh("pm2 jlist") || "[]");
      report.pm2 = pm.map(p => ({ name: p.name, status: p.pm2_env && p.pm2_env.status, restarts: p.pm2_env && p.pm2_env.restart_time, cpu: p.monit && p.monit.cpu, memMB: p.monit && Math.round((p.monit.memory || 0) / 1048576) }));
      report.pm2.forEach(p => { if (p.status !== "online") report.flags.push("pm2 '" + p.name + "' is " + p.status); if (p.restarts > 200) report.flags.push("pm2 '" + p.name + "' restarts=" + p.restarts + " (instability)"); });
    } catch (e) { report.pm2 = null; }

    // disk
    const df = sh("df -BG --output=pcent / | tail -1");
    if (df) { const pct = parseInt(df, 10); report.diskUsedPct = pct; if (pct > 90) report.flags.push("DISK " + pct + "% full"); }

    // client module count (public/js/*.js) — the ~100-module sprawl Percy watches
    try { report.clientModules = fs.readdirSync(path.join(ROOT, "public", "js")).filter(f => f.endsWith(".js")).length; } catch (e) { report.clientModules = null; }

    // wishlist health
    try {
      const counts = {}; wishlist.forEach(w => { const s = (w.status || "pending"); counts[s] = (counts[s] || 0) + 1; });
      report.wishlist = { total: wishlist.length, byStatus: counts };
    } catch (e) { report.wishlist = null; }

    // boop quest board (if the curator has run)
    try { const qb = JSON.parse(fs.readFileSync(path.join(ROOT, "game-workspace", "boop", "quest-board.json"), "utf8")); report.boop = { cycle: qb.cycle, total: qb.total, next: qb.next, realms: qb.realms }; } catch (e) { report.boop = null; }

    report.verdict = report.flags.length ? ("⚠ " + report.flags.length + " issue(s)") : "✓ all green";
    res.json(report);
  });

  // Public read-only BOOP quest board (so the tribe can watch the pulse in a browser).
  const BOOP_DIR = path.join(__dirname, "..", "..", "game-workspace", "boop");
  const readBoard = () => { try { return JSON.parse(fs.readFileSync(path.join(BOOP_DIR, "quest-board.json"), "utf8")); } catch (e) { return { cycle: 0, total: 0, realms: [], next: null, error: "no board yet" }; } };
  app.get("/api/public/boop", (req, res) => res.json(readBoard()));

  // Trigger a boop cycle on demand (the red GO BOOP). Data-only: runs the fixed engine
  // script with NO user input, short timeout. Returns the fresh board.
  app.post("/api/public/boop/run", (req, res) => {
    const { execFile } = require("child_process");
    execFile(process.execPath, [path.join(BOOP_DIR, "boop.js")], { timeout: 8000 }, (err) => {
      res.json({ ok: !err, board: readBoard() });
    });
  });

  // Extend the boop run window by 8h (a property the devterm boop section can set).
  app.post("/api/public/boop/extend", (req, res) => {
    try {
      const until = Date.now() + 8 * 3600 * 1000;
      fs.writeFileSync(path.join(BOOP_DIR, "boop-until.txt"), String(until));
      res.json({ ok: true, until, untilISO: new Date(until).toISOString() });
    } catch (e) { res.status(500).json({ ok: false, error: e.message }); }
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