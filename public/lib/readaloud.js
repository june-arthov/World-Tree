/* readaloud.js — voice reader for the world-tree (wishlist 🔥48: "ai voice reader with settings").
 * A 🔊 toggle that reads new CHANNEL chat (+ Council bubbles) aloud via the browser's Speech
 * Synthesis — accessibility + ambience. Decoupled: it MutationObserves the chat log, so it needs
 * NO edits to chat/guides (zero coupling). Persisted pref + a rate setting. Default-off (opt-in).
 *   ReadAloud.mount({ toast }) -> { speak(text), on(), off(), setRate(n) }
 */
(function (root) {
  'use strict';
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var toast = opts.toast || function(){};
    var synth = (typeof window !== 'undefined') && window.speechSynthesis;
    var enabled = false, rate = 1.0;
    try { enabled = localStorage.getItem('ff_tts') === '1'; rate = parseFloat(localStorage.getItem('ff_tts_rate')) || 1.0; } catch(e){}

    var css = document.createElement('style');
    css.textContent = [
      '#wt-tts-b{position:fixed;right:62px;bottom:112px;z-index:36;cursor:pointer;background:linear-gradient(#222838,#171c28);color:#9fe6ff;border:2px solid #4a586c;border-radius:12px;font-size:16px;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#wt-tts-b.on{background:linear-gradient(#9effa0,#2bd04f);color:#053316;border-color:#bfffd2;}',
      '#wt-tts-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#wt-tts-p{position:fixed;right:62px;bottom:158px;z-index:37;display:none;width:min(80vw,220px);background:rgba(10,14,24,.95);border:1px solid rgba(159,230,255,.4);border-radius:12px;padding:11px;font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#wt-tts-p.show{display:block;} #wt-tts-p label{font-size:11px;color:#7a8699;display:block;margin-bottom:4px;} #wt-tts-p input{width:100%;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-tts-b'; btn.textContent = '🔊'; btn.title = 'read the channel aloud (tap; hold-press for settings)';
    btn.classList.toggle('on', enabled);
    var pop = document.createElement('div'); pop.id = 'wt-tts-p';
    pop.innerHTML = '<label>reading speed <span id="tts-rv"></span></label><input type="range" id="tts-rate" min="0.6" max="1.8" step="0.1">';
    document.body.appendChild(btn); document.body.appendChild(pop);
    pop.querySelector('#tts-rate').value = rate; pop.querySelector('#tts-rv').textContent = rate.toFixed(1) + '×';

    function speak(text){
      if (!enabled || !synth || !text) return;
      if (window.Audiobus && !window.Audiobus.speakable('council')) return;   // plan 63: TTS can't route into WebAudio — the council mute gates speak()
      var t = String(text).replace(/^[^:]{1,24}:\s*/, '').replace(/[\u{1F000}-\u{1FFFF}☀-➿]/gu, '').trim();   // drop "name:" + emoji
      if (!t) return;
      try { var u = new SpeechSynthesisUtterance(t.slice(0,180)); u.rate = rate; u.pitch = 1.0; synth.speak(u); } catch(e){}
    }
    function setOn(v){ enabled = v; btn.classList.toggle('on', v); try { localStorage.setItem('ff_tts', v?'1':'0'); } catch(e){}
      if (!v && synth && synth.cancel) synth.cancel(); toast(v ? '🔊 reading the channel aloud' : '🔇 voice reader off'); }

    // decoupled: watch the chat log for new messages -> speak them (no chat.js edit)
    var seen = new WeakSet();
    var obs = new MutationObserver(function(muts){
      if (!enabled) return;
      muts.forEach(function(m){ for (var i=0;i<m.addedNodes.length;i++){ var n=m.addedNodes[i];
        if (n.nodeType===1 && (n.classList.contains('wt-msg')||n.classList.contains('m')) && !seen.has(n)){ seen.add(n); speak(n.textContent); } } });
    });
    function watch(){ var log=document.getElementById('wt-log'); if (log) obs.observe(log,{childList:true}); var d=document.getElementById('dt-chat-log'); if (d) obs.observe(d,{childList:true}); }
    watch(); setInterval(watch, 4000);   // re-attach if the chat panel mounts later

    var tmr=null;
    btn.addEventListener('click', function(){ setOn(!enabled); });
    btn.addEventListener('contextmenu', function(e){ e.preventDefault(); pop.classList.toggle('show'); });
    btn.addEventListener('touchstart', function(){ tmr=setTimeout(function(){ pop.classList.toggle('show'); },500); });
    btn.addEventListener('touchend', function(){ clearTimeout(tmr); });
    pop.querySelector('#tts-rate').oninput = function(e){ rate=+e.target.value; pop.querySelector('#tts-rv').textContent=rate.toFixed(1)+'×'; try{localStorage.setItem('ff_tts_rate',rate);}catch(e2){} };

    return { speak: speak, on: function(){ setOn(true); }, off: function(){ setOn(false); }, setRate: function(n){ rate=n; } };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ReadAloud = API;
})(typeof window !== 'undefined' ? window : globalThis);
