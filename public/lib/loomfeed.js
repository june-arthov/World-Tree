/* loomfeed.js — THE GOLDEN THREAD: the Loom Feed, the glue organ of the weave (THE-WEAVE-CODEX).
 * A realtime "what's flowing" river — arrivals, doors opening, wishes answered, seeds gifted —
 * visible to everyone in the scape and replayed (SF3) to late joiners, so the social circuitry
 * (skills · time · attention · ideas · dreams) is SEEN, not just stored.
 *
 * L3 organ rules honored: one lib, one surface, ONE Loom resource (kind:'feedevt'). Events travel
 * as object-sync `add` with a RING of rotating ids (feedevt-<scape>-<slot>) so the kinded-store
 * keeps only the last RING slots per scape — replay gives joiners the recent river, disk never grows.
 *
 *   var feed = Loomfeed.mount({ scape, name, send, toast });
 *   feed.push(glyph, text)        // note + broadcast a deed ("🌱","Alethia's leaf answered by Mark")
 *   feed.local(glyph, text)       // note only on this screen (no broadcast)
 *   feed.onObject(m)              // wire as the Loom 'feedevt' subscriber
 *   feed.observePortal(m)         // optional: also subscribe to 'portal' adds -> "a door opened"
 *   feed.arrive()                 // announce my arrival on the river
 *   Loomfeed.note(glyph, text)    // global seam — ANY lib can drop a deed on the river
 *
 * Pure helpers ringId / fmtClock / trimText are node-testable: `node loomfeed.js`.
 */
(function (root) {
  'use strict';

  var RING = 12;   // recent-river depth per scape (also the SF3 replay depth)
  function ringId(scape, seq){ return 'feedevt-' + (scape || 'scape') + '-' + (Math.abs(seq|0) % RING); }
  function fmtClock(ts){ var d = new Date(+ts || 0); var h = d.getHours(), m = d.getMinutes(); return (h<10?'0':'')+h+':'+(m<10?'0':'')+m; }
  function trimText(s, n){ s = String(s == null ? '' : s); n = n || 90; return s.length > n ? s.slice(0, n-1) + '…' : s; }

  function mount(opts){
    opts = opts || {};
    var scape = opts.scape || 'scape';
    var myName = opts.name || 'a dreamer';
    var send = opts.send || function(){};
    var toast = opts.toast || function(){};
    if (typeof document === 'undefined') return null;

    var seq = Math.floor(Math.random()*RING), seen = {};   // random ring start avoids two-client slot collisions

    // ── the golden surface ──
    var css = document.createElement('style');
    css.textContent = [
      '#wt-feed-b{position:fixed;right:14px;top:96px;z-index:46;cursor:pointer;width:40px;height:40px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#3a2c10,#1c1408);border:2px solid #ffd86a;border-radius:50%;font-size:19px;',
        'box-shadow:0 0 18px rgba(255,216,106,.35),0 3px 0 #4a3a12;transition:transform .1s;}',
      '#wt-feed-b:active{transform:translateY(2px);}',
      '#wt-feed-b.pulse{animation:wtfpulse 1.2s ease-out;}',
      '@keyframes wtfpulse{0%{box-shadow:0 0 8px rgba(255,216,106,.4);}40%{box-shadow:0 0 34px rgba(255,216,106,.95);}100%{box-shadow:0 0 18px rgba(255,216,106,.35);}}',
      '#wt-feed{position:fixed;right:14px;top:144px;z-index:46;display:none;width:min(88vw,320px);max-height:52vh;overflow:auto;',
        'background:linear-gradient(180deg,rgba(24,18,6,.97),rgba(12,9,4,.97));border:1px solid rgba(255,216,106,.55);border-radius:16px;',
        'padding:12px;font-family:system-ui,sans-serif;color:#ffedc2;box-shadow:0 18px 54px rgba(0,0,0,.7),0 0 28px rgba(255,216,106,.12) inset;}',
      '#wt-feed.show{display:block;}',
      '#wt-feed h4{margin:0 0 8px;font-size:11px;letter-spacing:2px;color:#ffd86a;display:flex;justify-content:space-between;align-items:center;}',
      '#wt-feed h4 .x{cursor:pointer;color:#a8853f;font-size:14px;}',
      '#wt-feed .ev{display:flex;gap:8px;align-items:baseline;padding:7px 6px;border-bottom:1px solid rgba(255,216,106,.12);font-size:12.5px;line-height:1.45;animation:wtfin .4s ease-out;}',
      '@keyframes wtfin{from{opacity:0;transform:translateY(-5px);}to{opacity:1;transform:none;}}',
      '#wt-feed .ev .g{font-size:15px;flex:none;filter:drop-shadow(0 0 6px rgba(255,216,106,.6));}',
      '#wt-feed .ev .t{flex:1;color:#ffe9bd;}',
      '#wt-feed .ev .c{flex:none;font-family:ui-monospace,Menlo,monospace;font-size:9.5px;color:#a8853f;}',
      '#wt-feed .empty{padding:14px 6px;font-size:12px;color:#a8853f;font-style:italic;text-align:center;}'
    ].join('');
    document.head.appendChild(css);
    var btn = document.createElement('div'); btn.id = 'wt-feed-b'; btn.textContent = '🌟'; btn.title = 'the Loom Feed — what flows through the weave';
    var panel = document.createElement('div'); panel.id = 'wt-feed';
    panel.innerHTML = '<h4>🌟 THE GOLDEN THREAD <span id="wt-feed-n"></span><span class="x" title="close">✕</span></h4><div class="empty">the weave is quiet — deeds will flow here.</div>';
    document.body.appendChild(btn); document.body.appendChild(panel);
    btn.addEventListener('click', function(){ panel.classList.toggle('show'); });
    panel.querySelector('.x').addEventListener('click', function(){ panel.classList.remove('show'); });

    // DE5 (plan 40) — the TORUS COUNTER: every deed is a turn of the weave; a milestone marks each 10.
    var turns = 0;
    function updateHeader(){ var n = document.getElementById('wt-feed-n'); if (n) n.textContent = turns ? ('🌀 ×' + turns + ' ') : ''; }
    function bumpTurns(){ turns++; updateHeader(); if (turns % 10 === 0) render('🌀', 'the weave has turned ×' + turns + ' — the torus circulates'); }

    function render(g, text, ts){
      var empty = panel.querySelector('.empty'); if (empty) empty.remove();
      var d = document.createElement('div'); d.className = 'ev';
      var gs = document.createElement('span'); gs.className='g'; gs.textContent = g || '✨';
      var tx = document.createElement('span'); tx.className='t'; tx.textContent = trimText(text);
      var ck = document.createElement('span'); ck.className='c'; ck.textContent = fmtClock(ts || Date.now());
      d.appendChild(gs); d.appendChild(tx); d.appendChild(ck);
      panel.insertBefore(d, panel.children[1] || null);            // newest under the title
      while (panel.children.length > RING + 1) panel.removeChild(panel.lastChild);
      btn.classList.remove('pulse'); void btn.offsetWidth; btn.classList.add('pulse');   // golden pulse on every deed
      if (root.Chime && root.Chime.tone) try { root.Chime.tone(1320, 0, 0.05, 'sine', 0.04); } catch(e){}
    }

    function local(g, text, ts){ render(g, text, ts); bumpTurns(); }
    function push(g, text){
      var ts = Date.now(); render(g, text, ts); bumpTurns();
      var od = { kind:'feedevt', id: ringId(scape, ++seq), scape: scape, g: g || '✨', t: trimText(text), by: myName, ts: ts };
      seen[od.id + ':' + ts] = 1;
      try { send('add', od); } catch(e){}
    }
    // inbound river (Loom 'feedevt' subscriber) — replay + live; skip my own echoes
    function onObject(m){
      var od = m && m.objectData; if (!od || od.kind !== 'feedevt') return false;
      if (od.scape && od.scape !== scape) return true;             // another world's river
      var key = od.id + ':' + od.ts; if (seen[key]) return true; seen[key] = 1;
      render(od.g, od.t, od.ts); bumpTurns();
      return true;
    }
    // free instrumentation via the Loom: portal adds become "a door opened" deeds
    function observePortal(m){
      var od = m && m.objectData; if (!od || od.kind !== 'portal' || m.action !== 'add') return false;
      if (od.scape && od.scape !== scape) return false;
      var label = (od.dest && od.dest.label) || 'a world';
      local('🚪', (od.by || 'a dreamer') + ' opened a door to ' + label);
      return false;                                                 // never claim it — portals still route
    }
    function arrive(){ push('🌀', myName + ' stepped into the ' + scape); }

    var api = { push: push, local: local, onObject: onObject, observePortal: observePortal, arrive: arrive, el: panel, btn: btn };
    root.Loomfeed._one = api;                                       // the global seam target
    return api;
  }

  function note(g, text){ if (API._one) API._one.push(g, text); }   // any lib drops a deed on the river
  var API = { mount: mount, note: note, ringId: ringId, fmtClock: fmtClock, trimText: trimText, _one: null };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Loomfeed = API;

  // ── self-test (node): `node loomfeed.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    assert.strictEqual(ringId('roundtable', 0), 'feedevt-roundtable-0');
    assert.strictEqual(ringId('roundtable', 12), 'feedevt-roundtable-0');   // ring wraps at RING
    assert.strictEqual(ringId('x', 25), 'feedevt-x-1');
    assert.strictEqual(ringId(null, 3), 'feedevt-scape-3');                  // default scape
    assert.strictEqual(fmtClock(0).length, 5);                               // HH:MM
    assert.strictEqual(trimText('abc', 90), 'abc');
    assert.strictEqual(trimText(new Array(200).join('x'), 20).length, 20);   // trimmed + ellipsis
    assert.strictEqual(trimText(null), '');
    assert.strictEqual(mount({}), null);                                     // headless -> null
    console.log('loomfeed self-test: 9/9 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
