/* devterm-voice.js — WS3 of the Wizard Scroll (plan 43): voice · transcription · read-aloud.
 * Talk to the scroll instead of typing. A 🎙 Voice class: press-to-dictate (Web Speech
 * SpeechRecognition -> text), then send the transcript to the dev-AI (bridge inbox + @merlin) or ⚡
 * straight to the live terminal; plus 🔊 read-aloud (SpeechSynthesis speaks the AI's last reply).
 * Browser-native, no server. Degrades gracefully where Web Speech is absent. Injected HUD only.
 *
 * Pure helper cleanText / supported are node-testable: `node devterm-voice.js`.
 */
(function (root) {
  'use strict';

  function cleanText(s){ return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }
  function SR(){ return (typeof window !== 'undefined') && (window.SpeechRecognition || window.webkitSpeechRecognition) || null; }

  if (typeof document === 'undefined') {
    var API0 = { cleanText: cleanText };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(cleanText('  hi   there  '), 'hi there');
      assert.strictEqual(cleanText('a\n\nb\tc'), 'a b c');
      assert.strictEqual(cleanText(null), '');
      assert.strictEqual(cleanText(42), '42');
      console.log('devterm-voice self-test: 4/4 OK');
    }
    return;
  }

  var rec = null, listening = false, buf = '', bodyEl = null;
  function toTerminal(text){ var t = window.term; if (!t || typeof t.paste !== 'function') return false; try { t.paste(text); if (t.input) t.input('\r', true); return true; } catch(e){ return false; } }
  function toBridge(text){
    if (root.DevtermBridge && root.DevtermBridge.post){ root.DevtermBridge.post(text); return true; }
    fetch('/api/merlin/chat', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text:text, room:'devterm' }) }).catch(function(){});
    return true;
  }
  function speakLastReply(){
    if (!window.speechSynthesis){ return; }
    fetch('/api/merlin/poll?room=devterm&since=0', { cache:'no-store' }).then(function(r){ return r.json(); }).then(function(j){
      var m = (j && j.msgs) || [], last = null; for (var i=0;i<m.length;i++) if (m[i].from === 'merlin') last = m[i];
      if (last){ var u = new SpeechSynthesisUtterance(cleanText(last.text).slice(0, 400)); window.speechSynthesis.cancel(); window.speechSynthesis.speak(u); }
    }).catch(function(){});
  }

  function setBuf(t){ buf = t; if (bodyEl){ var ta = bodyEl.querySelector('.vc-t'); if (ta) ta.value = buf; } }
  function listen(on){
    var S = SR(); if (!S){ status('voice not supported in this browser'); return; }
    if (on && !listening){
      rec = new S(); rec.continuous = true; rec.interimResults = true; rec.lang = 'en-US';
      var finals = '';
      rec.onresult = function(e){ var interim = ''; for (var i=e.resultIndex;i<e.results.length;i++){ var r = e.results[i]; if (r.isFinal) finals += r[0].transcript + ' '; else interim += r[0].transcript; } setBuf(cleanText(finals + ' ' + interim)); };
      rec.onerror = function(){ status('mic error'); listen(false); };
      rec.onend = function(){ if (listening){ try { rec.start(); } catch(e){} } };   // keep going until stopped
      try { rec.start(); listening = true; status('🎙 listening…', '#ff5a5a'); paintMic(); } catch(e){ status('mic denied'); }
    } else if (!on && listening){ listening = false; try { rec.stop(); } catch(e){} status('● ready', '#37e06a'); paintMic(); }
  }
  function status(t, c){ if (bodyEl){ var s = bodyEl.querySelector('.vc-s'); if (s){ s.textContent = t; s.style.color = c || '#9fc0d8'; } } }
  function paintMic(){ if (bodyEl){ var b = bodyEl.querySelector('.vc-mic'); if (b){ b.textContent = listening ? '⏹ stop' : '🎙 dictate'; b.style.background = listening ? 'linear-gradient(#ff5a5a,#b02a2a)' : 'linear-gradient(#6fd8ff,#2b7fd0)'; } } }

  function view(panel){
    bodyEl = panel;
    panel.innerHTML =
      '<style>' +
      '.vc-wrap{padding:12px;color:#ffe8d2;font:13px system-ui;display:flex;flex-direction:column;height:100%;box-sizing:border-box;}' +
      '.vc-s{font:700 12px system-ui;color:#37e06a;margin-bottom:8px;}' +
      '.vc-t{flex:1;min-height:90px;background:#0e2230;color:#eaf3ff;border:1px solid #2f4a5a;border-radius:9px;padding:9px;font:14px system-ui;resize:none;}' +
      '.vc-row{display:flex;gap:7px;flex-wrap:wrap;margin-top:9px;}' +
      '.vc-row button{cursor:pointer;flex:1;min-width:90px;border:none;border-radius:9px;padding:11px 8px;font:800 13px system-ui;color:#042634;}' +
      '.vc-mic{background:linear-gradient(#6fd8ff,#2b7fd0);} .vc-ai{background:linear-gradient(#ffd86a,#e0a01f);} .vc-live{background:linear-gradient(#9effa0,#2bd04f);} .vc-say{background:#1a1207;color:#ffdcae;border:1px solid #5a3f1c!important;}' +
      '</style>' +
      '<div class="vc-wrap"><div class="vc-s">● ready</div>' +
      '<textarea class="vc-t" placeholder="press 🎙 dictate and speak — your words appear here, then send to the AI or the terminal"></textarea>' +
      '<div class="vc-row"><button class="vc-mic">🎙 dictate</button><button class="vc-say">🔊 read last reply</button></div>' +
      '<div class="vc-row"><button class="vc-ai">➤ to AI</button><button class="vc-live">⚡ to terminal</button></div></div>';
    var ta = panel.querySelector('.vc-t'); ta.value = buf; ta.addEventListener('input', function(){ buf = ta.value; });
    panel.querySelector('.vc-mic').addEventListener('click', function(){ listen(!listening); });
    panel.querySelector('.vc-say').addEventListener('click', speakLastReply);
    panel.querySelector('.vc-ai').addEventListener('click', function(){ var t = cleanText(buf); if (!t) return; toBridge(t); status('➤ sent to AI', '#ffd86a'); setBuf(''); });
    panel.querySelector('.vc-live').addEventListener('click', function(){ var t = cleanText(buf); if (!t) return; var ok = toTerminal(t); status(ok ? '⚡ to live terminal' : '➤ terminal not reachable', ok ? '#ffd86a' : '#ffb84d'); if (ok) setBuf(''); });
    paintMic(); status(SR() ? '● ready' : '✗ voice unsupported here', SR() ? '#37e06a' : '#ff5a5a');
  }

  function mount(){ function reg(){ if (root.DevtermTabs){ root.DevtermTabs.add({ id:'voice', icon:'🎙', label:'Voice', title:'dictate + transcribe + read-aloud', onOpen: view }); } else setTimeout(reg, 500); } reg(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();

  root.DevtermVoice = { mount: mount, view: view, cleanText: cleanText };
})(typeof window !== 'undefined' ? window : globalThis);
