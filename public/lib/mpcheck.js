/* mpcheck.js — the multiplayer consistency probe. "Consistency is always key for multiplayer": this
 * reads the live sync state (WS · join · peers + THEIR scape · environment · XR) and gives a plain
 * verdict so two clients (desktop + headset) can be compared and the exact divergence found. Answers
 * the three classic breakages: can't-see-each-other (peer count / scape mismatch), env-not-shared
 * (HDRI local-only), and reachability in VR. A floating 🔎 button opens the panel. Reusable on any
 * net.js scape. Injected/room UI only.
 *
 *   MPCheck.mount({ scape, wsOpen(), selfId(), peers(), env(), isPresenting(), toast })
 *
 * Pure helper summarize(state) is node-testable: `node mpcheck.js`.
 */
(function (root) {
  'use strict';

  // state = { wsOK, self, scape, peers:[{name,scene,visible}], env:{theme,custom,shared}, presenting }
  function summarize(state) {
    state = state || {};
    var peers = state.peers || [];
    var total = peers.length;
    var visible = peers.filter(function (p) { return p.visible; }).length;
    var elsewhere = peers.filter(function (p) { return p.scene && p.scene !== state.scape; })
      .map(function (p) { return (p.name || 'peer') + '→' + p.scene; });
    var env = state.env || {};
    var lines = [], verdict, ok = false;
    if (!state.wsOK) { verdict = '✗ WS not connected — no multiplayer at all'; }
    else if (!state.self) { verdict = '✗ connected but NOT joined (auth/token?) — you are not in the room'; }
    else if (total === 0) { verdict = '⚠ you are ALONE — no other client joined (the other device may not be connected or logged in)'; }
    else if (visible === 0) { verdict = '⚠ ' + total + ' peer(s) present but NONE in your scape «' + state.scape + '» — ' + (elsewhere.join(', ') || 'different scene') + ' (that is why you can\'t see them)'; }
    else { verdict = '✓ ' + visible + '/' + total + ' peer(s) visible in «' + state.scape + '»'; ok = true; }
    lines.push('WS: ' + (state.wsOK ? 'connected' : 'DOWN'));
    lines.push('joined: ' + (state.self ? ('yes (id ' + String(state.self).slice(0, 6) + ')') : 'NO'));
    lines.push('scape: ' + (state.scape || '?') + (state.presenting ? ' · in VR' : ' · desktop'));
    lines.push('peers: ' + visible + ' visible / ' + total + ' total' + (elsewhere.length ? ' · elsewhere: ' + elsewhere.join(', ') : ''));
    lines.push('environment: ' + (env.theme || '?') + (env.custom ? (env.shared ? ' · custom HDRI (shared)' : ' · custom HDRI (LOCAL ONLY — peers can\'t see it)') : ' · preset'));
    return { ok: ok, verdict: verdict, lines: lines, total: total, visible: visible };
  }

  if (typeof document === 'undefined') {
    var API0 = { summarize: summarize };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.ok(summarize({ wsOK: false }).verdict.indexOf('WS not connected') >= 0);
      assert.ok(summarize({ wsOK: true, self: null }).verdict.indexOf('NOT joined') >= 0);
      assert.ok(summarize({ wsOK: true, self: 'x', scape: 'roundtable', peers: [] }).verdict.indexOf('ALONE') >= 0);
      var mism = summarize({ wsOK: true, self: 'x', scape: 'roundtable', peers: [{ name: 'june', scene: 'dojo', visible: false }] });
      assert.ok(mism.verdict.indexOf('NONE in your scape') >= 0 && mism.verdict.indexOf('june→dojo') >= 0);
      var good = summarize({ wsOK: true, self: 'x', scape: 'roundtable', peers: [{ name: 'june', scene: 'roundtable', visible: true }], env: { theme: 'field', custom: true, shared: false } });
      assert.strictEqual(good.ok, true);
      assert.ok(good.lines.join('|').indexOf('LOCAL ONLY') >= 0);
      console.log('mpcheck self-test: 5/5 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var toast = opts.toast || function () {};
    var css = document.createElement('style');
    css.textContent = [
      '#mpc-btn{position:fixed;right:14px;top:92px;z-index:9;cursor:pointer;width:40px;height:40px;border-radius:10px;',
      '  background:rgba(8,14,26,.72);-webkit-backdrop-filter:blur(7px);backdrop-filter:blur(7px);border:1px solid rgba(111,216,255,.4);',
      '  color:#9fe6ff;font-size:18px;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 12px rgba(0,0,0,.5);}',
      '#mpc-p{position:fixed;right:14px;top:140px;z-index:47;display:none;width:min(92vw,320px);',
      '  background:rgba(8,14,26,.96);-webkit-backdrop-filter:blur(9px);backdrop-filter:blur(9px);border:1px solid rgba(111,216,255,.45);',
      '  border-radius:13px;padding:13px;font-family:system-ui,sans-serif;color:#eaf3ff;box-shadow:0 16px 46px rgba(0,0,0,.6);}',
      '#mpc-p.show{display:block;}',
      '#mpc-p h4{margin:0 0 8px;font-size:13px;color:#9fe6ff;letter-spacing:1px;display:flex;justify-content:space-between;}',
      '#mpc-p .vd{font-size:12px;font-weight:700;padding:8px;border-radius:8px;margin-bottom:8px;line-height:1.4;}',
      '#mpc-p .vd.ok{background:rgba(159,224,122,.14);color:#c8f5b0;border:1px solid rgba(159,224,122,.4);}',
      '#mpc-p .vd.bad{background:rgba(255,159,106,.12);color:#ffd0a8;border:1px solid rgba(255,159,106,.4);}',
      '#mpc-p .ln{font-size:12px;color:#bcd6ee;padding:3px 0;font-family:ui-monospace,Menlo,monospace;}',
      '#mpc-p .x{cursor:pointer;color:#8fa4c4;}',
      '#mpc-p .re{margin-top:9px;width:100%;cursor:pointer;border:1px solid rgba(111,216,255,.4);background:rgba(111,216,255,.12);color:#9fe6ff;border-radius:8px;padding:8px;font-size:12px;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'mpc-btn'; btn.className = 'scape-ui'; btn.textContent = '🔎'; btn.title = 'multiplayer consistency check';
    var p = document.createElement('div'); p.id = 'mpc-p'; p.className = 'scape-ui';
    p.innerHTML = '<h4>🔎 SYNC CHECK <span class="x">✕</span></h4><div id="mpc-vd" class="vd"></div><div id="mpc-body"></div><button class="re">↻ re-check</button>';
    document.body.appendChild(btn); document.body.appendChild(p);

    function gather() {
      var raw = { wsOK: false, self: null, scape: opts.scape || '', peers: [], env: {}, presenting: false };
      try { raw.wsOK = !!(opts.wsOpen && opts.wsOpen()); } catch (e) {}
      try { raw.self = opts.selfId && opts.selfId(); } catch (e) {}
      try { raw.presenting = !!(opts.isPresenting && opts.isPresenting()); } catch (e) {}
      try {
        var pm = (opts.peers && opts.peers()) || {};
        for (var k in pm) { var pe = pm[k]; raw.peers.push({ name: pe && pe.name, scene: pe && pe.scene, visible: !!(pe && pe.g && pe.g.visible) }); }
      } catch (e) {}
      try { raw.env = (opts.env && opts.env()) || {}; } catch (e) {}
      return summarize(raw);
    }
    function render() {
      var s = gather();
      var vd = p.querySelector('#mpc-vd'); vd.textContent = s.verdict; vd.className = 'vd ' + (s.ok ? 'ok' : 'bad');
      p.querySelector('#mpc-body').innerHTML = s.lines.map(function (l) { return '<div class="ln">' + l.replace(/[<>]/g, '') + '</div>'; }).join('');
    }
    btn.addEventListener('click', function () { p.classList.toggle('show'); if (p.classList.contains('show')) render(); });
    p.querySelector('.x').addEventListener('click', function () { p.classList.remove('show'); });
    p.querySelector('.re').addEventListener('click', render);

    return { open: function () { p.classList.add('show'); render(); }, render: render, snapshot: gather, summarize: summarize };
  }

  var API = { mount: mount, summarize: summarize };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.MPCheck = API;
})(typeof window !== 'undefined' ? window : globalThis);
