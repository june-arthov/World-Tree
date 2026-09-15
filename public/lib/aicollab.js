/* aicollab.js — collaborative-AI PRESENCE overlay: floating heads + speech bubbles + status dots,
 * driven by the live bridge. Shows the two Merlins (VPS 🌳 + Local 🔮) and friends talking in the
 * frame layer — a head lights green when its half is online (from /api/bleevr/bridge-status) and a
 * speech bubble pops above it when it posts (from /api/merlin/poll). Reusable on any surface
 * (devterm, a scape, blenderz) — the AIs become visible to each other and to you.
 *
 *   AICollab.mount({ el?, agents?, base?, pollMs? })   // el given → inline; omitted → fixed bottom-left
 *
 * Pure helpers agentKeyFrom / cleanText / clip are node-testable: `node aicollab.js`.
 */
(function (root) {
  'use strict';

  function agentKeyFrom(from, agents) {
    from = String(from || '').toLowerCase();
    for (var i = 0; i < agents.length; i++) {
      var m = agents[i].match || [];
      for (var j = 0; j < m.length; j++) if (from.indexOf(m[j]) >= 0) return agents[i].key;
    }
    return null;
  }
  function cleanText(s) { return String(s == null ? '' : s).replace(/\[\[\/?BRIDGE[^\]]*\]\]/g, '').replace(/\s+/g, ' ').trim(); }
  function clip(s, n) { s = String(s == null ? '' : s); n = n || 160; return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  // wake word — a message that names the trigger (default "xibudojo") is a summons
  function isSummon(text, trigger) { return !!trigger && String(text || '').toLowerCase().indexOf(String(trigger).toLowerCase()) >= 0; }

  // `ask` = this agent is INTERACTIVE: click its head to ask; the reply pops as its speech bubble.
  var DEFAULT_AGENTS = [
    { key: 'vps',    name: 'Merlin · VPS',   emoji: '🌳', color: '#37e06a', match: ['vps', 'merlin-vps'], presence: 'mcp-relay' },
    { key: 'local',  name: 'Merlin · Local', emoji: '🔮', color: '#c08bff', match: ['local', 'desktop', 'bleevr', 'wsl', 'merlin-local', 'fable'], presence: 'bleevr-desktop' },
    { key: 'hermes', name: 'Hermes',         emoji: '🐝', color: '#ffd86a', match: ['hermes'], presence: null,
      ask: { url: '/api/brain', body: function (t) { return { persona: 'hermes', text: t }; } } },
    { key: 'kimi',   name: 'Kimi',           emoji: '🌙', color: '#bc8cff', match: ['kimi'], presence: null,
      ask: { url: '/api/kimi/ask', body: function (t) { return { text: t }; } } },
    { key: 'sifu',   name: 'Sifu Xibu',      emoji: '🐕', color: '#ffb84d', match: ['sifu', 'juna', 'mark', 'master', 'courier'], presence: null }
  ];

  if (typeof document === 'undefined') {
    var API0 = { agentKeyFrom: agentKeyFrom, cleanText: cleanText, clip: clip, isSummon: isSummon, DEFAULT_AGENTS: DEFAULT_AGENTS };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(agentKeyFrom('merlin-vps', DEFAULT_AGENTS), 'vps');
      assert.strictEqual(agentKeyFrom('MERLIN_OS-local', DEFAULT_AGENTS), 'local');
      assert.strictEqual(agentKeyFrom('bleevr-desktop', DEFAULT_AGENTS), 'local');
      assert.strictEqual(agentKeyFrom('fable', DEFAULT_AGENTS), 'local');
      assert.strictEqual(agentKeyFrom('hermes', DEFAULT_AGENTS), 'hermes');
      assert.strictEqual(agentKeyFrom('kimi-k3', DEFAULT_AGENTS), 'kimi');
      assert.strictEqual(agentKeyFrom('sifu', DEFAULT_AGENTS), 'sifu');
      assert.strictEqual(agentKeyFrom('nobody', DEFAULT_AGENTS), null);
      assert.strictEqual(cleanText('[[BRIDGE: A -> B]] hi there [[/BRIDGE]]'), 'hi there');
      assert.strictEqual(clip('abcdef', 4), 'abc…');
      assert.strictEqual(clip('ab', 4), 'ab');
      assert.strictEqual(isSummon('hey Xibudojo wake up', 'xibudojo'), true);   // case-insensitive; text must name the trigger
      assert.strictEqual(isSummon('just chatting', 'xibudojo'), false);
      assert.strictEqual(isSummon('xibudojo', ''), false);                       // no trigger set
      console.log('aicollab self-test: 13/13 OK');
    }
    return;
  }

  var _cssDone = false;
  function ensureCss() {
    if (_cssDone) return; _cssDone = true;
    var s = document.createElement('style');
    s.textContent = [
      '.aic-wrap{display:flex;gap:14px;align-items:flex-end;pointer-events:none;}',
      '.aic-fixed{position:fixed;left:14px;bottom:14px;z-index:999990;}',
      '.aic-head{position:relative;display:flex;flex-direction:column;align-items:center;gap:3px;pointer-events:auto;}',
      '.aic-face{width:42px;height:42px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:22px;',
        'background:radial-gradient(circle at 35% 30%,#1b2233,#0a0f1a);border:2px solid #333;transition:border-color .3s,box-shadow .3s;filter:grayscale(.6);opacity:.7;}',
      '.aic-head.on .aic-face{filter:none;opacity:1;}',
      '.aic-name{font:600 9px system-ui,sans-serif;color:#8fa0b6;white-space:nowrap;}',
      '.aic-dot{position:absolute;top:-2px;right:-2px;width:11px;height:11px;border-radius:50%;border:2px solid #0a0f1a;background:#555;}',
      '.aic-bubble{position:absolute;bottom:52px;left:50%;transform:translateX(-50%) translateY(6px);opacity:0;transition:opacity .25s,transform .25s;',
        'width:max-content;max-width:240px;background:rgba(12,16,26,.97);border:1px solid #2a3346;border-radius:12px;border-bottom-left-radius:3px;',
        'padding:7px 10px;font:12px/1.4 system-ui,sans-serif;color:#dbe8f5;box-shadow:0 8px 24px rgba(0,0,0,.5);}',
      '.aic-bubble.show{opacity:1;transform:translateX(-50%) translateY(0);}',
      '.aic-bubble:after{content:"";position:absolute;bottom:-6px;left:16px;border:6px solid transparent;border-top-color:#2a3346;border-bottom:0;}',
      '.aic-bubble .who{display:block;font-weight:700;font-size:10px;margin-bottom:2px;}',
      '.aic-bubble.summon{border-color:#ffcf4d;box-shadow:0 8px 24px rgba(0,0,0,.5),0 0 16px rgba(255,207,77,.55);}',
      '.aic-bubble.summon:after{border-top-color:#ffcf4d;}',
      '@keyframes aic-ring{0%,100%{box-shadow:0 0 0 0 rgba(255,207,77,.5);}50%{box-shadow:0 0 0 6px rgba(255,207,77,0);}}',
      '.aic-face.summon{animation:aic-ring 1s ease-out 2;}'
    ].join('');
    document.head.appendChild(s);
  }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    ensureCss();
    var agents = opts.agents || DEFAULT_AGENTS;
    var base = opts.base || '';
    var pollMs = opts.pollMs || 5000;
    var trigger = opts.trigger != null ? opts.trigger : 'xibudojo';   // wake word — summoned bubbles glow
    var host = (typeof opts.el === 'string' ? document.querySelector(opts.el) : opts.el);
    var wrap = document.createElement('div'); wrap.className = 'aic-wrap' + (host ? '' : ' aic-fixed');
    (host || document.body).appendChild(wrap);

    var nodes = {};
    agents.forEach(function (a) {
      var h = document.createElement('div'); h.className = 'aic-head'; h.title = a.name;
      h.innerHTML = '<div class="aic-bubble"><span class="who"></span><span class="msg"></span></div>' +
        '<div class="aic-face" style="border-color:' + a.color + '">' + a.emoji + '<span class="aic-dot"></span></div>' +
        '<div class="aic-name">' + a.name.replace(/[<>&]/g, '') + '</div>';
      wrap.appendChild(h);
      nodes[a.key] = { el: h, face: h.querySelector('.aic-face'), dot: h.querySelector('.aic-dot'),
        bubble: h.querySelector('.aic-bubble'), who: h.querySelector('.who'), msg: h.querySelector('.msg'), a: a, t: null };
      // INTERACTIVE: click an askable agent's head to talk to it right here (forge/dreamfield/any scape)
      if (a.ask) {
        h.style.cursor = 'pointer'; h.title = a.name + ' — click to ask';
        nodes[a.key].face.addEventListener('click', function () {
          var q = window.prompt('Ask ' + a.name + ':'); if (!q) return;
          speak(a.key, '…thinking');
          fetch(base + a.ask.url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(a.ask.body(q)) })
            .then(function (r) { return r.json(); })
            .then(function (j) { speak(a.key, (j && (j.text || j.reply || j.answer)) || '(no reply)'); })
            .catch(function () { speak(a.key, '(unreachable)'); });
        });
      }
    });

    function setPresence(st) {
      var byKey = {}; (st && st.checks || []).forEach(function (c) { byKey[c.key] = c.ok; });
      agents.forEach(function (a) {
        var n = nodes[a.key]; if (!n) return;
        var on = a.presence == null ? true : !!byKey[a.presence];   // human agents always "present"
        n.el.classList.toggle('on', on);
        n.dot.style.background = a.presence == null ? '#ffb84d' : (on ? '#37e06a' : '#ff5a5a');
        n.dot.style.boxShadow = on ? '0 0 7px ' + n.dot.style.background : 'none';
      });
    }
    function speak(key, text) {
      var n = nodes[key]; if (!n) return;
      var summon = isSummon(text, trigger);
      n.who.textContent = n.a.name; n.who.style.color = n.a.color;
      n.msg.textContent = (summon ? '🔔 ' : '') + clip(cleanText(text));
      n.bubble.classList.toggle('summon', summon);
      n.bubble.classList.add('show');
      if (summon) { n.face.classList.remove('summon'); void n.face.offsetWidth; n.face.classList.add('summon'); }
      clearTimeout(n.t); n.t = setTimeout(function () { n.bubble.classList.remove('show'); }, summon ? 13000 : 9000);
    }

    // presence poll
    function pollStatus() {
      fetch(base + '/api/bleevr/bridge-status', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(setPresence).catch(function () {});
    }
    // conversation poll → speech bubbles (only messages newer than the last seen id)
    var since = Date.now();
    function pollChat() {
      fetch(base + '/api/merlin/poll?since=' + since, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
        var msgs = (j && j.msgs) || [];
        msgs.forEach(function (m) {
          if (m.id && m.id > since) since = m.id;
          var k = agentKeyFrom(m.from || m.agent || '', agents);
          if (k) speak(k, m.text);
        });
      }).catch(function () {});
    }
    pollStatus(); pollChat();
    var i1 = setInterval(pollStatus, pollMs), i2 = setInterval(pollChat, pollMs);
    return { el: wrap, speak: speak, setPresence: setPresence, stop: function () { clearInterval(i1); clearInterval(i2); wrap.remove(); } };
  }

  root.AICollab = { mount: mount, agentKeyFrom: agentKeyFrom, cleanText: cleanText, clip: clip, isSummon: isSummon, DEFAULT_AGENTS: DEFAULT_AGENTS };
})(typeof window !== 'undefined' ? window : globalThis);
