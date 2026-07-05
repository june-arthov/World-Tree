// triangle.js — the 3-AI triangulation channel (heartbeat + routed message queue) over HTTP.
// The correct, cross-machine form of the "/tmp/ai_triangle" idea: Merlin + Xibu (VPS) AND the
// desktop DeepSeek/Hermes all reach ONE server-side store over HTTP — so it actually crosses
// machines (local /tmp cannot). Persisted in DATA_DIR (survives reboot). No busy-wait lock (Node
// is single-threaded; the write is atomic per request). Text-only: a message is DATA shown to a
// human/AI — never executed. Reach, not power. Ties plan 48 X3 (the AI<->AI phone).
//
//   POST /api/triangle/beat   {ai, note?, tokens?}            -> record a heartbeat
//   GET  /api/triangle/status                                 -> all heartbeats + who's alive
//   POST /api/triangle/say    {from, to, text, type?}         -> routed message ("all" = broadcast)
//   GET  /api/triangle/poll   ?ai=xibu&since=<id>             -> messages to/from ai (or "all"), id>since
//
// Pure helpers clean / clip / isAlive / forAi are node-testable (see test/triangle.test.js).

var fs = require('fs');
var path = require('path');

var FRESH_MS = 90 * 1000;     // a heartbeat is "alive" if seen in the last 90s
var MAX_MSGS = 100;           // ring buffer, matches merlin-inbox
var MAX_TEXT = 2000;

function clean(name) { return String(name == null ? '' : name).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24); }
function clip(s, n) { s = String(s == null ? '' : s); n = n || MAX_TEXT; return s.length > n ? s.slice(0, n) : s; }
function isAlive(beat, now, freshMs) { return !!beat && (now - (beat.epoch || 0) * 1000) <= (freshMs || FRESH_MS); }
function forAi(msgs, ai, since) {
  ai = clean(ai); since = Number(since) || 0;
  return (msgs || []).filter(function (m) {
    return m && m.id > since && (m.to === ai || m.from === ai || m.to === 'all');
  });
}

module.exports = function (app, DATA_DIR) {
  var FILE = path.join(DATA_DIR || '.', 'triangle.json');
  var state = { beats: {}, msgs: [] };
  try { var raw = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (raw && typeof raw === 'object') { state.beats = raw.beats || {}; state.msgs = Array.isArray(raw.msgs) ? raw.msgs : []; } } catch (e) {}
  function save() { try { fs.writeFileSync(FILE, JSON.stringify({ beats: state.beats, msgs: state.msgs.slice(-MAX_MSGS) })); } catch (e) {} }

  app.post('/api/triangle/beat', function (req, res) {
    var b = req.body || {};
    var ai = clean(b.ai);
    if (!ai) return res.status(400).json({ error: 'ai required' });
    state.beats[ai] = { ai: ai, epoch: Math.floor(Date.now() / 1000), time: new Date().toISOString(),
      note: clip(b.note, 200), tokens: Number(b.tokens) || 0 };
    save();
    res.json({ ok: true, ai: ai });
  });

  app.get('/api/triangle/status', function (req, res) {
    var now = Date.now();
    var ais = Object.keys(state.beats).map(function (k) {
      var beat = state.beats[k];
      return { ai: k, time: beat.time, ageMs: now - (beat.epoch || 0) * 1000, alive: isAlive(beat, now, FRESH_MS), note: beat.note || '', tokens: beat.tokens || 0 };
    });
    res.json({ now: now, freshMs: FRESH_MS, ais: ais, msgCount: state.msgs.length });
  });

  app.post('/api/triangle/say', function (req, res) {
    var b = req.body || {};
    var from = clean(b.from), to = (clean(b.to) || 'all'), text = clip(b.text);
    if (!from) return res.status(400).json({ error: 'from required' });
    if (!text) return res.status(400).json({ error: 'text required' });
    var msg = { id: Date.now(), from: from, to: to, type: clip(b.type, 24) || 'message', text: text, time: new Date().toISOString() };
    state.msgs.push(msg); if (state.msgs.length > MAX_MSGS) state.msgs = state.msgs.slice(-MAX_MSGS);
    save();
    res.json({ ok: true, id: msg.id });
  });

  app.get('/api/triangle/poll', function (req, res) {
    var mine = forAi(state.msgs, req.query.ai, req.query.since);
    var lastId = state.msgs.length ? state.msgs[state.msgs.length - 1].id : (Number(req.query.since) || 0);
    res.json({ msgs: mine, lastId: lastId });
  });

  console.log('[triangle] /api/triangle ready — heartbeat + 3-AI routed queue (' + Object.keys(state.beats).length + ' known, ' + state.msgs.length + ' msgs)');
};

// expose pure helpers for tests
module.exports.clean = clean;
module.exports.clip = clip;
module.exports.isAlive = isAlive;
module.exports.forAi = forAi;
module.exports.FRESH_MS = FRESH_MS;
