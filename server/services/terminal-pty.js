// ═══ T3: SERVER PTY BRIDGE — WebSocket terminal + AI agent spawn ═══
// node-pty → real bash → WebSocket → xterm.js in browser
// Auto-spawns codex/aider AI agent inside terminal

const pty = require("node-pty");
const { spawn } = require("child_process");
const crypto = require("crypto");

module.exports = function(app, wss) {
  const sessions = new Map(); // sessionId -> { pty, ws, agent }

  // Spawn a PTY session
  app.post("/api/terminal/spawn", (req, res) => {
    const cols = req.body.cols || 80;
    const rows = req.body.rows || 24;
    const cwd = req.body.cwd || "/root/dashboard_v3";
    const withAgent = req.body.agent !== false;
    const sessionId = crypto.randomBytes(8).toString("hex");

    // Determine shell
    const shell = process.env.SHELL || "/bin/bash";

    // Spawn PTY
    const term = pty.spawn(shell, [], {
      name: "xterm-256color",
      cols: cols, rows: rows,
      cwd: cwd,
      env: Object.assign({}, process.env, { 
        TERM: "xterm-256color",
        PS1: "\\[\\e[35m\\]⚡\\[\\e[0m\\] \\[\\e[36m\\]\\w\\[\\e[0m\\] \\[\\e[90m\\]→\\[\\e[0m\\] "
      })
    });

    const session = { term, ws: null, agent: null, cwd };
    sessions.set(sessionId, session);

    // Handle PTY output
    term.onData((data) => {
      if (session.ws && session.ws.readyState === 1) {
        try { session.ws.send(data); } catch(e) {}
      }
    });

    term.onExit((code) => {
      console.log(`[PTY] Session ${sessionId} exited with code ${code.signal || code.exit}`);
      if (session.ws) {
        try { session.ws.send("\r\n\x1b[90m[Terminal session ended]\x1b[0m\r\n"); } catch(e) {}
        try { session.ws.close(); } catch(e) {}
      }
      sessions.delete(sessionId);
    });

    // Auto-spawn AI agent inside PTY
    if (withAgent) {
      setTimeout(() => {
        // Welcome banner
        term.write("\r\n\x1b[1;32m🤖 AI AGENT ACTIVATED\x1b[0m\r\n");
        term.write("\x1b[90mWorking directory: /root/dashboard_v3\x1b[0m\r\n");
        term.write("\x1b[90mType commands or let the agent work. Try:\x1b[0m\r\n");
        term.write("\x1b[33m  echo \"make a spinning red cube\" | codex\x1b[0m\r\n");
        term.write("\x1b[33m  ls public/js/\x1b[0m\r\n");
        term.write("\r\n");
        
        // Check if codex CLI is available
        const check = spawn("which", ["codex"], { cwd, env: process.env, timeout: 3000 });
        let codexPath = "";
        check.stdout.on("data", (d) => { codexPath += d.toString(); });
        check.on("close", () => {
          if (codexPath.trim()) {
            term.write(`\x1b[90mCodex CLI found at ${codexPath.trim()}\x1b[0m\r\n`);
            term.write("\x1b[90mAgent ready. Type 'codex' to activate.\x1b[0m\r\n");
          } else {
            term.write("\x1b[90mCodex CLI not installed. Install with: npm i -g @anthropic-ai/codex\x1b[0m\r\n");
            term.write("\x1b[90mFalling back to interactive bash. Direct commands work.\x1b[0m\r\n");
          }
          term.write("\r\n$ ");
        });
      }, 500);
    }

    res.json({ success: true, sessionId, cols, rows, agent: withAgent });
  });

  // WebSocket upgrade for PTY I/O
  // Use a separate listener that only fires for /api/terminal/ paths
  wss.on("connection", (ws, req) => {
    // Only handle /api/terminal/ paths
    if (!req || !req.url || req.url.indexOf("/api/terminal/") === -1) return; // skip non-terminal WS
    
    const sessionId = req.url.split("/api/terminal/")[1];
    const session = sessions.get(sessionId);
    
    if (!session) {
      ws.send("Session not found. Please spawn a new terminal.\r\n");
      ws.close();
      return;
    }

    session.ws = ws;
    console.log(`[PTY] WebSocket connected to session ${sessionId}`);

    ws.on("message", (raw) => {
      try {
        const msg = JSON.parse(raw);
        if (msg.type === "input" && msg.data) {
          session.term.write(msg.data);
        } else if (msg.type === "resize") {
          session.term.resize(msg.cols, msg.rows);
        }
      } catch(e) {}
    });

    ws.on("close", () => {
      session.ws = null;
      console.log(`[PTY] WebSocket disconnected from session ${sessionId}`);
    });
  });

  // List active sessions
  app.get("/api/terminal/sessions", (req, res) => {
    const list = [];
    sessions.forEach((s, id) => list.push({ id, cwd: s.cwd, connected: !!s.ws }));
    res.json({ sessions: list });
  });

  // Write command directly
  app.post("/api/terminal/:id/write", (req, res) => {
    const session = sessions.get(req.params.id);
    if (!session) return res.status(404).json({ error: "session not found" });
    session.term.write(req.body.command + "\r");
    res.json({ ok: true });
  });

  console.log("[T3] PTY Terminal bridge loaded");
  return { sessions };
};
