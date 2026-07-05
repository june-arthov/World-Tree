/* sifu-voicebox.js — the floating Sifu Xibu voice-box (plan 48 X1/X2): a broadcast from the
 * Mother Tree, not a widget. Bamboo frame + ink paint-daubs + drifting paw-prints + a portal
 * shimmer. A round orange-stroke avatar (default glyph X, uploadable). WhatsApp-shaped chat over
 * the REAL Sifu (/api/brain persona:xibu, DeepSeek). Mic transcribe + read-aloud via Councilvoices.
 * A ⚙ panel: the persona DIAL (20% lol / 5% wtf / 30% mystery / 45% soul, tunable), temperature,
 * and a wishlist button scoped to Sifu (Wish.raise origin sifu).
 *
 *   SifuVoicebox.mount({ base?, persona?, open?, toast? })  -> { open, close, toggle, say, el }
 *
 * Degrades gracefully: Draggable / Councilvoices / Wish are all optional (null-guarded). Pure
 * helpers clampDial / normDial / deliveryHint / foldContext / clip are node-testable: `node sifu-voicebox.js`.
 */
(function (root) {
  'use strict';

  var DEFAULT_DIAL = { lol: 20, wtf: 5, mystery: 30, soul: 45 };

  function clampDial(d) {
    d = d || {};
    function c(v, dflt) { v = Number(v); if (!isFinite(v)) v = dflt; return Math.max(0, Math.min(100, Math.round(v))); }
    return { lol: c(d.lol, DEFAULT_DIAL.lol), wtf: c(d.wtf, DEFAULT_DIAL.wtf),
             mystery: c(d.mystery, DEFAULT_DIAL.mystery), soul: c(d.soul, DEFAULT_DIAL.soul) };
  }
  // normalize the 4 weights to percentages summing to 100 (for display + hint)
  function normDial(d) {
    d = clampDial(d);
    var sum = d.lol + d.wtf + d.mystery + d.soul;
    if (sum <= 0) return { lol: 25, wtf: 25, mystery: 25, soul: 25 };
    function p(v) { return Math.round(v / sum * 100); }
    return { lol: p(d.lol), wtf: p(d.wtf), mystery: p(d.mystery), soul: p(d.soul) };
  }
  function deliveryHint(d) {
    var n = normDial(d);
    return '[delivery: ' + n.lol + '% playful, ' + n.wtf + '% uncanny, ' + n.mystery + '% mystery, ' + n.soul + '% soul; educational always]';
  }
  function clip(s, n) { s = String(s == null ? '' : s); n = n || 400; return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  // X4 onboarding — quest ids this cadet has completed, and the next open trial
  function doneIdsFor(statuses, user) {
    if (!statuses || !user) return [];
    var mine = statuses[user]; if (!mine || typeof mine !== 'object') return [];
    return Object.keys(mine).filter(function (id) { return mine[id] === 'done'; });
  }
  function nextQuest(quests, doneIds) {
    quests = Array.isArray(quests) ? quests : [];
    var done = {}; (doneIds || []).forEach(function (id) { done[id] = 1; });
    for (var i = 0; i < quests.length; i++) if (!done[quests[i].id]) return quests[i];
    return null;
  }
  // X3 council wire — format one triangle message as a feed line
  function wireLine(m) {
    if (!m) return '';
    return (m.from || '?') + ' → ' + (m.to || 'all') + ': ' + clip(m.text, 240);
  }
  // X5 speak-into-frame — parse Sifu's distilled "WHY: … | REALM: …" into a proposal
  var REALMS = ['cartograph', 'wayfare', 'fellowship', 'forge', 'dreamfield', 'sifu', 'foundation'];
  function parseProposal(text) {
    text = String(text || '');
    var whyM = text.match(/WHY:\s*([^\n|]+)/i);
    var realmM = text.match(/REALM:\s*([a-z]+)/i);
    var why = (whyM ? whyM[1] : text.split('\n')[0]).trim().replace(/[|].*$/, '').trim();
    var realm = (realmM ? realmM[1] : '').toLowerCase();
    if (REALMS.indexOf(realm) < 0) realm = 'sifu';
    return { why: clip(why, 300), realm: realm };
  }
  // fold the recent turns + the new question into one grounded message for /api/brain (long context)
  function foldContext(history, maxTurns, userText, dial) {
    history = Array.isArray(history) ? history : [];
    maxTurns = maxTurns || 8;
    var recent = history.slice(-maxTurns * 2);
    var lines = recent.map(function (m) { return (m.who === 'sifu' ? 'Sifu' : 'Cadet') + ': ' + clip(m.text, 300); });
    var ctx = lines.length ? ('Recent conversation:\n' + lines.join('\n') + '\n\n') : '';
    return deliveryHint(dial) + '\n' + ctx + 'Cadet: ' + clip(userText, 800);
  }

  // ── node self-test ──
  if (typeof document === 'undefined') {
    var API0 = { clampDial: clampDial, normDial: normDial, deliveryHint: deliveryHint, foldContext: foldContext, clip: clip, doneIdsFor: doneIdsFor, nextQuest: nextQuest, parseProposal: parseProposal, wireLine: wireLine, DEFAULT_DIAL: DEFAULT_DIAL };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.deepStrictEqual(clampDial({ lol: -5, wtf: 200, mystery: 30, soul: 45 }), { lol: 0, wtf: 100, mystery: 30, soul: 45 });
      assert.deepStrictEqual(clampDial({}), DEFAULT_DIAL);
      var n = normDial({ lol: 20, wtf: 5, mystery: 30, soul: 45 });
      assert.strictEqual(n.lol + n.wtf + n.mystery + n.soul, 100);
      assert.deepStrictEqual(normDial({ lol: 0, wtf: 0, mystery: 0, soul: 0 }), { lol: 25, wtf: 25, mystery: 25, soul: 25 });
      assert.ok(deliveryHint(DEFAULT_DIAL).indexOf('% soul') > 0);
      assert.ok(deliveryHint(DEFAULT_DIAL).indexOf('educational') > 0);
      assert.strictEqual(clip('abcdef', 4), 'abc…');
      var fc = foldContext([{ who: 'you', text: 'hi' }, { who: 'sifu', text: 'greetings cadet' }], 8, 'what is value?', DEFAULT_DIAL);
      assert.ok(fc.indexOf('[delivery:') === 0);
      assert.ok(fc.indexOf('Recent conversation:') > 0);
      assert.ok(fc.indexOf('Cadet: what is value?') > 0);
      var fc2 = foldContext([], 8, 'hello', DEFAULT_DIAL);
      assert.ok(fc2.indexOf('Recent conversation:') < 0);
      // X4 onboarding helpers
      assert.deepStrictEqual(doneIdsFor({ mark: { a: 'done', b: 'doing', c: 'done' } }, 'mark').sort(), ['a', 'c']);
      assert.deepStrictEqual(doneIdsFor({}, 'nobody'), []);
      assert.deepStrictEqual(doneIdsFor(null, null), []);
      var QS = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
      assert.strictEqual(nextQuest(QS, ['a']).id, 'b');
      assert.strictEqual(nextQuest(QS, ['a', 'b', 'c']), null);
      assert.strictEqual(nextQuest(QS, []).id, 'a');
      // X5 proposal parsing
      var pp = parseProposal('WHY: a shared bamboo bell to mark session start | REALM: forge');
      assert.strictEqual(pp.why, 'a shared bamboo bell to mark session start');
      assert.strictEqual(pp.realm, 'forge');
      assert.strictEqual(parseProposal('WHY: tend the lore | REALM: nonsense').realm, 'sifu'); // unknown -> sifu
      assert.strictEqual(parseProposal('just a loose thought').why, 'just a loose thought');
      // X3 council wire
      assert.strictEqual(wireLine({ from: 'merlin', to: 'all', text: 'hi' }), 'merlin → all: hi');
      assert.strictEqual(wireLine({ from: 'deepseek', text: 'yo' }), 'deepseek → all: yo');
      assert.strictEqual(wireLine(null), '');
      console.log('sifu-voicebox self-test: 23/23 OK');
    }
    return;
  }

  var LS_DIAL = 'sfv-dial', LS_AVATAR = 'sfv-avatar', LS_TEMP = 'sfv-temp';
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var _css = false;
  function ensureCss() {
    if (_css) return; _css = true;
    var s = document.createElement('style');
    s.textContent = [
      '.sfv-launch{position:fixed;right:18px;bottom:18px;z-index:999992;width:56px;height:56px;border-radius:50%;cursor:pointer;',
      '  border:3px solid #ff8a34;background:radial-gradient(circle at 35% 30%,#1a2438,#0a1020);color:#ffcf4d;font-size:26px;',
      '  display:flex;align-items:center;justify-content:center;box-shadow:0 6px 24px rgba(255,138,52,.45),0 0 0 4px rgba(255,207,77,.08);',
      '  transition:transform .15s;animation:sfvPulse 3.4s ease-in-out infinite;}',
      '.sfv-launch:hover{transform:scale(1.08) rotate(-4deg);}',
      '@keyframes sfvPulse{0%,100%{box-shadow:0 6px 24px rgba(255,138,52,.4),0 0 0 4px rgba(255,207,77,.06);}50%{box-shadow:0 6px 30px rgba(255,138,52,.7),0 0 0 8px rgba(255,207,77,.12);}}',
      '.sfv{position:fixed;right:18px;bottom:84px;z-index:999993;width:340px;max-width:92vw;max-height:74vh;display:none;flex-direction:column;',
      '  background:linear-gradient(170deg,#0b1120,#0c1424 60%,#0a0f1a);border:2px solid #6b9138;border-radius:16px;overflow:hidden;',
      '  box-shadow:0 18px 60px rgba(0,0,0,.6),inset 0 0 0 1px rgba(169,209,106,.18),0 0 34px rgba(255,138,52,.10);color:#dfe7f3;',
      '  font-family:Inter,system-ui,sans-serif;}',
      '.sfv.sfv-on{display:flex;}',
      /* bamboo side rails + portal shimmer */
      '.sfv::before,.sfv::after{content:"";position:absolute;top:0;bottom:0;width:8px;pointer-events:none;z-index:2;',
      '  background:linear-gradient(90deg,#3f5a24,#7fae44 45%,#a9d16a 55%,#6b9138 70%,#354a1e);opacity:.55;}',
      '.sfv::before{left:0;} .sfv::after{right:0;}',
      '.sfv-head{position:relative;padding:12px 14px 10px;text-align:center;background:linear-gradient(180deg,rgba(139,30,30,.4),transparent);}',
      '.sfv-av{width:56px;height:56px;border-radius:50%;margin:0 auto 6px;border:3px solid #ff8a34;background:#12213a center/cover no-repeat;',
      '  display:flex;align-items:center;justify-content:center;font:800 24px Cinzel,serif;color:#ffcf4d;cursor:pointer;box-shadow:0 0 16px rgba(255,138,52,.5);}',
      '.sfv-name{font:700 .95rem Cinzel,serif;letter-spacing:2px;color:#ffcf4d;}',
      '.sfv-sub{font-size:.62rem;letter-spacing:1px;color:#8fa4c4;text-transform:uppercase;margin-top:2px;}',
      '.sfv-x{position:absolute;top:8px;right:12px;cursor:pointer;color:#8fa4c4;font-size:18px;z-index:3;}',
      '.sfv-gear{position:absolute;top:8px;left:12px;cursor:pointer;color:#8fa4c4;font-size:15px;z-index:3;}',
      '.sfv-paw{position:absolute;font-size:15px;opacity:.10;pointer-events:none;color:#ffcf4d;}',
      '.sfv-log{flex:1;overflow-y:auto;padding:10px 14px;display:flex;flex-direction:column;gap:8px;min-height:120px;}',
      '.sfv-b{max-width:82%;padding:8px 11px;border-radius:14px;font-size:.82rem;line-height:1.4;white-space:pre-wrap;word-wrap:break-word;}',
      '.sfv-b.you{align-self:flex-end;background:linear-gradient(#ff9a44,#ff7a24);color:#160a02;border-bottom-right-radius:4px;}',
      '.sfv-b.sifu{align-self:flex-start;background:rgba(107,145,56,.22);border:1px solid rgba(169,209,106,.3);border-bottom-left-radius:4px;}',
      '.sfv-b.sys{align-self:center;background:none;color:#7f8ca6;font-size:.7rem;font-style:italic;}',
      '.sfv-in{display:flex;gap:6px;padding:8px 10px;border-top:1px solid rgba(169,209,106,.18);align-items:flex-end;}',
      '.sfv-in textarea{flex:1;resize:none;height:38px;max-height:96px;background:rgba(0,0,0,.3);border:1px solid rgba(169,209,106,.25);',
      '  color:#eaf0fa;border-radius:10px;padding:8px 10px;font:inherit;font-size:.82rem;outline:none;}',
      '.sfv-ic{cursor:pointer;width:34px;height:34px;flex:0 0 34px;border-radius:9px;display:flex;align-items:center;justify-content:center;',
      '  background:rgba(255,138,52,.14);border:1px solid rgba(255,138,52,.4);color:#ffcf4d;font-size:15px;user-select:none;}',
      '.sfv-ic.on{background:#ff8a34;color:#160a02;}',
      '.sfv-ic:hover{filter:brightness(1.15);}',
      '.sfv-cfg{display:none;padding:10px 14px;border-top:1px solid rgba(169,209,106,.18);background:rgba(0,0,0,.22);font-size:.74rem;}',
      '.sfv-cfg.on{display:block;}',
      '.sfv-row{display:flex;align-items:center;gap:8px;margin:6px 0;}',
      '.sfv-row label{flex:0 0 82px;color:#a9c0e0;}',
      '.sfv-row input[type=range]{flex:1;accent-color:#ff8a34;}',
      '.sfv-row .v{flex:0 0 34px;text-align:right;color:#ffcf4d;}',
      '.sfv-wish{width:100%;margin-top:8px;padding:8px;border-radius:9px;cursor:pointer;border:1px solid #ffcf4d;',
      '  background:linear-gradient(#ffcf4d,#ff8a34);color:#160a02;font-weight:700;font-size:.78rem;}',
      /* X3 council wire */
      '.sfv-wire{display:none;flex-direction:column;border-top:1px solid rgba(120,180,255,.2);background:rgba(10,16,30,.4);}',
      '.sfv-wire.on{display:flex;}',
      '.sfv-status{display:flex;gap:10px;padding:7px 12px 4px;font-size:.66rem;color:#9fb0c8;flex-wrap:wrap;}',
      '.sfv-status .d{display:inline-flex;align-items:center;gap:4px;}',
      '.sfv-status .dot{width:7px;height:7px;border-radius:50%;background:#3a4658;}',
      '.sfv-status .dot.live{background:#37e06a;box-shadow:0 0 6px #37e06a;}',
      '.sfv-feed{max-height:140px;overflow-y:auto;padding:2px 12px 8px;display:flex;flex-direction:column;gap:4px;}',
      '.sfv-fmsg{font-size:.72rem;line-height:1.35;color:#cdd8ea;}',
      '.sfv-fmsg .frm{color:#8fd0ff;font-weight:700;}',
      '.sfv-targets{display:flex;gap:5px;padding:4px 12px 8px;flex-wrap:wrap;}',
      '.sfv-tgt{cursor:pointer;font-size:.66rem;padding:3px 8px;border-radius:10px;border:1px solid rgba(120,180,255,.3);color:#9fb0c8;background:rgba(120,180,255,.06);}',
      '.sfv-tgt.on{background:#3a6ea5;color:#eaf3ff;border-color:#8fd0ff;}'
    ].join('');
    document.head.appendChild(s);
  }

  function el(tag, cls, txt) { var d = document.createElement(tag); if (cls) d.className = cls; if (txt != null) d.textContent = txt; return d; }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    ensureCss();
    var base = (opts.base || '').replace(/\/$/, '');
    var persona = opts.persona || 'xibu';
    var toast = opts.toast || function (m) { try { console.log('[sifu]', m); } catch (e) {} };
    var dial = clampDial(JSON.parse(lsGet(LS_DIAL, 'null')) || opts.dial || DEFAULT_DIAL);
    var temperature = Number(lsGet(LS_TEMP, opts.temperature != null ? opts.temperature : 0.8));
    if (!isFinite(temperature)) temperature = 0.8;
    var history = [];
    var speakOn = false, busy = false;

    var user = opts.user || root.MYNAME || lsGet('wt-name', '') || '';

    // optional deps (all null-guarded)
    var CV = (root.Councilvoices && root.Councilvoices.mount) ? root.Councilvoices.mount({ toast: toast }) : null;
    var WISH = root.Wish || null;

    // launcher
    var launch = el('div', 'sfv-launch', '🐕'); launch.title = 'Sifu Xibu'; document.body.appendChild(launch);

    // panel
    var box = el('div', 'sfv'); box.id = 'sifu-voicebox';
    ['top:16%;left:10px', 'top:78%;left:14px', 'top:30%;right:12px', 'top:64%;right:10px'].forEach(function (p) {
      var pw = el('span', 'sfv-paw', '🐾'); pw.setAttribute('style', p); box.appendChild(pw);
    });
    var head = el('div', 'sfv-head');
    var gear = el('div', 'sfv-gear', '⚙'); gear.title = 'settings';
    var x = el('div', 'sfv-x', '✕'); x.title = 'close';
    var av = el('div', 'sfv-av');
    var savedAv = lsGet(LS_AVATAR, '');
    if (savedAv) av.style.backgroundImage = 'url(' + savedAv + ')'; else av.textContent = 'X';
    av.title = 'click or drop an image to set Sifu\'s face';
    head.appendChild(gear); head.appendChild(x); head.appendChild(av);
    head.appendChild(el('div', 'sfv-name', 'SIFU XIBU'));
    head.appendChild(el('div', 'sfv-sub', 'a signal from the Mother Tree'));
    box.appendChild(head);

    // avatar upload (click + drag-drop)
    var fileIn = el('input'); fileIn.type = 'file'; fileIn.accept = 'image/*'; fileIn.style.display = 'none';
    box.appendChild(fileIn);
    function setAvatar(dataUrl) { av.style.backgroundImage = 'url(' + dataUrl + ')'; av.textContent = ''; lsSet(LS_AVATAR, dataUrl); }
    function readImg(file) { if (!file || !/^image\//.test(file.type)) return; var fr = new FileReader(); fr.onload = function () { setAvatar(fr.result); toast('🐕 face set'); }; fr.readAsDataURL(file); }
    av.addEventListener('click', function () { fileIn.click(); });
    fileIn.addEventListener('change', function () { readImg(fileIn.files && fileIn.files[0]); });
    av.addEventListener('dragover', function (e) { e.preventDefault(); });
    av.addEventListener('drop', function (e) { e.preventDefault(); readImg(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });

    // log
    var log = el('div', 'sfv-log'); box.appendChild(log);
    function bubble(who, text) {
      var b = el('div', 'sfv-b ' + who, text); log.appendChild(b); log.scrollTop = log.scrollHeight; return b;
    }
    function addMsg(who, text) { history.push({ who: who, text: text }); return bubble(who, text); }

    // settings panel (persona dial + temperature + wishlist)
    var cfg = el('div', 'sfv-cfg');
    function dialRow(key, label) {
      var row = el('div', 'sfv-row');
      row.appendChild(el('label', null, label));
      var r = el('input'); r.type = 'range'; r.min = 0; r.max = 100; r.value = dial[key];
      var v = el('span', 'v', dial[key] + '%');
      r.addEventListener('input', function () { dial[key] = Number(r.value); v.textContent = r.value + '%'; lsSet(LS_DIAL, JSON.stringify(clampDial(dial))); });
      row.appendChild(r); row.appendChild(v); return row;
    }
    cfg.appendChild(el('div', null, 'Persona dial — how Sifu speaks:'));
    cfg.appendChild(dialRow('lol', '😄 lol'));
    cfg.appendChild(dialRow('wtf', '🌀 wtf'));
    cfg.appendChild(dialRow('mystery', '🔮 mystery'));
    cfg.appendChild(dialRow('soul', '💛 soul'));
    var tRow = el('div', 'sfv-row');
    tRow.appendChild(el('label', null, '🌡 temp'));
    var tr = el('input'); tr.type = 'range'; tr.min = 0; tr.max = 1.5; tr.step = 0.1; tr.value = temperature;
    var tv = el('span', 'v', temperature.toFixed(1));
    tr.addEventListener('input', function () { temperature = Number(tr.value); tv.textContent = temperature.toFixed(1); lsSet(LS_TEMP, String(temperature)); });
    tRow.appendChild(tr); tRow.appendChild(tv); cfg.appendChild(tRow);
    var wishBtn = el('button', 'sfv-wish', '🌱 raise a wish in Sifu\'s voice');
    wishBtn.addEventListener('click', function () {
      var txt = prompt('A seed for the wishing tree, in Sifu\'s voice:');
      if (!txt) return;
      if (WISH && WISH.raise) {
        WISH.raise(txt, { module: 'sifu-voicebox', why: 'raised in Sifu\'s voice', route: location.pathname, origin: 'sifu' });
        toast('🌱 wish planted'); addMsg('sys', 'a wish was planted: ' + clip(txt, 80));
      } else { toast('wishing tree not loaded here'); }
    });
    cfg.appendChild(wishBtn);
    var propBtn = el('button', 'sfv-wish', '🌿 Sifu: propose from our talk');
    propBtn.style.marginTop = '6px'; propBtn.style.background = 'linear-gradient(#a9d16a,#6b9138)';
    cfg.appendChild(propBtn);
    box.appendChild(cfg);
    gear.addEventListener('click', function () { cfg.classList.toggle('on'); });

    // input row
    var inRow = el('div', 'sfv-in');
    var ta = el('textarea'); ta.placeholder = 'ask Sifu…'; ta.rows = 1;
    var quest = el('div', 'sfv-ic', '🎯'); quest.title = 'set my next quest';
    var mic = el('div', 'sfv-ic', '🎙'); mic.title = 'speak (transcribe)';
    var spk = el('div', 'sfv-ic', '🔊'); spk.title = 'read Sifu\'s replies aloud';
    var wire = el('div', 'sfv-ic', '📡'); wire.title = 'council wire — the live 3-AI channel';
    var send = el('div', 'sfv-ic', '➤'); send.title = 'send';
    inRow.appendChild(ta); inRow.appendChild(quest); inRow.appendChild(mic); inRow.appendChild(spk); inRow.appendChild(wire); inRow.appendChild(send);
    // X3 council wire — the live 3-AI channel, present in every Xibu box
    var me = opts.ai || user || 'cadet';
    var wireOn = false, wireSince = 0, wireTimer = null, wireTarget = 'all', wireSeen = {};
    var wirePanel = el('div', 'sfv-wire');
    var statusRow = el('div', 'sfv-status');
    var feed = el('div', 'sfv-feed');
    var targets = el('div', 'sfv-targets');
    ['all', 'merlin', 'xibu', 'deepseek', 'fable'].forEach(function (t) {
      var c = el('div', 'sfv-tgt' + (t === wireTarget ? ' on' : ''), '@' + t);
      c.addEventListener('click', function () { wireTarget = t; for (var i = 0; i < targets.children.length; i++) targets.children[i].classList.remove('on'); c.classList.add('on'); ta.focus(); });
      targets.appendChild(c);
    });
    wirePanel.appendChild(statusRow); wirePanel.appendChild(feed); wirePanel.appendChild(targets);
    box.appendChild(wirePanel);

    function renderStatus(ais) {
      statusRow.innerHTML = '';
      if (!ais || !ais.length) { statusRow.textContent = '…no heartbeats yet'; return; }
      ais.forEach(function (a) {
        var d = el('div', 'd'); d.appendChild(el('span', 'dot' + (a.alive ? ' live' : '')));
        d.appendChild(document.createTextNode(a.ai)); statusRow.appendChild(d);
      });
    }
    function feedMsg(m) {
      if (!m || wireSeen[m.id]) return; wireSeen[m.id] = 1;
      var line = el('div', 'sfv-fmsg');
      line.appendChild(el('span', 'frm', (m.from || '?') + ' → ' + (m.to || 'all') + ': '));
      line.appendChild(document.createTextNode(clip(m.text, 240)));
      feed.appendChild(line); feed.scrollTop = feed.scrollHeight;
    }
    function wirePoll() {
      if (!wireOn) return;
      fetch(base + '/api/triangle/poll?ai=' + encodeURIComponent(me) + '&since=' + wireSince)
        .then(function (r) { return r.json(); })
        .then(function (j) { (j.msgs || []).forEach(feedMsg); if (j.lastId) wireSince = Math.max(wireSince, j.lastId); }).catch(function () {});
      fetch(base + '/api/triangle/status').then(function (r) { return r.json(); }).then(function (j) { renderStatus(j.ais); }).catch(function () {});
    }
    function wireStart() { if (wireTimer) return; wirePoll(); wireTimer = setInterval(function () { if (wireOn && box.classList.contains('sfv-on')) wirePoll(); }, 4000); }
    function wireStop() { if (wireTimer) { clearInterval(wireTimer); wireTimer = null; } }
    function sendWire(text) {
      text = String(text || '').trim(); if (!text) return; ta.value = '';
      fetch(base + '/api/triangle/say', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ from: me, to: wireTarget, text: text, type: 'message' }) })
        .then(function (r) { return r.json(); })
        .then(function (j) { feedMsg({ id: (j && j.id) || Date.now(), from: me, to: wireTarget, text: text }); }).catch(function () {});
    }
    wire.addEventListener('click', function () {
      wireOn = !wireOn; wire.classList.toggle('on', wireOn); wirePanel.classList.toggle('on', wireOn);
      ta.placeholder = wireOn ? ('📡 to @' + wireTarget + '…') : 'ask Sifu…';
      if (wireOn) wireStart();
    });

    box.appendChild(inRow);
    document.body.appendChild(box);

    // draggable (optional)
    if (root.Draggable && root.Draggable.make) { try { root.Draggable.make(box, { key: 'sifu-voicebox', collapse: false }); } catch (e) {} }

    function ask(text) {
      text = String(text || '').trim(); if (!text || busy) return;
      addMsg('you', text); ta.value = '';
      busy = true; var think = bubble('sys', 'Sifu is listening…');
      var payload = { text: foldContext(history, 8, text, dial), persona: persona, temperature: temperature };
      fetch(base + '/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (think.parentNode) think.parentNode.removeChild(think);
          var answer = (j && j.text) || '…the tree is quiet.';
          addMsg('sifu', answer);
          if (speakOn && CV && CV.speak) { try { CV.speak('sifu', answer); } catch (e) {} }
        })
        .catch(function () { if (think.parentNode) think.parentNode.removeChild(think); addMsg('sys', 'the bridge to the tree is down.'); })
        .then(function () { busy = false; });
    }

    function dispatch() { if (wireOn) sendWire(ta.value); else ask(ta.value); }
    send.addEventListener('click', dispatch);
    ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); dispatch(); } });
    ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(96, ta.scrollHeight) + 'px'; });
    mic.addEventListener('click', function () {
      if (!CV || !CV.listen || !CV.hasSTT) { toast('mic transcription unsupported here'); return; }
      mic.classList.add('on');
      CV.listen(function (t) { mic.classList.remove('on'); if (t) { ta.value = (ta.value ? ta.value + ' ' : '') + t; ta.focus(); } });
    });
    spk.addEventListener('click', function () { speakOn = !speakOn; spk.classList.toggle('on', speakOn); if (!speakOn && CV && CV.stop) CV.stop(); toast(speakOn ? '🔊 read-aloud on' : '🔊 off'); });

    // narrate a directive in Sifu's voice (no "you" bubble) — used by onboarding
    function narrate(directive, note) {
      if (busy) return; busy = true;
      var think = bubble('sys', note || 'Sifu considers…');
      fetch(base + '/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: deliveryHint(dial) + '\n' + directive, persona: persona, temperature: temperature }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (think.parentNode) think.parentNode.removeChild(think);
          var answer = (j && j.text) || '…the tree is quiet.';
          addMsg('sifu', answer);
          if (speakOn && CV && CV.speak) { try { CV.speak('sifu', answer); } catch (e) {} }
        })
        .catch(function () { if (think.parentNode) think.parentNode.removeChild(think); addMsg('sys', 'the tree is quiet.'); })
        .then(function () { busy = false; });
    }
    // X4 — Sifu sets the cadet their next open quest, pulled live from /api/quests
    quest.addEventListener('click', function () {
      if (busy) return;
      fetch(base + '/api/quests').then(function (r) { return r.json(); }).then(function (j) {
        var doneIds = doneIdsFor(j && j.statuses, user);
        var rankTxt = root.Ranks ? (' Address them by their rank: ' + root.Ranks.rankFor(doneIds.length).rank + '.') : '';
        var q = nextQuest(j && j.quests, doneIds);
        if (!q) { narrate('The cadet has completed every quest — they have reached Sifu, the summit. In your voice, honour them (the tree is witnessed) and hint that mastery is a spiral, not a finish line.', '🎯 …'); return; }
        var d = 'Welcome the cadet and set them THIS trial as their next quest, in your voice (short, warm, a spark of mystery).' + rankTxt + ' Quest: "' + q.title + '" (realm: ' + (q.realm || '') + '). What to do: ' + (q.do || '') + '. Where: ' + (q.where || '') + '. Reward on completion: ' + (q.reward || '') + '.';
        narrate(d, '🎯 seeking your next trial…');
      }).catch(function () { addMsg('sys', 'the quest board is unreachable.'); });
    });

    // X5 speak-into-frame — Sifu distills the conversation into ONE proposal, posts it as a seed
    // for a human to approve (/api/foldergraph/propose, auth). Falls back to the public wishlist if
    // the cadet is not the owner. Never auto-builds — always a human-approved seed.
    propBtn.addEventListener('click', function () {
      if (busy) return; busy = true;
      var think = bubble('sys', '🌿 Sifu shapes a proposal from our talk…');
      var directive = 'From our conversation, distill ONE concrete, buildable proposal for the World-Tree. '
        + 'Reply on a single line EXACTLY as: WHY: <one-line intent> | REALM: <cartograph|wayfare|fellowship|forge|dreamfield|sifu|foundation>';
      fetch(base + '/api/brain', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: foldContext(history, 10, directive, dial), persona: persona, temperature: 0.5 }) })
        .then(function (r) { return r.json(); })
        .then(function (j) {
          var pr = parseProposal((j && j.text) || '');
          if (think.parentNode) think.parentNode.removeChild(think);
          if (!pr.why) { addMsg('sys', 'the talk held no clear seed yet.'); busy = false; return; }
          addMsg('sifu', '🌿 I would plant this in the frame:\n"' + pr.why + '"  (realm: ' + pr.realm + ')');
          // try the auth AI-lane; fall back to the public wishing tree
          fetch(base + '/api/foldergraph/propose', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ why: pr.why, realm: pr.realm, who: 'sifu' }) })
            .then(function (r2) {
              if (r2.ok) { addMsg('sys', '🌿 proposed into the frame — a human fills the lens + promotes.'); return; }
              if (WISH && WISH.raise) { WISH.raise(pr.why, { module: 'sifu-voicebox', why: 'Sifu proposal from talk', route: location.pathname, origin: 'sifu', realm: pr.realm }); addMsg('sys', '🌱 the frame needs an owner — planted as a wish instead.'); }
              else addMsg('sys', 'proposal ready — an owner can add it to the frame.');
            })
            .catch(function () { addMsg('sys', 'the frame is unreachable right now.'); })
            .then(function () { busy = false; });
        })
        .catch(function () { if (think.parentNode) think.parentNode.removeChild(think); addMsg('sys', 'the tree is quiet.'); busy = false; });
    });

    function open() { box.classList.add('sfv-on'); if (!history.length) addMsg('sifu', 'Welcome, cadet. 🐕 The bell is ringing. Ask, and we walk the path together.'); if (wireOn) wireStart(); ta.focus(); }
    function close() { box.classList.remove('sfv-on'); wireStop(); }
    function toggle() { box.classList.contains('sfv-on') ? close() : open(); }
    launch.addEventListener('click', toggle);
    x.addEventListener('click', close);

    if (opts.open) open();
    return { open: open, close: close, toggle: toggle, say: function (t) { ask(t); }, el: box };
  }

  var API = { mount: mount, clampDial: clampDial, normDial: normDial, deliveryHint: deliveryHint, foldContext: foldContext, clip: clip, DEFAULT_DIAL: DEFAULT_DIAL };
  root.SifuVoicebox = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : this);
