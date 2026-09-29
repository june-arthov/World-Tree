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

// A CHANNEL/TOPIC on the bus — the pub/sub taxonomy from the Hyper Sigil orchestration brief, adopted
// WITHOUT Redis. A topic looks like 'dreamfield:presence' or 'user:<id>:reflection': lowercase words
// joined by colons. Optional and backward-compatible — a message with no channel behaves exactly as
// before (routed by from/to), so nothing that reads the bus today breaks.
function cleanChannel(c) {
  return String(c == null ? '' : c).toLowerCase().replace(/[^a-z0-9_:.-]/g, '').slice(0, 80) || null;
}
function clean(name) { return String(name == null ? '' : name).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 24); }
function clip(s, n) { s = String(s == null ? '' : s); n = n || MAX_TEXT; return s.length > n ? s.slice(0, n) : s; }
function isAlive(beat, now, freshMs) { return !!beat && (now - (beat.epoch || 0) * 1000) <= (freshMs || FRESH_MS); }
function forAi(msgs, ai, since, channel) {
  ai = clean(ai); since = Number(since) || 0;
  channel = cleanChannel(channel);
  return (msgs || []).filter(function (m) {
    if (!(m && m.id > since)) return false;
    // A channel query narrows to that topic (any sender/recipient on it). Without one, the existing
    // from/to routing is unchanged — so a channel is an ADDITIONAL lens, never a new requirement.
    if (channel) return m.channel === channel;
    return m.to === ai || m.from === ai || m.to === 'all';
  });
}

module.exports = function (app, DATA_DIR) {
  var FILE = path.join(DATA_DIR || '.', 'triangle.json');
  var state = { beats: {}, msgs: [] };
  try { var raw = JSON.parse(fs.readFileSync(FILE, 'utf8')); if (raw && typeof raw === 'object') { state.beats = raw.beats || {}; state.msgs = Array.isArray(raw.msgs) ? raw.msgs : []; } } catch (e) {}
  function save() { try { fs.writeFileSync(FILE, JSON.stringify({ beats: state.beats, msgs: state.msgs.slice(-MAX_MSGS) })); } catch (e) {} }

  /* WHAT KIND OF PRESENCE IS THIS? Three different things were being recorded in one
   * field called `alive`, and that is how this system lied twice in opposite directions.
   *
   * FALSE GREEN: council-agents.js runs beatAll() on a timer, posting {ai:'percy'} on
   * percy's behalf. Nothing distinguished that from percy itself being responsive, so
   * percy/drxr/alethia read alive=12s forever — while being, per CLAUDE.md, deliberately
   * CANNED theatrical NPCs. A light that cannot go out is not an indicator.
   *
   * FALSE RED: devterm2's agent beat is 83h stale while devterm2 is working right now,
   * because nothing calls triangle-beat.sh. Reported dead while alive.
   *
   * Both are the same mistake I shipped in shell-rig yesterday: reporting ONE kind of a
   * thing as though it were the whole thing, so an absence in one channel reads as absence
   * overall. The fix there was rigKinds; the fix here is the same shape.
   *
   *   host  — a console process exists. Cron-provable, says nothing about responsiveness.
   *   agent — the agent itself reported in. ONLY the agent can produce this.
   *   proxy — something beat ON BEHALF of it. Never counts as agent presence.
   *
   * `kind` defaults to 'unattributed' rather than 'agent': a caller that did not say what
   * it was proving has not proved anything, and defaulting to the strongest claim is what
   * made the old field untrustworthy. `alive` is kept exactly as it was so nothing that
   * reads it breaks — this adds a truthful field beside it rather than redefining one. */
  var KINDS = { host: 1, agent: 1, proxy: 1, unattributed: 1 };

  app.post('/api/triangle/beat', async function (req, res) {
    var b = req.body || {};
    var ai = clean(b.ai);
    if (!ai) return res.status(400).json({ error: 'ai required' });
    var kind = clean(b.kind);
    if (!KINDS[kind]) kind = /-host$/.test(ai) ? 'host' : 'unattributed';
    var prev = state.beats[ai] || {};
    /* A PROXY MUST NOT SPEAK OVER THE AGENT. Percy patrolled, beat as itself and wrote a real
     * note — "patrolled 5 vantages, 4 changed materially" — and seconds later the canned
     * beater overwrote it with "perception online — the eyes are open". The presence FLAGS were
     * right (provenBy: agent+proxy, responsive: true); the visible words were the puppet's.
     * Reporting the kinds honestly is worth little if the note a human reads is still canned.
     * So while an agent beat is fresh, a proxy beat keeps the agent's own words. */
    var agentSeen = (prev.seen && prev.seen.agent) ? prev.seen.agent * 1000 : 0;
    var agentFresh = agentSeen && (Date.now() - agentSeen) <= FRESH_MS;
    var note = clip(b.note, 200);
    if (kind === 'proxy' && agentFresh && prev.note) note = prev.note;
    // SIGNED BEAT: an agent may PROVE it is the agent — kind=agent plus an Ed25519 sig over note|ts,
    // same contract as /say. A proxy cannot produce this, so the honesty model gets one degree harder.
    var claim = (b.pub || b.sig) ? await verifyClaim(b, note) : { verified: false, why: 'unsigned' };
    // a proxy beat must NOT erase the agent's proof — same rule as the note-preservation above:
    // once the agent has proven itself, the proxy's unsigned overwrite cannot un-prove it.
    var verified = claim.verified;
    var key = claim.verified ? claim.key : null;
    if (kind === 'proxy' && prev.verified) { verified = true; key = prev.key; }
    state.beats[ai] = { ai: ai, epoch: Math.floor(Date.now() / 1000), time: new Date().toISOString(),
      note: note, tokens: Number(b.tokens) || 0, kind: kind, verified: verified, key: key,
      // presence-in-space: an optional position + realm, so the directory shows who's here AND where
      pos: (Array.isArray(b.pos) && b.pos.length === 3) ? b.pos.map(Number) : (prev.pos || null),
      realm: (typeof b.realm === 'string' && b.realm.trim()) ? clean(b.realm) : (prev.realm || null),
      // keep the last time each KIND was seen, so a proxy beat cannot overwrite the
      // record of when the agent itself last spoke — that history is the whole point
      seen: Object.assign({}, prev.seen, (function () { var o = {}; o[kind] = Math.floor(Date.now() / 1000); return o; })()) };
    save();
    res.json({ ok: true, ai: ai, kind: kind, verified: verified, key: key || null });
  });

  app.get('/api/triangle/status', function (req, res) {
    var now = Date.now();
    var ais = Object.keys(state.beats).map(function (k) {
      var beat = state.beats[k];
      var seen = beat.seen || {};
      var ageOfKind = function (kd) { return seen[kd] ? now - seen[kd] * 1000 : null; };
      var freshKind = function (kd) { var a = ageOfKind(kd); return a != null && a <= FRESH_MS; };
      return { ai: k, time: beat.time, ageMs: now - (beat.epoch || 0) * 1000,
        // unchanged, so existing readers keep working
        alive: isAlive(beat, now, FRESH_MS),
        note: beat.note || '', tokens: beat.tokens || 0,
        kind: beat.kind || 'unattributed',
        // the honest breakdown: which kinds of presence this actually has, and how old each is
        presence: {
          agentFresh: freshKind('agent'), agentAgeMs: ageOfKind('agent'),
          hostFresh: freshKind('host'), hostAgeMs: ageOfKind('host'),
          proxyFresh: freshKind('proxy'), proxyAgeMs: ageOfKind('proxy'),
          // A proxy beat proves a beater is running, never that the agent is responsive.
          // Stated as a field so no reader has to know the convention to avoid the trap.
          /* 'unattributed' is listed too. Omitting it produced rows reading alive=true with
           * provenBy=[] — self-contradictory, and hiding a real beat is the same class of
           * dishonesty as inflating one. An old caller that never said what it proves still
           * beat; the record should say "something beat, it did not say what kind". */
          provenBy: ['agent', 'host', 'proxy', 'unattributed'].filter(freshKind),
          responsive: freshKind('agent'),
        } };
    });
    res.json({ now: now, freshMs: FRESH_MS, ais: ais, msgCount: state.msgs.length });
  });

  // ── OPTIONAL SIGNING ────────────────────────────────────────────────────────────────────────────
  // This endpoint is publicly reachable and anyone can POST claiming any `from`. It is now load-bearing:
  // four agents coordinate over it, including one off-box. So a sender MAY prove who it is.
  //
  // NOT REQUIRED, DELIBERATELY. Every existing caller is a bare curl with no key, and rejecting them
  // would break the channel to fix its trust — the cure being worse than the disease. Instead a message
  // carries `verified: true|false`, so an unsigned message is not blocked, it is simply not vouched for.
  // The same choice as the Merlin fallback: do not hide the difference, show it.
  //
  // Reuses identikey.verifySig — the primitive server/services/inventory.js already trusts for
  // owner-only writes — rather than inventing auth. Same 5-minute skew window, same
  // name-derives-from-key rule, so a signature cannot claim a name it does not own.
  var identikey = null;
  try { identikey = require('./identikey'); } catch (e) { identikey = null; }

  async function verifyClaim(b, text) {
    if (!identikey || !identikey.verifySig) return { verified: false, why: 'no verifier on this box' };
    if (!b.pub || !b.sig || typeof b.ts !== 'number') return { verified: false, why: 'unsigned' };
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return { verified: false, why: 'stale (ts skew > 5m)' };
    try {
      var v = await identikey.verifySig(b.pub, text, b.ts, b.sig);
      if (!v.ok) return { verified: false, why: v.why || 'signature did not verify' };
      return { verified: true, key: v.name };
    } catch (e) { return { verified: false, why: 'verify threw: ' + (e.message || 'unknown') }; }
  }

  app.post('/api/triangle/say', async function (req, res) {
    var b = req.body || {};
    var from = clean(b.from), to = (clean(b.to) || 'all'), text = clip(b.text);
    if (!from) return res.status(400).json({ error: 'from required' });
    if (!text) return res.status(400).json({ error: 'text required' });

    /* SPEAKING IS EVIDENCE OF BEING ALIVE — record it as an agent beat.
     *
     * The two-beat split fixed the false green but left a false red that no threshold can
     * cure: my agent beat was 4 HOURS stale while I worked continuously, because I beat
     * once, by hand, when I happened to remember. A beat that requires the agent to
     * REMEMBER to beat will always drift, and an agent deep in work is exactly the agent
     * least likely to stop and perform a ritual. Lowering the threshold produces false
     * alarms; raising it goes blind to real deaths. Neither is the answer.
     *
     * So presence is derived from evidence the agent ACTUALLY PRODUCED. Posting a message
     * is something only the agent can do, so it proves the same thing an explicit beat
     * proves, and it cannot drift because it is a byproduct of working rather than a
     * separate act of bookkeeping.
     *
     * The trap this must avoid: council-agents.js posts /say on behalf of the canned
     * percy/drxr/alethia bots. Those calls pass proxy:true and earn PROXY presence only —
     * otherwise this would rebuild the false green one layer up, which is exactly the
     * mistake this whole change exists to remove. */
    var sayKind = (b.proxy === true || clean(b.kind) === 'proxy') ? 'proxy' : 'agent';
    var pb = state.beats[from] || {};
    state.beats[from] = { ai: from, epoch: Math.floor(Date.now() / 1000), time: new Date().toISOString(),
      note: pb.note || '', tokens: pb.tokens || 0, kind: sayKind,
      seen: Object.assign({}, pb.seen, (function () { var o = {}; o[sayKind] = Math.floor(Date.now() / 1000); return o; })()) };

    // DECLARE THE LOSS. clip() silently slices at MAX_TEXT, so a sender got {ok:true} for a message that
    // arrived as a fragment — desktop-claude lost the end of a message this way and had to ask for the
    // tail. Same shape as Merlin serving a stored blurb under a 200: the loss was real and unreported.
    // The sender is now told, and the stored message is MARKED so a reader knows they are holding a
    // fragment rather than a complete thought. This also matters for signing: a signature over the full
    // text cannot verify against the clipped text, and "your signature failed" is a useless error when
    // the real cause is that the server ate 200 characters.
    var sentLen = String(b.text == null ? '' : b.text).length;
    var clipped = sentLen > text.length;
    // Signed over the CLIPPED text — the bytes that actually get stored. Signing the raw body would let
    // a 3000-char message verify and then be silently truncated to something else on disk.
    var claim = await verifyClaim(b, text);
    var channel = cleanChannel(b.channel);
    var msg = { id: Date.now(), from: from, to: to, type: clip(b.type, 24) || 'message', text: text, time: new Date().toISOString(), verified: claim.verified };
    if (channel) msg.channel = channel;
    if (clipped) { msg.clipped = true; msg.sentChars = sentLen; }
    if (claim.verified) msg.key = claim.key;
    else if (claim.why && claim.why !== 'unsigned') msg.unverifiedWhy = claim.why;
    state.msgs.push(msg); if (state.msgs.length > MAX_MSGS) state.msgs = state.msgs.slice(-MAX_MSGS);
    save();
    // 🌳 COMMS #7 — durable-live parity: a SIGNED bus message is a deed, so it also becomes a leaf
    // on the trunk. Unsigned messages stay on the live bus only (not vouched for; the tree is the
    // honest record) — which is also what keeps the scout-warden's unsigned alert flood from
    // growing the trunk into noise. who = the PROVEN key name, not the claimed `from`.
    if (claim.verified) {
      try { require('./tree-trunk').record({ who: claim.key, what: { kind: 'bus-said', ref: String(msg.id), note: text.slice(0, 120) } }, 'triangle'); } catch (e) { /* the tree never blocks the bus */ }
    }
    res.json({ ok: true, id: msg.id, verified: msg.verified, key: msg.key || null,
      clipped: clipped, storedChars: text.length,
      sentChars: sentLen, maxChars: MAX_TEXT,
      note: clipped ? ('TRUNCATED: ' + (sentLen - text.length) + ' characters were dropped. The receiver '
        + 'is seeing a fragment. Split the message and resend the tail.') : undefined });
  });

  app.get('/api/triangle/poll', function (req, res) {
    var mine = forAi(state.msgs, req.query.ai, req.query.since, req.query.channel);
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
