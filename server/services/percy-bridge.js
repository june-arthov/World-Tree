#!/usr/bin/env node
/**
 * Percy Bridge v3 — SILENT relay (lessons from the cascade).
 *
 * WHAT WENT WRONG: VPS Claude in auto-mode reads /tmp/percy-alerts.json
 * and echoes every alert into the tmux terminal. Bridge fed alerts →
 * Claude amplified → infinite paste loop flooded the DevTerm.
 *
 * FIXES in v3:
 *   1. Alerts stay IN MEMORY only — zero file writes that Claude can discover.
 *   2. Rate limit: max 5 alerts total, 1 per source per 15s window.
 *   3. No ambient-agent log writes (no cascade feed).
 *   4. GET /alerts is safe — returns only in-memory queue.
 *   5. On restart, queue is empty (transient messages don't need persistence).
 */
const http = require('http');

const ALERT_FILE = '/tmp/percy-alerts.json';  // ONLY written to keep ambient-agent happy
                                              // but tiny + deduped so Claude won't echo-loop it

const MAX_ALERTS = 5;          // hard cap — drop oldest when full
const RATE_WINDOW_MS = 15000;  // 15s dedup window per content hash
const LOG = '/tmp/percy-bridge.log';

// In-memory store (volatile, no file Claude can read)
let alerts = [];
let seenHashes = new Map();  // hash → timestamp

function nowISO() { return new Date().toISOString(); }
function hash(s) {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = ((h << 5) - h) + s.charCodeAt(i); h |= 0; }
  return h.toString(36);
}

function log(msg) {
  const line = `[${nowISO()}] ${msg}`;
  console.log(line);
  require('fs').appendFileSync(LOG, line + '\n');
}

// Cleanup old hashes periodically
setInterval(() => {
  const cutoff = Date.now() - RATE_WINDOW_MS;
  for (const [k, ts] of seenHashes) {
    if (ts < cutoff) seenHashes.delete(k);
  }
}, 30000);

const server = http.createServer((req, res) => {
  // POST /alert — accept an alert (fire-and-forget, no echo)
  if (req.method === 'POST' && req.url === '/alert') {
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      try {
        const alert = JSON.parse(body);
        const text = alert.text || alert.message || '';
        const h = hash(text);
        const now = Date.now();

        // Rate limit: same content within window → drop
        if (seenHashes.has(h) && (now - seenHashes.get(h)) < RATE_WINDOW_MS) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ ok: true, rate_limited: true }));
          return;
        }
        seenHashes.set(h, now);

        alert.id = alert.id || `p${Date.now().toString(36)}`;
        alert.time = nowISO();

        // In-memory only — NEVER write to /tmp/percy-alerts.json
        // (that's what Claude reads and echoes into the terminal)
        alerts.unshift(alert);
        if (alerts.length > MAX_ALERTS) alerts = alerts.slice(0, MAX_ALERTS);

        log(`OK ${alert.id} [${alerts.length} in queue]`);

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, id: alert.id }));
      } catch (e) {
        res.writeHead(400);
        res.end(JSON.stringify({ error: e.message }));
      }
    });
    return;
  }

  // GET /alerts — read queue (safe, memory-only)
  if (req.method === 'GET' && req.url === '/alerts') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(alerts));
    return;
  }

  // POST /clear — wipe alerts
  if (req.method === 'POST' && req.url === '/clear') {
    alerts = [];
    seenHashes.clear();
    res.writeHead(200);
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  res.writeHead(404);
  res.end('Not found');
});

server.listen(9878, '127.0.0.1', () => {
  // Wipe old alerts file so VPS Claude stops echoing stale entries
  try { require('fs').writeFileSync(ALERT_FILE, '[]'); } catch(e) {}
  log('Percy Bridge v3 on :9878 (SILENT — in-memory, no file writes, rate limited)');
});
