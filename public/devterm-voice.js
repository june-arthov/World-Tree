/* devterm-voice.js — WS3 of the Wizard Scroll, UPGRADED (plan 43 + 48): a real voice conversation
 * with Sifu, in the terminal. Press-to-dictate (Web Speech SpeechRecognition), then ROUTE the words:
 *   🐕 Sifu     -> /api/brain persona:xibu (the REAL Sifu on DeepSeek), reply spoken back
 *   ⚡ Terminal -> paste straight into the live ttyd shell
 *   📡 Wire     -> the 3-AI council triangle (/api/triangle, from 'xibu')
 *   ➤ Bridge    -> the merlin inbox (@merlin)
 * Read-aloud uses a CHOSEN speechSynthesis voice + rate, with an auto-read toggle. Browser-native, no
 * server for speech; degrades gracefully where Web Speech is absent. Registered in BOTH menu layers
 * (a 🎙 Voice tab + a 🎙 quick-button on the Scroll palette). Injected HUD only — never the ttyd shell.
 *
 * Pure helpers cleanText / clip are node-testable: `node devterm-voice.js`.
 */
(function (root) {
  'use strict';

  function cleanText(s){ return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function clip(s, n){ s = cleanText(s); n = n || 500; return s.length > n ? s.slice(0, n) : s; }
  function SR(){ return (typeof window !== 'undefined') && (window.SpeechRecognition || window.webkitSpeechRecognition) || null; }

  if (typeof document === 'undefined') {
    var API0 = { cleanText: cleanText, clip: clip };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(cleanText('  hi   there  '), 'hi there');
      assert.strictEqual(cleanText('a\n\nb\tc'), 'a b c');
      assert.strictEqual(cleanText(null), '');
      assert.strictEqual(cleanText(42), '42');
      assert.strictEqual(clip('abcdef', 4), 'abcd');
      assert.strictEqual(clip('  a   b  ', 10), 'a b');
      console.log('devterm-voice self-test: 6/6 OK');
    }
    return;
  }

  var rec = null, listening = false, buf = '', bodyEl = null, voiceTab = null, lastReply = '';
  // persisted read-aloud prefs
  function ls(k, d){ try { var v = localStorage.getItem(k); return v == null ? d : v; } catch(e){ return d; } }
  function lsSet(k, v){ try { localStorage.setItem(k, v); } catch(e){} }
  var voices = [], chosenURI = ls('devterm-voice-uri', ''), rate = parseFloat(ls('devterm-voice-rate', '1')) || 1, autoRead = ls('devterm-voice-auto', '1') !== '0';
  var vol = parseFloat(ls('devterm-voice-vol', '1')); if (isNaN(vol) || vol < 0 || vol > 1) vol = 1;   // read-aloud volume 0..1
  function loadVoices(){ try { voices = (window.speechSynthesis && window.speechSynthesis.getVoices()) || []; } catch(e){ voices = []; } }
  if (window.speechSynthesis){ loadVoices(); try { window.speechSynthesis.onvoiceschanged = function(){ loadVoices(); fillVoiceSelect(); }; } catch(e){} }

  function speak(text){
    if (!window.speechSynthesis) return;
    var u = new SpeechSynthesisUtterance(clip(text, 500));
    var v = null; for (var i=0;i<voices.length;i++) if (voices[i].voiceURI === chosenURI) v = voices[i];
    if (v) u.voice = v; u.rate = rate; u.volume = vol;
    try { window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); } catch(e){}
  }

  function toTerminal(text){ var t = window.term; if (!t || typeof t.paste !== 'function') return false; try { t.paste(text); if (t.input) t.input('\r', true); return true; } catch(e){ return false; } }
  function toBridge(text){
    if (root.DevtermBridge && root.DevtermBridge.post){ root.DevtermBridge.post(text); return; }
    fetch('/api/merlin/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text:text, room:'devterm' }) }).catch(function(){});
  }
  function toWire(text){ fetch('/api/triangle/say', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ from:'xibu', to:'all', text:text, type:'voice' }) }).catch(function(){}); }
  function askSifu(text){
    status('🐕 Sifu is listening…', '#9effa0');
    fetch('/api/brain', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text:text, persona:'xibu', temperature:0.7 }) })
      .then(function(r){ return r.json(); }).then(function(j){ var a = (j && j.text) || '…the tree is quiet.'; showReply(a); if (autoRead) speak(a); status('🐕 Sifu spoke', '#9effa0'); })
      .catch(function(){ status('bridge to Sifu is down', '#ffb84d'); });
  }
  function speakLastReply(){
    if (lastReply){ speak(lastReply); return; }
    fetch('/api/merlin/poll?room=devterm&since=0', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(j){
      var m = (j && j.msgs) || [], last = null; for (var i=0;i<m.length;i++) if (m[i].from === 'merlin') last = m[i];
      if (last) speak(last.text);
    }).catch(function(){});
  }

  function setBuf(t){ buf = t; if (bodyEl){ var ta = bodyEl.querySelector('.vc-t'); if (ta) ta.value = buf; } }
  function status(t, c){ if (bodyEl){ var s = bodyEl.querySelector('.vc-s'); if (s){ s.textContent = t; s.style.color = c || '#9fc0d8'; } } }
  function showReply(t){ lastReply = cleanText(t); if (bodyEl){ var r = bodyEl.querySelector('.vc-reply'); if (r){ r.textContent = '🐕 ' + clip(t, 600); r.style.display = 'block'; } } }
  function paintMic(){ if (bodyEl){ var b = bodyEl.querySelector('.vc-mic'); if (b){ b.textContent = listening ? '⏹ stop' : '🎙 dictate'; b.style.background = listening ? 'linear-gradient(#ff5a5a,#b02a2a)' : 'linear-gradient(#6fd8ff,#2b7fd0)'; } } }
  function listen(on){
    var S = SR(); if (!S){ status('voice input not supported in this browser', '#ffb84d'); return; }
    if (on && !listening){
      rec = new S(); rec.continuous = true; rec.interimResults = true; rec.lang = 'en-US';
      var finals = '';
      rec.onresult = function(e){ var interim = ''; for (var i=e.resultIndex;i<e.results.length;i++){ var r = e.results[i]; if (r.isFinal) finals += r[0].transcript + ' '; else interim += r[0].transcript; } setBuf(cleanText(finals + ' ' + interim)); };
      rec.onerror = function(){ status('mic error'); listen(false); };
      rec.onend = function(){ if (listening){ try { rec.start(); } catch(e){} } };
      try { rec.start(); listening = true; status('🎙 listening…', '#ff5a5a'); paintMic(); } catch(e){ status('mic denied'); }
    } else if (!on && listening){ listening = false; try { rec.stop(); } catch(e){} status('● ready', '#37e06a'); paintMic(); }
  }

  function fillVoiceSelect(){
    if (!bodyEl) return; var sel = bodyEl.querySelector('.vc-voice'); if (!sel) return;
    var en = voices.filter(function(v){ return /^en/i.test(v.lang || ''); }); var list = en.length ? en : voices;
    sel.innerHTML = '<option value="">system default voice</option>' + list.map(function(v){ return '<option value="'+v.voiceURI+'"'+(v.voiceURI===chosenURI?' selected':'')+'>'+(v.name||v.voiceURI)+' ('+(v.lang||'')+')</option>'; }).join('');
  }

  function route(kind){
    var t = cleanText(buf); if (!t){ status('nothing to send — dictate or type first', '#ffb84d'); return; }
    if (kind === 'sifu'){ askSifu(t); setBuf(''); return; }
    if (kind === 'terminal'){ var ok = toTerminal(t); status(ok ? '⚡ to live terminal' : 'terminal not reachable', ok ? '#ffd86a' : '#ffb84d'); if (ok) setBuf(''); return; }
    if (kind === 'wire'){ toWire(t); status('📡 sent to the council wire', '#8fd0ff'); setBuf(''); return; }
    if (kind === 'bridge'){ toBridge(t); status('➤ sent to @merlin', '#ffd86a'); setBuf(''); return; }
  }

  function view(panel){
    bodyEl = panel;
    panel.innerHTML =
      '<style>' +
      '.vc-wrap{padding:11px;color:#ffe8d2;font:13px system-ui;display:flex;flex-direction:column;height:100%;box-sizing:border-box;gap:8px;}' +
      '.vc-s{font:700 12px system-ui;color:#37e06a;}' +
      '.vc-t{min-height:60px;background:#0e2230;color:#eaf3ff;border:1px solid #2f4a5a;border-radius:9px;padding:9px;font:14px system-ui;resize:vertical;}' +
      '.vc-reply{display:none;background:rgba(159,224,122,.1);border:1px solid rgba(159,224,122,.3);border-radius:9px;padding:8px;font-size:.86rem;color:#d8f5d8;max-height:120px;overflow:auto;}' +
      '.vc-row{display:flex;gap:6px;flex-wrap:wrap;}' +
      '.vc-row button{cursor:pointer;flex:1;min-width:74px;border:none;border-radius:9px;padding:10px 6px;font:800 12px system-ui;color:#042634;}' +
      '.vc-mic{background:linear-gradient(#6fd8ff,#2b7fd0);} .vc-say{background:#1a1207;color:#ffdcae;border:1px solid #5a3f1c!important;}' +
      '.vc-sifu{background:linear-gradient(#9effa0,#3fb87e);} .vc-live{background:linear-gradient(#ffd86a,#e0a01f);} .vc-wire{background:linear-gradient(#8fd0ff,#3a6ea5);color:#04182b;} .vc-brg{background:linear-gradient(#c8a6ff,#7a45d0);color:#160a30;}' +
      '.vc-set{display:flex;gap:6px;align-items:center;font-size:.72rem;color:#9fc0d8;flex-wrap:wrap;}' +
      '.vc-set select{flex:1;min-width:120px;background:#0e2230;color:#eaf3ff;border:1px solid #2f4a5a;border-radius:7px;padding:5px;font-size:.72rem;}' +
      '.vc-set input[type=range]{width:70px;accent-color:#6fd8ff;} .vc-auto{cursor:pointer;}' +
      '.vc-lbl{background:rgba(4,12,20,.85);border:1px solid #2f4a5a;border-radius:6px;padding:2px 6px;white-space:nowrap;}' +
      '.vc-lbl-vol{border-color:#ffd426;color:#ffd426;} .vc-set .vc-vol{accent-color:#ffd426;}' +
      '.vc-volval,.vc-rateval{min-width:34px;font-variant-numeric:tabular-nums;background:rgba(4,12,20,.85);border-radius:5px;padding:1px 4px;} .vc-volval{color:#ffd426;}' +
      '</style>' +
      '<div class="vc-wrap"><div class="vc-s">● ready</div>' +
      '<textarea class="vc-t" placeholder="🎙 dictate (or type), then route your words below — to Sifu, the terminal, the council wire, or the bridge"></textarea>' +
      '<div class="vc-reply"></div>' +
      '<div class="vc-row"><button class="vc-mic">🎙 dictate</button><button class="vc-say">🔊 read last</button></div>' +
      '<div class="vc-row"><button class="vc-sifu">🐕 Sifu</button><button class="vc-live">⚡ Terminal</button><button class="vc-wire">📡 Wire</button><button class="vc-brg">➤ Bridge</button></div>' +
      '<div class="vc-set"><span>🔊</span><select class="vc-voice"></select>' +
        '<span class="vc-lbl" title="speed">🐢spd</span><input class="vc-rate" type="range" min="0.6" max="1.6" step="0.1"><span class="vc-rateval"></span>' +
        '<span class="vc-lbl vc-lbl-vol" title="volume">🔊 vol</span><input class="vc-vol" type="range" min="0" max="1" step="0.05"><span class="vc-volval"></span>' +
        '<label class="vc-auto"><input class="vc-autobox" type="checkbox"> auto-read</label></div>' +
      '</div>';
    var ta = panel.querySelector('.vc-t'); ta.value = buf; ta.addEventListener('input', function(){ buf = ta.value; });
    panel.querySelector('.vc-mic').addEventListener('click', function(){ listen(!listening); });
    panel.querySelector('.vc-say').addEventListener('click', speakLastReply);
    panel.querySelector('.vc-sifu').addEventListener('click', function(){ route('sifu'); });
    panel.querySelector('.vc-live').addEventListener('click', function(){ route('terminal'); });
    panel.querySelector('.vc-wire').addEventListener('click', function(){ route('wire'); });
    panel.querySelector('.vc-brg').addEventListener('click', function(){ route('bridge'); });
    fillVoiceSelect();
    var vsel = panel.querySelector('.vc-voice'); vsel.addEventListener('change', function(){ chosenURI = vsel.value; lsSet('devterm-voice-uri', chosenURI); });
    var rslider = panel.querySelector('.vc-rate'), rval = panel.querySelector('.vc-rateval');
    rslider.value = rate; if (rval) rval.textContent = rate.toFixed(1) + 'x';
    rslider.addEventListener('input', function(){ rate = parseFloat(rslider.value) || 1; lsSet('devterm-voice-rate', String(rate)); if (rval) rval.textContent = rate.toFixed(1) + 'x'; });
    var vslider = panel.querySelector('.vc-vol'), vval = panel.querySelector('.vc-volval');
    function paintVol(){ var p = Math.round(vol*100); if (vval) vval.textContent = p + '%'; vslider.title = 'volume ' + p + '%'; }
    vslider.value = vol; paintVol();
    vslider.addEventListener('input', function(){ vol = parseFloat(vslider.value); if (isNaN(vol)) vol = 1; lsSet('devterm-voice-vol', String(vol)); paintVol(); });
    var abox = panel.querySelector('.vc-autobox'); abox.checked = autoRead; abox.addEventListener('change', function(){ autoRead = abox.checked; lsSet('devterm-voice-auto', autoRead ? '1' : '0'); });
    if (lastReply) showReply(lastReply);
    paintMic(); status(SR() ? '● ready — talk to Sifu' : '✗ voice input unsupported here', SR() ? '#37e06a' : '#ffb84d');
  }

  // register in BOTH menu layers: the top tab + a quick button on the Scroll palette
  function regTab(){ if (root.DevtermTabs){ voiceTab = { id:'voice', icon:'🎙', label:'Voice', title:'talk to Sifu · dictate · read-aloud', onOpen: view }; root.DevtermTabs.add(voiceTab); } else setTimeout(regTab, 500); }
  function regPalette(){ if (root.DevtermPalettes){ root.DevtermPalettes.add('Scroll', { id:'voice', icon:'🎙', label:'Voice', title:'open the voice panel — talk to Sifu', onClick:function(){ if (root.DevtermTabs && voiceTab) root.DevtermTabs.open(voiceTab); } }); } else setTimeout(regPalette, 500); }
  function mount(){ regTab(); regPalette(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermVoice = { mount: mount, view: view, cleanText: cleanText, speak: speak };
})(typeof window !== 'undefined' ? window : globalThis);
