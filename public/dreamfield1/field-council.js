/* field-council.js — Plan 19 P2: in-room chat through /api/brain (council everywhere).
 * A small floating chat bar that sends text to /api/brain with the user's chosen persona,
 * then appends the reply as a crew message. Depends on field-crew.js WebSocket for send(),
 * and /api/brain for LLM responses.
 *
 *   FieldCouncil.mount({ send, persona, toast }) -> { dispose() }
 *
 * persona: council persona name (default 'xibu')
 * send:     the same transmit the crew WS uses
 * toast:    error / status messages
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.FieldCouncil = { mount: function () { return { dispose: function () {} }; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.FieldCouncil;
    return;
  }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  var PERSONAS = ['xibu','merlin','guardian','alethia','percy'];

  function mount(opts) {
    opts = opts || {};
    var persona = PERSONAS.indexOf(opts.persona) >= 0 ? opts.persona : 'xibu';
    var sendWS = opts.send, toast = opts.toast || function () {};

    // build the bar
    var bar = document.createElement('div');
    bar.id = 'fcouncil-bar';
    bar.style.cssText = 'position:fixed;bottom:100px;left:8px;right:8px;z-index:42;display:flex;gap:6px;align-items:center;background:rgba(8,12,20,.92);border:1px solid #2b3444;border-radius:12px;padding:6px 10px;box-shadow:0 8px 24px #000b;backdrop-filter:blur(8px);max-width:480px;margin:0 auto';

    // persona picker
    var sel = document.createElement('select');
    sel.style.cssText = 'width:80px;background:rgba(12,18,28,.9);border:1px solid #3a5060;border-radius:8px;color:#cfe6f2;font-size:12px;padding:6px 4px;cursor:pointer;min-height:44px';
    PERSONAS.forEach(function (p) { var o = document.createElement('option'); o.value = p; o.textContent = p; if (p === persona) o.selected = true; sel.appendChild(o); });

    var inp = document.createElement('input');
    inp.type = 'text'; inp.placeholder = 'ask the council…';
    inp.style.cssText = 'flex:1;background:rgba(12,18,28,.9);border:1px solid #3a5060;border-radius:8px;color:#e0eaf0;font-size:13px;padding:8px 12px;outline:none;min-height:44px';

    var btn = document.createElement('button');
    btn.textContent = '→';
    btn.style.cssText = 'min-width:44px;min-height:44px;background:rgba(40,100,140,.4);border:1px solid #4a7080;border-radius:8px;color:#cfe6f2;font-size:16px;cursor:pointer;font-weight:bold';

    bar.appendChild(sel); bar.appendChild(inp); bar.appendChild(btn);
    document.body.appendChild(bar);

    sel.onchange = function () { persona = sel.value; };
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') btn.click(); });

    var busy = false;
    btn.onclick = function () {
      var text = inp.value.trim(); if (!text || busy) return;
      busy = true; btn.textContent = '…'; inp.disabled = true;
      fetch('/api/brain', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ persona: persona, text: text, maxTokens: 200 })
      }).then(function (r) { return r.json(); }).then(function (data) {
        var reply = (data && (data.reply || data.text || data.answer)) || '(council is silent)';
        // append as crew message via WS
        if (sendWS) {
          try { sendWS({ type: 'room-say', text: '[' + persona + '] ' + reply }); } catch (e) {}
        }
        // 🤖 COPV2: when the council spoke as MERLIN, the reply flows through the co-pilot
        // mote (the speaking-is-light law) — my voice rides the wavecast lane on B3.
        if (persona === 'merlin' && root.Copilot && root.Copilot.speak) {
          try { root.Copilot.speak(reply.slice(0, 200), 3); } catch (e) {}
        }
        toast(reply.slice(0, 120));
        inp.value = '';
      }).catch(function () { toast('council unreachable'); })
      .finally(function () { busy = false; btn.textContent = '→'; inp.disabled = false; inp.focus(); });
    };

    setTimeout(function () { inp.focus(); }, 800);

    return {
      dispose: function () { try { bar.parentNode && bar.parentNode.removeChild(bar); } catch (e) {} }
    };
  }

  var API = { mount: mount, PERSONAS: PERSONAS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.FieldCouncil = API;
})(typeof window !== 'undefined' ? window : globalThis);
