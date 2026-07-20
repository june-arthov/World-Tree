const http = require("http");
const COLYSEUS_PORT = 2567;
const CHECK_INTERVAL = 5000;

const state = { lastWsClients: 0, lastRoomCount: 0, events: [], wsDrops: 0, colyseusDowns: 0 };

function api(path) {
  return new Promise((resolve) => {
    http.get("http://127.0.0.1:3000" + path, { timeout: 3000 }, (res) => {
      let body = "";
      res.on("data", d => body += d);
      res.on("end", () => { try { resolve(JSON.parse(body)); } catch(e) { resolve(null); } });
    }).on("error", () => resolve(null));
  });
}

async function check() {
  const issues = [];

  // Check 1: WS client count
  try {
    const h = await api("/api/health");
    if (h) {
      const ws = h.wsClients || 0;
      if (state.lastWsClients > 4 && ws < state.lastWsClients * 0.5) {
        issues.push({ type: "WS_DROP", sev: "warn", detail: `WS ${state.lastWsClients}→${ws}`, ts: new Date().toISOString() });
        state.wsDrops++;
      }
      state.lastWsClients = ws;
      state.lastRoomCount = h.roomCount || 0;
    }
  } catch(e) {}

  // Check 2: Colyseus health
  try {
    await new Promise((resolve, reject) => {
      const req = http.get("http://127.0.0.1:" + COLYSEUS_PORT, { timeout: 2000 }, () => resolve());
      req.on("error", reject);
    });
  } catch(e) {
    issues.push({ type: "COLYSEUS_DOWN", sev: "error", detail: "Colyseus unreachable", ts: new Date().toISOString() });
    state.colyseusDowns++;
  }

  if (issues.length > 0) {
    for (const i of issues) console.log("[Consistency] " + i.sev.toUpperCase() + " " + i.type + ": " + i.detail);
    state.events.push(...issues);
    while (state.events.length > 100) state.events.shift();
  }
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      status: "ok", events: state.events.length, wsClients: state.lastWsClients,
      rooms: state.lastRoomCount, wsDrops: state.wsDrops, colyseusDowns: state.colyseusDowns,
      lastEvents: state.events.slice(-10), uptime: process.uptime()
    }));
    return;
  }
  if (req.url === "/events") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify(state.events));
    return;
  }
  res.writeHead(404); res.end("consistency v2.0");
});

server.listen(3192, "127.0.0.1", () => console.log("[Consistency] Monitor v2 on :3192"));
check();
setInterval(check, CHECK_INTERVAL);
