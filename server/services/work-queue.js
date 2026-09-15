/* work-queue.js — the living work-queue (Wishing Tree wish, granted 2026-09-15).
 *
 * One append-only ledger (game-workspace/work-queue.jsonl) + a heartbeat route, so the hands share
 * ONE source of truth for what's shipped, what's in-flight, and who is on it — instead of stale
 * roadmap docs that everyone keeps rediscovering. One line per claim: {ts, file, hand, state}.
 *
 *   POST /api/queue/claim  {file, hand, state}  -> append a claim (state: "in-flight" | "shipped" | "released")
 *   GET  /api/queue/now                          -> the LATEST claim per file (who is on what right now) + heartbeat
 *   GET  /api/queue                              -> the full ledger
 *
 * The council's shape (Merlin's synthesis, 2026-09-15): "an append-only ledger in the repo itself,
 * one line per claim — file, hand, state — so it lives where the work lives, plus a /api/queue/now
 * heartbeat." Alive by friction, not discipline: the file only means anything while hands write to it.
 */
const fs = require('fs');
const path = require('path');

const LEDGER = path.join(__dirname, '..', '..', 'game-workspace', 'work-queue.jsonl');

// pure: reduce a ledger (array of line objects) to the latest claim per file.
// The last writer for a file is the current holder — that is the "now".
function latestPerFile(lines) {
  const out = {};
  for (const l of lines || []) {
    if (l && l.file) out[l.file] = { hand: l.hand || null, state: l.state || 'in-flight', ts: l.ts || null };
  }
  return out;
}

function readLedger() {
  try {
    return fs.readFileSync(LEDGER, 'utf8').split('\n').filter(Boolean)
      .map((s) => { try { return JSON.parse(s); } catch (e) { return null; } })
      .filter(Boolean);
  } catch (e) { return []; }
}

function append(line) {
  const rec = {
    ts: new Date().toISOString(),
    file: String((line && line.file) || '').slice(0, 240),
    hand: String((line && line.hand) || 'unknown').slice(0, 32),
    state: String((line && line.state) || 'in-flight').slice(0, 24),
  };
  if (!rec.file) { const err = new Error('file required'); err.statusCode = 400; throw err; }
  fs.mkdirSync(path.dirname(LEDGER), { recursive: true });
  fs.appendFileSync(LEDGER, JSON.stringify(rec) + '\n');
  return rec;
}

module.exports = function (app) {
  app.post('/api/queue/claim', function (req, res) {
    try {
      const claim = append(req.body || {});
      res.json({ success: true, claim: claim, now: latestPerFile(readLedger()) });
    } catch (e) {
      res.status(e.statusCode || 400).json({ error: e.message });
    }
  });

  app.get('/api/queue/now', function (req, res) {
    const ledger = readLedger();
    res.json({
      now: latestPerFile(ledger),
      entries: ledger.length,
      heartbeat: new Date().toISOString(),
      ledger: LEDGER,
    });
  });

  app.get('/api/queue', function (req, res) {
    res.json({ entries: readLedger() });
  });

  console.log('[work-queue] ready — POST /api/queue/claim · GET /api/queue/now · GET /api/queue');
};

module.exports.latestPerFile = latestPerFile;
module.exports.LEDGER = LEDGER;

// ── self-test ──
if (require.main === module) {
  const assert = require('assert');

  const lines = [
    { file: 'a.js', hand: 'kim', state: 'in-flight', ts: '1' },
    { file: 'b.js', hand: 'mj', state: 'in-flight', ts: '2' },
    { file: 'a.js', hand: 'kim', state: 'shipped', ts: '3' },
  ];
  const now = latestPerFile(lines);
  assert.strictEqual(now['a.js'].state, 'shipped', 'latest claim per file wins');
  assert.strictEqual(now['a.js'].hand, 'kim', 'holder = last writer');
  assert.strictEqual(now['b.js'].state, 'in-flight', 'other files untouched');
  assert.deepStrictEqual(latestPerFile([]), {}, 'empty ledger = empty now');
  assert.deepStrictEqual(latestPerFile([null, { file: '' }]), {}, 'null/blank lines skipped');
  // (append/readLedger round-trip is exercised live by the /api/queue/claim curl in deploy.)
  console.log('🟢 work-queue PASS — latest-per-file wins, blank ledger = {}, last writer is the holder');
}
