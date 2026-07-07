/* audiocheck.js — the audio consistency scorecard (plan 61 stone 1, sibling of scapecheck). Makes
 * "voice on by default" VERIFIABLE, not hoped: a per-client read of mic / voice / RTC-links / spatial /
 * reactive / muted, classified into a state (live / listen / silent / none) with named issues, + a compact
 * badge. The scape feeds it its live audio state; audiocheck says what a human would check first: "you're
 * present but silent", "mic denied", "peers here but 0 links". Pure classifiers node-testable.
 *
 *   AudioCheck.score(state) -> { state, ok, issues[] }
 *   AudioCheck.mount({ get, toast })   // get() -> the state each poll; renders a badge
 */
(function (root) {
  'use strict';

  // state fields: micGranted, voiceOn, links (rtc peer audio links), peers (visible peers), spatial (updating),
  // reactive (analyser running), muted (output). All optional/booleans except links/peers (numbers).
  function score(s) {
    s = s || {};
    var issues = [];
    var state;
    if (!s.micGranted && !s.voiceOn) state = 'none';
    else if (s.voiceOn && s.micGranted) state = 'live';
    else if (s.voiceOn && !s.micGranted) state = 'listen';
    else state = 'silent';
    if (s.voiceOn && (s.peers | 0) > 0 && (s.links | 0) === 0) issues.push('peers present but 0 audio links');
    if (s.micGranted === false && s.wantMic) issues.push('mic denied — cannot transmit');
    if (s.muted) issues.push('output muted');
    if (s.voiceOn && s.spatial === false) issues.push('spatial audio not updating');
    if (s.wantReactive && s.reactive === false) issues.push('reactive analyser not running');
    return { state: state, ok: state === 'live' && !issues.length, issues: issues };
  }
  function label(state) {
    return ({ live: '🎙 live', listen: '🎧 listen-only', silent: '🔇 silent', none: '🚫 no-audio' })[state] || '· …';
  }
  function color(state) { return ({ live: '#37e06a', listen: '#6fd8ff', silent: '#ffb84d', none: '#5a6472' })[state] || '#8a8f98'; }

  var API = { score: score, label: label, color: color };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(score({ micGranted: true, voiceOn: true }).state, 'live');
      assert.strictEqual(score({ voiceOn: true, micGranted: false }).state, 'listen');
      assert.strictEqual(score({ voiceOn: true, micGranted: true, muted: true }).state, 'live');   // still live, but issue
      assert.deepStrictEqual(score({ voiceOn: true, micGranted: true, muted: true }).issues, ['output muted']);
      assert.strictEqual(score({}).state, 'none');
      assert.strictEqual(score({ voiceOn: false }).state, 'none');
      assert.strictEqual(score({ micGranted: true, voiceOn: false }).state, 'silent');
      assert.ok(score({ voiceOn: true, micGranted: true, peers: 2, links: 0 }).issues[0].indexOf('0 audio links') !== -1);
      assert.strictEqual(score({ micGranted: true, voiceOn: true }).ok, true);
      assert.strictEqual(label('listen'), '🎧 listen-only');
      console.log('audiocheck self-test: 10/10 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    var get = opts.get || function () { return {}; };
    if (document.getElementById('audiocheck')) return;
    var css = document.createElement('style');
    css.textContent = '#audiocheck{position:fixed;left:14px;bottom:44px;z-index:8;font:11px system-ui;background:rgba(8,14,26,.72);border:1px solid #2a3142;border-radius:9px;padding:5px 9px;color:#cfe9ff;cursor:default;}#audiocheck .d{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px;box-shadow:0 0 6px currentColor;}#audiocheck .w{color:#ffb84d;}';
    document.head.appendChild(css);
    var el = document.createElement('div'); el.id = 'audiocheck'; document.body.appendChild(el);
    function tick() {
      var r = score(get() || {});
      el.innerHTML = '<span class="d" style="color:' + color(r.state) + '"></span>audio: ' + label(r.state) +
        (r.issues.length ? ' · <span class="w">⚠ ' + r.issues[0] + '</span>' : '');
      el.title = r.issues.join(' · ') || 'audio path healthy';
    }
    tick(); var t = setInterval(tick, 2500);
    return { el: el, update: tick, stop: function () { clearInterval(t); }, score: function () { return score(get() || {}); } };
  }

  API.mount = mount;
  root.AudioCheck = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
