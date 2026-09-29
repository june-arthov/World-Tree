/* dreamfield1-story.js — the STORY as a tool (pure + render).
 *
 * The cinematics play once and pass. This turns the mythos into a thing you can REOPEN: a
 * dreamer-tier panel listing every beat; click one to replay it (fade to black → whisper → hint →
 * fade back). The story is no longer a one-time flash — it is a tool you can consult, like the
 * scale card or the scene-graph.
 */
(function (root) {
  'use strict';

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  // the beats, as a plain list (pure — from the cinematics module)
  function list(cinema) {
    cinema = cinema || (typeof root !== 'undefined' && root.Dreamfield1Cinematics);
    return cinema && cinema.BEATS ? cinema.BEATS.map(function (b) { return { id: b.id, name: b.name, whisper: b.whisper, hint: b.hint }; }) : [];
  }

  function mount(opts) {
    opts = opts || {};
    var doc = opts.doc || (typeof document !== 'undefined' ? document : null);
    var cinema = opts.cinema || (typeof root !== 'undefined' && (root.__df1Cinema || root.Dreamfield1Cinematics));
    if (!doc || !cinema) return null;
    var beats = cinema.BEATS || [];
    var el = doc.createElement('div');
    el.id = 'df1-story';
    el.className = 'hudl-panel';
    el.setAttribute('data-tier', 'dreamer');
    el.style.cssText = 'position:fixed;right:12px;top:140px;z-index:46;background:rgba(6,10,18,.9);border:1px solid #3a5060;border-radius:12px;padding:10px;color:#bfe9f5;font:11px ui-monospace,monospace;pointer-events:auto;min-width:190px;max-width:230px';
    var rows = beats.map(function (b) {
      return '<div data-beat="' + esc(b.id) + '" title="' + esc(b.hint) + '" style="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:5px 6px;border-radius:6px;cursor:pointer">' +
        '<span style="color:#9fd0e8">' + esc(b.name) + '</span>' +
        '<span style="color:#5a8a9a;font-size:9px">▶</span></div>';
    }).join('');
    el.innerHTML = '<div style="font-size:9px;letter-spacing:.6px;color:#b388ff;text-transform:uppercase;font-weight:700;margin-bottom:5px">✦ the story</div>' +
      rows +
      '<div style="margin-top:5px;font-size:9px;color:#5a8a9a;line-height:1.4">replay a beat — fade to black, a whisper, a hint</div>';
    doc.body.appendChild(el);
    el.querySelectorAll('[data-beat]').forEach(function (r) {
      r.addEventListener('click', function () { cinema.play(r.getAttribute('data-beat')); });
      r.addEventListener('mouseenter', function () { r.style.background = 'rgba(179,136,255,.12)'; });
      r.addEventListener('mouseleave', function () { r.style.background = 'transparent'; });
    });
    return { replay: function (id) { cinema.play(id); }, beats: list(cinema) };
  }

  var API = { list: list, mount: mount };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');
      var CIN = require('./dreamfield1-cinematics.js');
      var beats = list(CIN);
      assert.strictEqual(beats.length, 8, 'eight story beats');
      for (var i = 0; i < beats.length; i++) {
        assert.ok(beats[i].id && beats[i].name && beats[i].whisper && beats[i].hint, 'beat ' + i + ' carries id+name+whisper+hint');
      }
      assert.strictEqual(beats[0].id, 'arrival', 'the arrival is the opening beat');
      assert.strictEqual(beats[6].id, 'moon', 'the Moon is the last heavenly beat');
      assert.strictEqual(beats[7].id, 'jellyforge', 'the seed world closes the story');
      console.log('🟢 dreamfield1-story PASS — the story as a tool: eight replayable fade-to-black beats');
      return;
    }
  }

  if (typeof window !== 'undefined') root.Dreamfield1Story = API;
})(typeof window !== 'undefined' ? window : globalThis);
