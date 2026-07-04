/* scapeminutes.js — Scape Minutes (meetily ingest): turn a multiplayer scape SESSION into structured
 * minutes, deterministically (no LLM/billing needed — a live AI can refine later). Attendees from the
 * roster, decisions/action-items/key-points extracted from the chat. Action-items become WISHES on the
 * tree; the minutes ride the Golden Thread. Closes the loop: meeting → wish → world → memory.
 * "Build for the meeting."
 *
 *   Browser: const m = Scapeminutes.mount({scape, name, send, toast}); m.observe({name,text}); m.wrap(roster)
 *   Pure helpers (buildMinutes/extractActionItems/extractDecisions/keyPoints) node-testable: `node scapeminutes.js`
 */
(function (root) {
  'use strict';

  var ACTION = /\b(todo|action|should|need to|needs to|let'?s|i'?ll|we'?ll|next step|build|fix|add|ship|wire|make)\b/i;
  var DECISION = /\b(decided|agreed|let'?s go with|going with|we'?ll use|final(?:ise|ize)?|resolved|conclusion)\b/i;

  function clean(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function uniq(a) { var s = {}, o = []; (a || []).forEach(function (x) { if (x && !s[x]) { s[x] = 1; o.push(x); } }); return o; }

  function extractDecisions(msgs) {
    return (msgs || []).filter(function (m) { return DECISION.test(m.text || ''); }).map(function (m) { return clean(m.text).slice(0, 160); });
  }
  function extractActionItems(msgs) {
    return (msgs || []).filter(function (m) { return ACTION.test(m.text || '') && !DECISION.test(m.text || ''); })
      .map(function (m) { return { text: clean(m.text).slice(0, 160), owner: m.name || '' }; });
  }
  function keyPoints(msgs, n) {
    var used = {};
    (msgs || []).forEach(function (m) { if (ACTION.test(m.text || '') || DECISION.test(m.text || '')) used[clean(m.text)] = 1; });
    return (msgs || []).map(function (m) { return clean(m.text); })
      .filter(function (t) { return t.length > 24 && !used[t]; })
      .sort(function (a, b) { return b.length - a.length; }).slice(0, n || 5);
  }
  function buildMinutes(o) {
    o = o || {};
    var msgs = o.messages || [];
    var attendees = uniq((o.attendees || []).concat(msgs.map(function (m) { return m.name; })).filter(Boolean));
    var decisions = extractDecisions(msgs), actions = extractActionItems(msgs), kp = keyPoints(msgs);
    return {
      scape: o.scape || 'a scape', at: o.at || '', attendees: attendees,
      summary: attendees.length + ' dreamer' + (attendees.length === 1 ? '' : 's') + ' met in ' + (o.scape || 'a scape') +
        ' — ' + kp.length + ' key point' + (kp.length === 1 ? '' : 's') + ', ' + decisions.length + ' decision' +
        (decisions.length === 1 ? '' : 's') + ', ' + actions.length + ' action' + (actions.length === 1 ? '' : 's') + '.',
      keyPoints: kp, decisions: decisions, actionItems: actions,
    };
  }

  if (typeof document === 'undefined') {
    var API0 = { buildMinutes: buildMinutes, extractActionItems: extractActionItems, extractDecisions: extractDecisions, keyPoints: keyPoints };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var a = require('assert');
      var msgs = [
        { name: 'juna', text: 'we should build the env-map into the worlds' },
        { name: 'mark', text: 'agreed, going with RoomEnvironment for zero asset' },
        { name: 'fable', text: 'the walkable worlds render at 60fps on real hardware which is a genuinely important long observation about perf' },
        { name: 'juna', text: 'ok' },
      ];
      var m = buildMinutes({ scape: 'worlds', attendees: ['juna', 'mark', 'fable'], messages: msgs });
      a.deepStrictEqual(m.attendees, ['juna', 'mark', 'fable']);
      a.strictEqual(m.actionItems.length, 1); a.strictEqual(m.actionItems[0].owner, 'juna');
      a.strictEqual(m.decisions.length, 1);
      a.ok(m.keyPoints.length >= 1 && m.keyPoints[0].indexOf('60fps') >= 0);
      a.ok(m.summary.indexOf('3 dreamers met in worlds') >= 0);
      console.log('scapeminutes self-test: 6/6 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    var buf = [], toast = opts.toast || function () {};
    function observe(msg) { if (msg && msg.text) buf.push({ name: msg.name || 'someone', text: String(msg.text) }); }
    function wrap(roster) {
      var mins = buildMinutes({ scape: opts.scape, attendees: roster || [], messages: buf });
      // POST the raw session — the server builds + stores + spawns the action-item wishes (single source)
      try { fetch('/api/minutes', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scape: opts.scape, attendees: roster || [], messages: buf }) }); } catch (e) {}
      if (opts.send) { try { opts.send('feedevt', { kind: 'feedevt', deed: '📝 minutes: ' + mins.summary, scape: opts.scape }); } catch (e) {} }
      toast('📝 minutes wrapped: ' + mins.actionItems.length + ' action-items → wishes');
      return mins;
    }
    return { observe: observe, wrap: wrap, buffer: function () { return buf; } };
  }

  root.Scapeminutes = { mount: mount, buildMinutes: buildMinutes, extractActionItems: extractActionItems, extractDecisions: extractDecisions, keyPoints: keyPoints };
})(typeof window !== 'undefined' ? window : globalThis);
