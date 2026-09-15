/* scapecheck.js — the scape self-test channel (wishlist #24).
 * "Auto check hand ctrls work in every scene" + an auto players/stability channel.
 * One include + one ScapeCheck.mount(opts) per surface; it does the rest:
 *   - auto-detects VR entry (isPresenting false→true) → checks both hand controllers
 *     report input sources, toasts 🖐 L✓ R✓ (or names the missing side).
 *   - runs its own rAF fps counter (doesn't touch the host loop).
 *   - polls a stability sample every 3s: ws open? peers stable? fps healthy? →
 *     a compact 🩺 readout chip + console line; flags drops.
 * Pure helpers (controllers/health) are node-testable; run `node scapecheck.js` to self-test.
 */
(function (root) {
  'use strict';

  // ── pure helpers (testable, no DOM/THREE) ──
  // classify an array of XR input sources (handedness + has-gamepad + has-hand)
  function controllers(sources){
    var r = { count: 0, left: false, right: false, hands: 0, gamepads: 0 };
    if (!sources) return r;
    for (var i = 0; i < sources.length; i++){
      var s = sources[i]; r.count++;
      if (s.handedness === 'left') r.left = true;
      if (s.handedness === 'right') r.right = true;
      if (s.hand) r.hands++;
      if (s.gamepad) r.gamepads++;
    }
    return r;
  }
  // roll up a stability sample into {ok, parts, line}
  function health(s){
    s = s || {};
    var fps = s.fps || 0, peers = s.peers || 0, wsOpen = !!s.wsOpen, presenting = !!s.presenting;
    var fpsOk = fps >= 24 || fps === 0;        // 0 = not measured yet (don't flag)
    var ok = wsOpen && fpsOk;
    var parts = [];
    parts.push(wsOpen ? '🔗ok' : '🔗down');
    parts.push('👥' + peers);
    if (fps) parts.push(Math.round(fps) + 'fps' + (fpsOk ? '' : '⚠'));
    if (presenting) parts.push('🥽');
    return { ok: ok, parts: parts, line: parts.join(' · ') };
  }
  // roll up renderer.info into a perf/visual scorecard (adopted from threejs-game-skills QA:
  // a live perf snapshot + a "blank/placeholder scene" signal — presenting but nothing drawn).
  function scorecard(info, presenting){
    info = info || {}; var r = info.render || {}, m = info.memory || {};
    var calls = r.calls || 0, tris = r.triangles || 0, geos = m.geometries || 0, texs = m.textures || 0;
    function k(nv){ return nv >= 1000 ? (Math.round(nv / 100) / 10) + 'k' : '' + nv; }
    return { calls: calls, tris: tris, geos: geos, texs: texs,
      blank: !!presenting && tris === 0,          // in VR/loaded but zero triangles = blank/placeholder
      heavy: calls > 800,                          // runaway draw calls (perf budget signal)
      line: '△' + k(tris) + ' ▦' + calls };
  }

  // summarize a controllers() report as a short toast string
  function handLine(c){
    if (!c || !c.count) return '🖐 no controllers — move/look only';
    var L = c.left ? 'L✓' : 'L✗', R = c.right ? 'R✓' : 'R✗';
    var extra = c.hands ? (' · ' + c.hands + ' hand-track') : '';
    return '🖐 ' + L + ' ' + R + extra;
  }

  // ── browser mount ──
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var isPresenting = opts.isPresenting || function(){ return false; };
    var getSession   = opts.getSession   || function(){ return null; };
    var wsOpen       = opts.wsOpen       || function(){ return false; };
    var peerCount    = opts.peerCount    || function(){ return 0; };
    var toast        = opts.toast        || function(m){ try { console.log('[scapecheck]', m); } catch(e){} };
    var getInfo      = opts.getInfo      || null;   // optional: () => renderer.info  (enables the scorecard)
    var label        = opts.label        || 'scape';

    // chip
    var chip = document.createElement('div');
    chip.id = 'scapecheck-chip';
    chip.style.cssText = 'position:fixed;right:14px;bottom:62px;z-index:30;font:11px/1.4 ui-monospace,Menlo,monospace;' +
      'background:rgba(8,14,26,.7);border:1px solid rgba(111,216,255,.3);border-radius:9px;padding:5px 9px;color:#9fe6ff;' +
      'cursor:pointer;white-space:nowrap;';   // tap -> Dr-XR diagnostics panel (wishlist)
    chip.textContent = '🩺 ' + label + ' …';
    chip.title = 'tap for diagnostics';
    var detail = document.createElement('div');
    detail.style.cssText = 'position:fixed;right:14px;bottom:92px;z-index:31;display:none;width:min(82vw,230px);' +
      'background:rgba(8,14,26,.95);border:1px solid rgba(111,216,255,.4);border-radius:11px;padding:10px 12px;' +
      'font:11px/1.6 ui-monospace,Menlo,monospace;color:#cfe9ff;box-shadow:0 12px 40px rgba(0,0,0,.6);';
    function place(){ if (document.body){ if (!chip.parentNode) document.body.appendChild(chip); if (!detail.parentNode) document.body.appendChild(detail); } }
    if (document.body) place(); else document.addEventListener('DOMContentLoaded', place);
    chip.addEventListener('click', function(){ detail.style.display = detail.style.display === 'none' ? 'block' : 'none'; renderDetail(); });
    // RTT signal — ping /api/health, keep a rolling min/last (the "signal" indicator)
    var rtt = 0, fpsMin = 999, lastReport = 0;
    function pingRtt(){ var t0 = (performance&&performance.now)?performance.now():Date.now();
      fetch('/api/health',{cache:'no-store'}).then(function(r){ return r.ok?r.json():null; }).then(function(){ rtt = Math.round(((performance&&performance.now)?performance.now():Date.now()) - t0); }).catch(function(){ rtt = -1; }); }
    pingRtt(); setInterval(pingRtt, 5000);
    function bars(v, good, bad){ var n = v<0?0:Math.max(1,Math.min(5,Math.round(5*(1-(v-good)/(bad-good))))); return '▮'.repeat(n) + '▯'.repeat(5-n); }
    function renderDetail(){
      if (detail.style.display === 'none') return;
      if (fps && fps < fpsMin) fpsMin = fps;
      var caps = handReport && handReport.caps;
      detail.innerHTML = '<div style="color:#9fe6ff;letter-spacing:1px;margin-bottom:4px">🩺 DIAGNOSTICS · ' + label + '</div>' +
        'fps   ' + Math.round(fps) + ' (min ' + Math.round(fpsMin) + ')<br>' +
        'signal ' + (rtt<0?'down':rtt+'ms') + ' ' + bars(rtt<0?999:rtt, 40, 400) + '<br>' +
        'link  ' + (wsOpen()?'🔗 ok':'🔗 down') + '<br>' +
        'peers ' + peerCount() + ' here<br>' +
        'hands ' + (caps ? (caps.handTracking?'🖐 finger-tracking':'🎮 controllers') : (isPresenting()?'…':'—')) + '<br>' +
        'mode  ' + (isPresenting()?'🥽 VR':(caps?'':'flat')) +
        (lastSc ? ('<br>draws ' + lastSc.calls + (lastSc.heavy?' ⚠':'') + '<br>tris  ' + lastSc.tris + (lastSc.blank?' ⚠blank':'') + '<br>tex   ' + lastSc.texs + ' · geo ' + lastSc.geos) : '');
    }

    // own fps counter (independent of host loop) + per-window PEAK of renderer.info.
    // Peak (not instantaneous) because scapes with a post-processing composer leave
    // renderer.info.render reflecting the final fullscreen pass (~1 triangle) — the peak across
    // the window captures the real scene pass instead.
    var frames = 0, fps = 0, last = (typeof performance !== 'undefined' && performance.now) ? performance.now() : 0;
    var peakTris = 0, peakCalls = 0, lastSc = null;
    function rafTick(now){
      frames++;
      if (now - last >= 1000){ fps = frames * 1000 / (now - last); frames = 0; last = now; }
      if (getInfo){ try { var ri = getInfo(); if (ri && ri.render){ if (ri.render.triangles > peakTris) peakTris = ri.render.triangles; if (ri.render.calls > peakCalls) peakCalls = ri.render.calls; } } catch(e){} }
      if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(rafTick);
    }
    if (typeof requestAnimationFrame !== 'undefined') requestAnimationFrame(rafTick);

    // auto hand-check on VR entry (debounced — wait a beat for sources to populate)
    var wasPresenting = false, handReport = null;
    function checkHands(){
      var s = getSession(); if (!s) return;
      setTimeout(function(){
        var c = controllers(s.inputSources);
        handReport = c;
        // SL2: deeper capability report when handtest.js is present (controller vs finger-tracking)
        if (root.HandTest){ try { var caps = root.HandTest.capabilities(s.inputSources); handReport.caps = caps; toast(root.HandTest.summary(caps)); return; } catch(e){} }
        toast(handLine(c));
      }, 700);
    }

    var lastMode = null;
    function inputMode(){   // 'hand' | 'controller' | 'none' — what's in hand RIGHT NOW
      var s = getSession(); if (!s || !s.inputSources) return 'none';
      var hand = false, ctrl = false;
      for (var i = 0; i < s.inputSources.length; i++){ if (s.inputSources[i].hand) hand = true; else if (s.inputSources[i].gamepad) ctrl = true; }
      return hand ? 'hand' : (ctrl ? 'controller' : 'none');
    }
    function report(){
      var now = Date.now();
      if (now - lastReport < 60000) return;   // throttle: one sample/min to Percy's eyes
      lastReport = now;
      var scape = 'scape';
      try { scape = (window.location.pathname || '/').split('/').filter(Boolean)[0] || 'scape'; } catch(e){}
      try {
        fetch('/api/scapecheck/report', { method: 'POST', headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ scape: scape, fps: Math.round(fps), peers: peerCount(), wsOpen: wsOpen(), blank: !!(lastSc && lastSc.blank) }) });
      } catch(e){}
    }
    function sample(){
      var pres = isPresenting();
      if (pres && !wasPresenting){ checkHands(); lastMode = null; }   // <- auto-check on every VR entry
      wasPresenting = pres;
      if (pres){   // continuous auto-check: catch handtracking <-> controllers switches mid-session
        var mode = inputMode();
        if (mode !== 'none' && mode !== lastMode){
          if (lastMode !== null) toast(mode === 'hand' ? '🖐 switched to hand-tracking' : '🎮 switched to controllers');
          lastMode = mode; checkHands();
        }
      }
      var h = health({ fps: fps, peers: peerCount(), wsOpen: wsOpen(), presenting: pres });
      var handTxt = handReport ? (' · ' + handLine(handReport)) : '';
      var sc = getInfo ? scorecard({ render: { calls: peakCalls, triangles: peakTris }, memory: (getInfo().memory || {}) }, pres) : null;
      lastSc = sc; peakTris = 0; peakCalls = 0;                 // reset the peak for the next window
      var scTxt = sc ? (' · ' + sc.line + (sc.blank ? '⚠blank' : (sc.heavy ? '⚠draws' : ''))) : '';
      chip.textContent = '🩺 ' + label + ' ' + h.line + scTxt + handTxt;
      chip.style.borderColor = (h.ok && !(sc && (sc.blank || sc.heavy))) ? 'rgba(111,216,255,.3)' : 'rgba(255,90,133,.6)';
      if (sc && sc.blank) { try { console.warn('[scapecheck] scene renders 0 triangles while presenting — blank/placeholder?'); } catch(e){} }
      renderDetail();
      if (!h.ok) { try { console.warn('[scapecheck] unstable:', h.line); } catch(e){} }
      report();
      return h;
    }
    sample();
    var iv = setInterval(sample, 3000);
    return { sample: sample, checkHands: checkHands, stop: function(){ clearInterval(iv); }, chip: chip };
  }

  var API = { controllers: controllers, health: health, handLine: handLine, scorecard: scorecard, mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.ScapeCheck = API;

  // ── self-test (node only): `node scapecheck.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert'), n = 0, ok = function(c){ var r = controllers(c); n++; return r; };
    var a = controllers([{handedness:'left',gamepad:{}},{handedness:'right',hand:{}}]);
    assert.strictEqual(a.count, 2); assert.ok(a.left && a.right); assert.strictEqual(a.hands, 1); assert.strictEqual(a.gamepads, 1);
    assert.strictEqual(controllers([]).count, 0);
    assert.ok(health({wsOpen:true, fps:60, peers:2}).ok);
    assert.ok(!health({wsOpen:false, fps:60}).ok);
    assert.ok(!health({wsOpen:true, fps:10}).ok);          // low fps flags
    assert.ok(health({wsOpen:true, fps:0}).ok);            // unmeasured fps doesn't flag
    assert.match(handLine(a), /L✓ R✓/);
    assert.match(handLine(controllers([])), /no controllers/);
    assert.match(handLine(controllers([{handedness:'left'}])), /L✓ R✗/);
    // scorecard: perf snapshot + blank/heavy signals
    var sc = scorecard({ render:{ calls:48, triangles:12000 }, memory:{ geometries:10, textures:5 } }, false);
    assert.strictEqual(sc.calls, 48); assert.strictEqual(sc.tris, 12000); assert.strictEqual(sc.line, '△12k ▦48');
    assert.strictEqual(sc.blank, false); assert.strictEqual(sc.heavy, false);
    assert.strictEqual(scorecard({ render:{ calls:0, triangles:0 } }, true).blank, true);   // presenting + 0 tris = blank
    assert.strictEqual(scorecard({ render:{ calls:900, triangles:5 } }, false).heavy, true); // runaway draws
    assert.strictEqual(scorecard({}).line, '△0 ▦0');
    console.log('scapecheck self-test: 14/14 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
