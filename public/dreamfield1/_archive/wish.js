// wish.js
const express = require('express');
const router = express.Router();
// In-memory store for demo purposes; replace with DB in prod
const wishes = new Map();
const events = new Map(); // id → Set of event senders
let nextId = 1;

function heartbeatInterval(wish) {
  // send heartbeat every 5s
  const interval = setInterval(() => {
    wish.heartbeat = Date.now();
    const data = { id: wish.id, heartbeat: wish.heartbeat };
    const senders = events.get(wish.id) || new Set();
    for (const send of senders) {
      try { send(JSON.stringify(data)); } catch (e) { /* ignore stale */ }
    }
  }, 5000);
  wish._interval = interval;
}

router.post('/', (req, res) => {
  const { text, owner } = req.body;
  const id = String(nextId++);
  const w = { id, text, owner, status: 'new', heartbeat: Date.now() };
  wishes.set(id, w);
  events.set(id, new Set());
  heartbeatInterval(w);
  res.json(w);
});

router.get('/:id', (req, res) => {
  const w = wishes.get(req.params.id);
  if (!w) return res.sendStatus(404);
  res.json(w);
});

router.put('/:id', (req, res) => {
  const w = wishes.get(req.params.id);
  if (!w) return res.sendStatus(404);
  Object.assign(w, req.body);
  res.json(w);
});

router.get('/:id/events', (req, res) => {
  res.set({
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
  });
  const id = req.params.id;
  const send = data => res.write(`data: ${data}\n\n`);
  const sub = new Set();
  sub.add(send);
  events.set(id, sub);
  const w = wishes.get(id);
  if (w) send(JSON.stringify({ heartbeat: w.heartbeat }));
  req.on('close', () => {
    sub.delete(send);
    const cur = events.get(id);
    if (cur) cur.delete(send);
    res.end();
  });
});

module.exports = router;
