/* councilask.js — the SHARED guide harness (pillar H2, VO4): one voiced "ask the Council" component,
 * mountable on any surface (MyScape, DevField, …) so we never copy-paste the guide again.
 * Picks a persona from the Personas registry; grounds the answer in a host-supplied context:
 *   👑 Merlin (realAI) -> the real Claude API (/api/merlin/ask), prompt = persona.system + context.summary
 *   🐝 Percy           -> context.perception (the host's real data read — his pointable scorecard)
 *   🔥 Alethia         -> plants your words on the wishing tree (POST /api/wishlist)
 *   the rest           -> canned creed, pointing to the three who act
 * Speaks each reply via councilvoices if present (tts), in the persona's tuned voice.
 *
 *   Councilask.mount({ el, context: ()=>({ summary, perception }), tts:true, start:'xibu' })
 *
 * Pure helper groundPrompt(persona, summary, q) is node-testable: `node councilask.js`.
 */
(function (root) {
  'use strict';

  function groundPrompt(persona, summary, q) {
    return 'You are answering as ' + ((persona && persona.name) || 'a guide') + ' of the Council. ' +
      ((persona && persona.system) || '') + '\n\n' + (summary || '') + '\n\nSpeak briefly and in character. My question: ' + q;
  }

  var _cssDone = false;
  function ensureCss() {
    if (_cssDone || typeof document === 'undefined') return; _cssDone = true;
    var s = document.createElement('style');
    s.textContent = [
      '.ca-pick{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px;}',
      '.ca-pick button{cursor:pointer;font:600 12px system-ui,sans-serif;color:#dbe8f5;background:#122032;border:1px solid #1c2b42;border-radius:999px;padding:6px 11px;display:flex;gap:5px;align-items:center;}',
      '.ca-pick button.on{border-color:#36e6ff;color:#36e6ff;}',
      '.ca-row{display:flex;gap:8px;} .ca-row input{flex:1;min-width:0;background:#0a1120;border:1px solid #1c2b42;border-radius:10px;padding:10px 12px;color:#dbe8f5;font:13px system-ui;}',
      '.ca-row input:focus{outline:none;border-color:#36e6ff;} .ca-row button{cursor:pointer;background:linear-gradient(180deg,#0f3a4a,#0b2432);border:1px solid #1c6c82;color:#bff0ff;border-radius:10px;padding:0 16px;font:700 13px system-ui;}',
      '.ca-reply{margin-top:10px;font:13px/1.55 system-ui;color:#cfe2f5;white-space:pre-wrap;} .ca-reply .who{font-weight:700;} .ca-reply.think{color:#8296b0;font-style:italic;}'
    ].join('');
    document.head.appendChild(s);
  }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined' || !root.Personas) return null;
    var el = typeof opts.el === 'string' ? document.querySelector(opts.el) : opts.el; if (!el) return null;
    var context = opts.context || function () { return { summary: '', perception: '' }; };
    var tts = opts.tts !== false;
    var who = (root.Identity && root.Identity.me().name) || 'a dreamer';
    ensureCss();
    var council = root.Personas.council(), cur = root.Personas.get(opts.start || 'xibu') || council[0];
    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, ''); }
    el.innerHTML = '<div class="ca-pick"></div><div class="ca-row"><input class="ca-q" placeholder="ask your guide…" maxlength="240" autocomplete="off"></div><div class="ca-reply"></div>';
    // the ask button (built so we can label it)
    var row = el.querySelector('.ca-row'), btn = document.createElement('button'); btn.textContent = 'ask'; row.appendChild(btn);
    var pick = el.querySelector('.ca-pick'), q = el.querySelector('.ca-q'), reply = el.querySelector('.ca-reply');
    function renderPicks() { pick.innerHTML = ''; council.forEach(function (p) { var b = document.createElement('button'); b.className = (p.key === cur.key ? 'on' : ''); b.innerHTML = '<span>' + p.emoji + '</span>' + esc(p.name) + (p.realAI ? ' ✦' : ''); b.onclick = function () { cur = p; renderPicks(); }; pick.appendChild(b); }); }
    renderPicks();
    function speak(text) { if (tts && root.Councilvoices && root.Councilvoices.speak) try { root.Councilvoices.speak(cur.key, text); } catch (e) {} }
    function show(text, spoken) { reply.className = 'ca-reply'; reply.innerHTML = '<span class="who" style="color:' + (cur.color || '#9effa0') + '">' + cur.emoji + ' ' + esc(cur.name) + ':</span> ' + text; if (spoken !== false) speak(reply.textContent.replace(cur.name + ':', '')); }
    function ask() {
      var text = (q.value || '').trim(); if (!text) return; q.value = '';
      reply.className = 'ca-reply think'; reply.textContent = cur.emoji + ' ' + cur.name + ' is thinking…';
      var ctx = context() || {};
      if (cur.realAI) {
        fetch('/api/merlin/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: groundPrompt(cur, ctx.summary, text), username: who }) })
          .then(function (r) { return r.json(); }).then(function (j) { show(esc((j && j.text) || '… the architect is quiet. Try again.')); })
          .catch(function () { reply.className = 'ca-reply'; reply.textContent = 'the world-tree channel is quiet — try again.'; });
      } else if (cur.key === 'percy') {
        // World-Tree Recall — Percy answers grounded in our real corpus (memory + rnd + plans)
        reply.className = 'ca-reply think'; reply.textContent = '🐝 Percy searches the World-Tree memory…';
        fetch('/api/recall?q=' + encodeURIComponent(text) + '&k=5').then(function (r) { return r.json(); }).then(function (j) {
          var rs = (j && j.results) || [];
          if (!rs.length) { show(esc(ctx.perception || 'the tree holds no memory of that yet — plant it with 🔥 Alethia.')); return; }
          var html = '🧠 the World-Tree recalls (' + (j.corpus || 0) + ' notes):<br>' + rs.map(function (x) {
            return '• <b>' + esc(String(x.title || x.id).slice(0, 52)) + '</b>' + (x.desc ? ' — ' + esc(String(x.desc).slice(0, 96)) : '');
          }).join('<br>');
          reply.className = 'ca-reply'; reply.innerHTML = '<span class="who" style="color:' + (cur.color || '#9effa0') + '">' + cur.emoji + ' ' + esc(cur.name) + ':</span> ' + html;
        }).catch(function () { show(esc(ctx.perception || 'the memory is unreachable — try again.')); });
      } else if (cur.key === 'alethia') {
        reply.className = 'ca-reply think'; reply.textContent = '🔥 Alethia hangs your wish on the tree…';
        fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text: text, agent: who, source: 'councilask' }) })
          .then(function (r) { return r.json(); }).then(function (j) { var realm = (j && j.wish && j.wish.realm) || 'the tree'; show('your wish is a leaf now — it lands in <b>' + esc(realm) + '</b>. Someone may answer it, and you’ll be paired to co-create.'); })
          .catch(function () { reply.className = 'ca-reply'; reply.textContent = 'the tree is quiet — try again.'; });
      } else {
        show(esc(cur.creed) + ' ' + esc('(👑 Merlin answers for real; 🐝 Percy reads your field; 🔥 Alethia plants your wish.)'));
      }
    }
    btn.onclick = ask; q.addEventListener('keydown', function (e) { if (e.key === 'Enter') ask(); });
    return { ask: ask, el: el, current: function () { return cur; } };
  }

  var API = { mount: mount, groundPrompt: groundPrompt };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Councilask = API;

  // ── self-test (node): `node councilask.js` ──
  if (typeof module !== 'undefined' && require.main === module) {
    var assert = require('assert');
    var p = { name: 'Merlin', system: 'the structure is the spell' };
    var g = groundPrompt(p, 'My MyScape: 3 seeds.', 'what should I build?');
    assert.ok(g.indexOf('Merlin') >= 0 && g.indexOf('structure is the spell') >= 0);
    assert.ok(g.indexOf('3 seeds') >= 0 && g.indexOf('what should I build?') >= 0);   // persona + context + q
    assert.ok(groundPrompt({}, '', 'hi').indexOf('a guide') >= 0);                     // defaults, no crash
    assert.strictEqual(mount({}), null);                                              // headless -> null
    console.log('councilask self-test: 4/4 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
