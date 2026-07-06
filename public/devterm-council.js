/* devterm-council.js — the AI COUNCIL panel injected into the /devterm page.
 * A message-highway surface over the triangle bus (/api/triangle): post an upgrade topic that
 * BROADCASTS to every AI (desktop DeepSeek/Merlin, VPS Claude, Fable, Sifu), watch replies stream in,
 * and see who's actually alive. The triangle is the multi-AI highway; the BLEEVR desktop app is just
 * the desktop AI's on-ramp onto it. Text-only, never executed (matches triangle's design).
 *
 * Pure helpers newSince / clip / aliveList are node-testable: `node devterm-council.js`.
 */
(function (root) {
  'use strict';

  function clip(s, n) { s = String(s == null ? '' : s); n = n || 280; return s.length > n ? s.slice(0, n) : s; }
  function newSince(msgs, cur) { var m = cur || 0; (msgs || []).forEach(function (x) { if (x && x.id > m) m = x.id; }); return m; }
  function aliveList(status) { return (((status && status.ais) || [])).map(function (a) { return { ai: a.ai, alive: !!a.alive }; }); }

  if (typeof document === 'undefined') {
    var API0 = { clip: clip, newSince: newSince, aliveList: aliveList };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(clip('hello', 3), 'hel');
      assert.strictEqual(clip('hi', 10), 'hi');
      assert.strictEqual(newSince([{ id: 3 }, { id: 7 }, { id: 5 }], 0), 7);
      assert.strictEqual(newSince([], 4), 4);                       // no msgs → keep cursor
      assert.strictEqual(newSince([{ id: 2 }], 9), 9);              // older msgs never lower the cursor
      assert.deepStrictEqual(aliveList({ ais: [{ ai: 'merlin', alive: true }, { ai: 'x', alive: false }] }), [{ ai: 'merlin', alive: true }, { ai: 'x', alive: false }]);
      assert.deepStrictEqual(aliveList(null), []);
      console.log('devterm-council self-test: 7/7 OK');
    }
    return;
  }

  var HANDLE = (function () { try { return localStorage.getItem('ff_name') || 'mark'; } catch (e) { return 'mark'; } })();

  function mount() {
    if (document.getElementById('council-b')) return;
    var css = document.createElement('style');
    css.textContent = [
      '#council-b{position:fixed;top:8px;right:50px;z-index:999999;cursor:pointer;width:34px;height:34px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#10243a,#08131f);border:2px solid #4fb0ff;border-radius:9px;color:#bfe4ff;font:900 15px system-ui;box-shadow:0 0 12px rgba(79,176,255,.35);}',
      '#council-b:active{transform:translateY(1px);}',
      '#council-b .d{position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;border:2px solid #08131f;background:#8a8f98;}',
      '#council-p{position:fixed;top:48px;right:50px;z-index:999998;display:none;width:min(94vw,360px);',
        'background:rgba(6,12,20,.98);border:1px solid #4fb0ff;border-radius:12px;padding:12px;color:#dcefff;',
        'font-family:system-ui,sans-serif;box-shadow:0 16px 44px rgba(0,0,0,.75);}',
      '#council-p.show{display:block;}',
      '#council-p h4{margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#4fb0ff;display:flex;justify-content:space-between;align-items:center;}',
      '#council-p h4 .x{cursor:pointer;color:#7fb0cc;}',
      '#council-dots{display:flex;flex-wrap:wrap;gap:6px 10px;font-size:11px;margin-bottom:8px;color:#9fc4e0;}',
      '#council-dots .a{display:flex;align-items:center;gap:4px;}',
      '#council-dots .a .dot{width:8px;height:8px;border-radius:50%;box-shadow:0 0 6px currentColor;}',
      '#council-log{max-height:38vh;overflow-y:auto;font-size:12px;line-height:1.45;border-top:1px solid #1c3350;border-bottom:1px solid #1c3350;padding:8px 2px;}',
      '#council-log .m{margin:3px 0;} #council-log .m b{color:#4fb0ff;} #council-log .m.me b{color:#ffcf6a;}',
      '#council-log .m .tp{color:#6a8faa;font-size:10px;}',
      '#council-row{display:flex;gap:6px;margin-top:9px;}',
      '#council-row input{flex:1;background:#0a1424;border:1px solid #1c3350;border-radius:8px;padding:8px 10px;color:#eaf3ff;font:12px system-ui;}',
      '#council-row button{cursor:pointer;border:none;border-radius:8px;font:800 12px system-ui;color:#04121f;background:linear-gradient(#4fb0ff,#2b7fd0);padding:8px 11px;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'council-b'; btn.title = 'AI Council — discuss upgrades'; btn.innerHTML = '🗣<span class="d" id="council-d"></span>';
    var pop = document.createElement('div'); pop.id = 'council-p';
    pop.innerHTML = '<h4>🗣 AI COUNCIL <span class="x" title="close">✕</span></h4>' +
      '<div id="council-dots">seeking the council…</div>' +
      '<div id="council-log"></div>' +
      '<div id="council-row"><input id="council-in" maxlength="280" placeholder="topic → all · or @percy @drxr @alethia @merlin" /><button id="council-send">📢</button></div>';
    document.body.appendChild(btn); document.body.appendChild(pop);

    var dot = document.getElementById('council-d'), dots = document.getElementById('council-dots'),
        log = document.getElementById('council-log'), inp = document.getElementById('council-in');
    var since = 0, seen = {};

    btn.addEventListener('click', function () { pop.classList.toggle('show'); if (pop.classList.contains('show')) { pollStatus(); pollMsgs(); inp.focus(); } });
    pop.querySelector('.x').addEventListener('click', function () { pop.classList.remove('show'); });

    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;' }[c]; }); }
    function renderDots(st) {
      var list = aliveList(st), anyAlive = false;
      if (!list.length) { dots.textContent = 'no AIs on the wire yet'; dot.style.background = '#8a8f98'; return; }
      dots.innerHTML = list.map(function (a) { if (a.alive) anyAlive = true; var c = a.alive ? '#37e06a' : '#5a6472';
        return '<span class="a"><span class="dot" style="color:' + c + ';background:' + c + '"></span>' + esc(a.ai) + '</span>'; }).join('');
      dot.style.background = anyAlive ? '#37e06a' : '#ffb84d';
    }
    function appendMsg(m) {
      if (!m || seen[m.id]) return; seen[m.id] = 1;
      var me = (m.from === HANDLE);
      var d = document.createElement('div'); d.className = 'm' + (me ? ' me' : '');
      d.innerHTML = '<b>' + esc(m.from) + '</b>' + (m.to && m.to !== 'all' ? '→' + esc(m.to) : '') +
        ' <span class="tp">' + esc(m.type || '') + '</span><br>' + esc(m.text);
      log.appendChild(d); log.scrollTop = log.scrollHeight;
    }
    function pollStatus() { fetch('/api/triangle/status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(renderDots).catch(function () {}); }
    function pollMsgs() {
      fetch('/api/triangle/poll?ai=all&since=' + since, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        var msgs = (j && j.msgs) || []; msgs.forEach(appendMsg); since = newSince(msgs, since);
      }).catch(function () {});
    }
    function send() {
      var t = clip((inp.value || '').trim(), 280); if (!t) return;
      inp.value = '';
      // @mention routing: "@percy ..." -> that agent answers; no @ -> broadcast topic (Merlin answers)
      var m = t.match(/^@(percy|drxr|alethia|merlin)\s+([\s\S]+)/i), to = 'all', type = 'topic', text = t;
      if (m) { var who = m[1].toLowerCase(); text = m[2]; if (who !== 'merlin') { to = who; type = 'message'; } }
      fetch('/api/triangle/say', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: HANDLE, to: to, type: type, text: text }) })
        .then(function () { pollMsgs(); }).catch(function () {});
    }
    document.getElementById('council-send').addEventListener('click', send);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') send(); });

    pollStatus(); pollMsgs();
    setInterval(function () { pollStatus(); }, 8000);
    setInterval(function () { pollMsgs(); }, 4000);

    var dragrefs = [];
    function loadScript(src, cb) { var s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = cb; document.head.appendChild(s); }
    loadScript('/farmforge/lib/draggable.js?v=2', function () {
      if (root.Draggable) {
        dragrefs.push(root.Draggable.make(btn, { key: 'devterm-council-b' }));
        dragrefs.push(root.Draggable.make(pop, { key: 'devterm-council-p', resize: true, collapse: true }));
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  root.DevtermCouncil = { mount: mount, clip: clip, newSince: newSince, aliveList: aliveList };
})(typeof window !== 'undefined' ? window : globalThis);
