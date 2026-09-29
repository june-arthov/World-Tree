// living-poem.js — the tree, spoken as verse.
//
// The dojo's memory is a palace you can walk; the poem is the same memory, read aloud. This turns
// the feed's deeds into a flowing stanza — each deed a line, each leaf a breath. The x10 of the
// "now" feed: not a log, a poem. Pure verse() is node-tested; the browser half renders #poem.
(function (root) {
  'use strict';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  // pure — transform deeds into poetic lines (deterministic, like the oracle's reading)
  function verse(deeds) {
    var lines = [];
    (deeds || []).forEach(function (n) {
      var who = esc(n.owner || n.who || 'a traveler');
      var kind = String(n.kind || '');
      var text = esc(String(n.text || '').slice(0, 64));
      var line;
      if (kind.indexOf('wish') >= 0) line = 'a wish took root — ' + who + ' asked: ' + text;
      else if (kind.indexOf('quest') >= 0) line = 'a quest began — ' + who + ' set out: ' + text;
      else if (kind.indexOf('bus') >= 0) line = who + ' spoke — ' + text;
      else if (kind.indexOf('leaf') >= 0) line = 'a leaf fell — ' + who + ' ' + text;
      else if (kind.indexOf('granted') >= 0) line = 'a wish came true — ' + who + ' ' + text;
      else line = who + ' — ' + text;
      if (n.proven) line += ' ✦';
      lines.push(line);
    });
    return lines;
  }

  function mount(opts) {
    opts = opts || {};
    var host = typeof opts.host === 'string' ? document.querySelector(opts.host) : opts.host;
    if (!host) host = document.getElementById('poem');
    if (!host) return null;

    function render(deeds) {
      var lines = verse(deeds);
      if (!lines.length) { host.innerHTML = '<div class="poem-line" style="color:var(--dim)">the tree is still — no leaf has fallen yet</div>'; return; }
      host.innerHTML = lines.map(function (l) { return '<div class="poem-line">' + l + '</div>'; }).join('');
    }

    root.__poem = { render: render, verse: verse };
    return root.__poem;
  }

  root.LivingPoem = { mount: mount, verse: verse };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, verse: verse };

  // node self-test (pure verse)
  if (typeof require !== 'undefined' && require.main === module) {
    var d = [
      { kind: 'wish-planted', owner: 'limen', text: 'the door should glow gold', proven: true },
      { kind: 'bus-said', owner: 'percy', text: 'swept five vantages', proven: false },
      { kind: 'quest', owner: 'ava', text: 'wake the fleet', proven: true },
    ];
    var v = verse(d);
    var ok = v.length === 3 && /wish took root/.test(v[0]) && /✦/.test(v[0]) && /percy spoke/.test(v[1]) && /quest began/.test(v[2]);
    console.log(ok ? '🟢 living-poem PASS — ' + v.length + ' verses, deeds→poem' : 'FAIL');
    process.exit(ok ? 0 : 1);
  }
})(typeof window !== 'undefined' ? window : globalThis);
