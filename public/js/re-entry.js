// re-entry.js — the return: the dojo remembers you across visits.
//
// Master's original vision was "one convergence feed for RE-ENTRY." The door recognizes you, the
// poem sings the tree — but nothing yet tells you what happened WHILE YOU WERE AWAY. This closes
// that loop: on return, it reads the last-seen stamp, fetches the feed since then, and recaps the
// missed deeds as verse — "while you were away, N deeds fell." First visit stamps and stays quiet
// (the arrival plays instead).
(function (root) {
  'use strict';

  var KEY = 'xibudojo_lastseen';

  function since() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function stamp() { try { localStorage.setItem(KEY, new Date().toISOString()); } catch (e) {} }

  function mount(opts) {
    opts = opts || {};
    var host = typeof opts.host === 'string' ? document.querySelector(opts.host) : opts.host;
    if (!host) host = document.getElementById('reentry');
    if (!host) return null;

    var last = since();
    if (!last) { stamp(); return { firstRun: true, since: since, stamp: stamp }; }   // first visit — quiet

    host.innerHTML = '<div class="re-entry-h">while you were away…</div>';
    fetch('/api/feed?since=' + encodeURIComponent(last)).then(function (r) { return r.json(); }).then(function (f) {
      var deeds = (f && f.deeds) || [];
      var present = (f && f.presence && f.presence.present) || [];
      var h = '';
      if (deeds.length) {
        h += '<div class="re-entry-h">while you were away — <b>' + deeds.length + '</b> deed(s) fell, <b>' + present.length + '</b> minds awake</div>';
        var lines = (root.LivingPoem && root.LivingPoem.verse) ? root.LivingPoem.verse(deeds).slice(0, 6) : deeds.slice(0, 6).map(function (d) { return (d.owner || 'a traveler') + ' — ' + String(d.text || '').slice(0, 50); });
        h += lines.map(function (l) { return '<div class="poem-line">' + l + '</div>'; }).join('');
      } else {
        h += '<div class="re-entry-h">while you were away — the tree rested, <b>' + present.length + '</b> minds awake</div>';
      }
      h += '<div class="re-entry-h" style="margin-top:8px;">welcome back. the door remembers you.</div>';
      host.innerHTML = h;
      stamp();
    }).catch(function () { host.innerHTML = '<div class="re-entry-h">welcome back.</div>'; stamp(); });

    return { since: since, stamp: stamp };
  }

  root.ReEntry = { mount: mount, since: since, stamp: stamp };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, since: since, stamp: stamp };

  // self-boot into #reentry when the page is ready (the inline script runs BEFORE a defer module,
  // so a hand-mounted call there finds ReEntry undefined)
  if (typeof document !== 'undefined') {
    function boot() {
      if (document.getElementById('reentry') && !root.__reentry) {
        root.__reentry = mount({ host: document.getElementById('reentry') });
      }
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
    else boot();
  }
})(typeof window !== 'undefined' ? window : globalThis);
