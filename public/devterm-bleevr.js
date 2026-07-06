/* devterm-bleevr.js — a small BLEEVR status module injected into the /devterm/ ttyd page.
 * Orange "B" button top-right; click → panel with the four live bridge indicators
 * (docker-blender · MCP relay · desktop · merlin-inbox) + quick actions. Polls
 * /api/bleevr/bridge-status (cached server-side). Self-contained; safe to inject anywhere.
 *
 * Pure helper statusColor(overall) is node-testable: `node devterm-bleevr.js`.
 */
(function (root) {
  'use strict';

  function statusColor(overall) {
    return overall === 'PASS' ? '#37e06a' : overall === 'WARN' ? '#ffb84d' : overall === 'FAIL' ? '#ff5a5a' : '#8a8f98';
  }
  function dotColor(c) { return c && c.ok ? '#37e06a' : (c && c.warnOnly ? '#ffb84d' : '#ff5a5a'); }

  if (typeof document === 'undefined') {
    var API0 = { statusColor: statusColor, dotColor: dotColor };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(statusColor('PASS'), '#37e06a');
      assert.strictEqual(statusColor('WARN'), '#ffb84d');
      assert.strictEqual(statusColor('FAIL'), '#ff5a5a');
      assert.strictEqual(statusColor('probing'), '#8a8f98');
      assert.strictEqual(dotColor({ ok: true }), '#37e06a');
      assert.strictEqual(dotColor({ ok: false, warnOnly: true }), '#ffb84d');
      assert.strictEqual(dotColor({ ok: false }), '#ff5a5a');
      console.log('devterm-bleevr self-test: 7/7 OK');
    }
    return;
  }

  function mount() {
    if (document.getElementById('bleevr-b')) return;
    var css = document.createElement('style');
    css.textContent = [
      '#bleevr-b{position:fixed;top:8px;right:8px;z-index:999999;cursor:pointer;width:34px;height:34px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#3a2410,#241608);border:2px solid #ff9a3c;border-radius:9px;color:#ffcf9a;font:900 16px system-ui;box-shadow:0 0 12px rgba(255,154,60,.35);}',
      '#bleevr-b:active{transform:translateY(1px);}',
      '@keyframes bleevrBeat{0%,100%{box-shadow:0 0 10px rgba(55,224,106,.35);}50%{box-shadow:0 0 22px rgba(55,224,106,.95);}}',
      '#bleevr-b.alive{border-color:#37e06a;animation:bleevrBeat 1.5s ease-in-out infinite;}',
      '#bleevr-b .d{position:absolute;top:-3px;right:-3px;width:11px;height:11px;border-radius:50%;border:2px solid #241608;background:#8a8f98;}',
      '#bleevr-p{position:fixed;top:48px;right:8px;z-index:999998;display:none;width:min(92vw,320px);',
        'background:rgba(14,9,4,.98);border:1px solid #ff9a3c;border-radius:12px;padding:12px;color:#ffe8d2;',
        'font-family:system-ui,sans-serif;box-shadow:0 16px 44px rgba(0,0,0,.75);}',
      '#bleevr-p.show{display:block;}',
      '#bleevr-p h4{margin:0 0 8px;font-size:12px;letter-spacing:1px;color:#ff9a3c;display:flex;justify-content:space-between;align-items:center;}',
      '#bleevr-p h4 .x{cursor:pointer;color:#c89060;}',
      '#bleevr-p .ind{display:flex;align-items:center;gap:8px;font-size:12px;margin:5px 0;color:#ffdcbb;}',
      '#bleevr-p .ind .dot{width:9px;height:9px;border-radius:50%;flex:0 0 auto;box-shadow:0 0 6px currentColor;}',
      '#bleevr-p .ind .lbl{font-weight:700;} #bleevr-p .ind .det{color:#c89060;font-size:11px;}',
      '#bleevr-stream{margin-top:9px;border-top:1px solid #4a2f14;padding-top:9px;font-size:11px;color:#ffdcbb;}',
      '#bleevr-stream .hd{color:#ff9a3c;font-weight:800;letter-spacing:.5px;margin-bottom:4px;display:flex;align-items:center;gap:6px;}',
      '#bleevr-stream .hd .pulse{width:7px;height:7px;border-radius:50%;background:#5a6472;}',
      '#bleevr-stream.flowing .hd .pulse{background:#37e06a;animation:bleevrBeat 1s ease-in-out infinite;}',
      '#bleevr-stream .kv{display:flex;justify-content:space-between;gap:8px;margin:2px 0;}',
      '#bleevr-stream .kv .k{color:#c89060;} #bleevr-stream .kv .v{color:#ffe8d2;font-weight:700;text-align:right;word-break:break-word;}',
      '#bleevr-stream .bar{height:5px;border-radius:3px;background:#3a2410;overflow:hidden;margin-top:3px;}',
      '#bleevr-stream .bar i{display:block;height:100%;background:linear-gradient(90deg,#ff9a3c,#37e06a);width:0;transition:width .4s;}',
      '#bleevr-p .acts{margin-top:10px;border-top:1px solid #4a2f14;padding-top:9px;display:flex;flex-direction:column;gap:6px;}',
      '#bleevr-p .acts a,#bleevr-p .acts button{cursor:pointer;text-decoration:none;font:700 11px system-ui;color:#241000;background:linear-gradient(#ff9a3c,#c86a1e);border:none;border-radius:7px;padding:6px 9px;text-align:center;}',
      '#bleevr-p .acts button.ok{background:linear-gradient(#37e06a,#1e9e48);}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'bleevr-b'; btn.title = 'BLEEVR bridge status'; btn.innerHTML = 'B<span class="d" id="bleevr-d"></span>';
    var pop = document.createElement('div'); pop.id = 'bleevr-p';
    pop.innerHTML = '<h4>◆ BLEEVR BRIDGE <span class="x" title="close">✕</span></h4><div id="bleevr-inds">probing…</div>' +
      '<div id="bleevr-stream"><div class="hd"><span class="pulse"></span>PROJECT DATA STREAM · Blender ⇄ blenderz</div><div id="bleevr-stream-body">…</div></div>' +
      '<div class="acts">' +
      '<a href="/blenderz/" target="_blank">▸ open BLEEVR nerve center</a>' +
      '<button id="bleevr-cp">⧉ copy desktop connect (wss + token)</button>' +
      '<button id="bleevr-reset">⟲ reset HUD layout</button>' +
      '</div>';
    document.body.appendChild(btn); document.body.appendChild(pop);

    var dot = document.getElementById('bleevr-d'), inds = document.getElementById('bleevr-inds');
    btn.addEventListener('click', function () { pop.classList.toggle('show'); if (pop.classList.contains('show')) poll(); });
    pop.querySelector('.x').addEventListener('click', function () { pop.classList.remove('show'); });

    var SNIP = 'wss://' + location.host + '/api/bleevr/mcp-ws  —  identify: {"type":"identify","client":"bleevr-desktop","token":"<BLEEVR_TOKEN>"}';
    document.getElementById('bleevr-cp').addEventListener('click', function () {
      var b = this;
      function done() { var o = b.textContent; b.textContent = '✓ copied'; b.classList.add('ok'); setTimeout(function () { b.textContent = o; b.classList.remove('ok'); }, 1400); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(SNIP).then(done, done); else done();
    });

    function esc(s) { return String(s == null ? '' : s).replace(/[<>&]/g, ''); }
    function render(st) {
      dot.style.background = statusColor(st.overall);
      // glance-layer: pulse the button green when the desktop AI is actually beating; tooltip carries the detail
      var checks = st.checks || [];
      var hb = null, desk = null;
      checks.forEach(function (c) { if (c.key === 'ai-heartbeat') hb = c; if (c.key === 'bleevr-desktop') desk = c; });
      if (hb && hb.ok) btn.classList.add('alive'); else btn.classList.remove('alive');
      btn.title = 'BLEEVR bridge: ' + st.overall +
        (desk ? ' · desktop ' + (desk.ok ? 'connected' : 'offline') : '') +
        (hb ? ' · AI ' + hb.detail : '');
      if (!checks.length) { inds.textContent = st.overall === 'probing' ? 'probing…' : 'no data'; return; }
      inds.innerHTML = st.checks.map(function (c) {
        return '<div class="ind"><span class="dot" style="color:' + dotColor(c) + ';background:' + dotColor(c) + '"></span>' +
          '<span><span class="lbl">' + esc(c.label) + '</span><br><span class="det">' + esc(c.detail) + '</span></span></div>';
      }).join('');
    }
    function poll() {
      fetch('/api/bleevr/bridge-status', { cache: 'no-store' })
        .then(function (r) { return r.json(); }).then(render)
        .catch(function () { dot.style.background = '#ff5a5a'; inds.textContent = 'status endpoint unreachable'; });
    }
    var streamBox = document.getElementById('bleevr-stream'), streamBody = document.getElementById('bleevr-stream-body');
    function fmtUp(s) { s = s || 0; if (s < 90) return s + 's'; if (s < 5400) return Math.round(s / 60) + 'm'; return Math.round(s / 3600) + 'h'; }
    function renderStream(s) {
      if (!streamBody) return;
      var flowing = (s.cmdRate || 0) > 0.1 && s.desktop;
      streamBox.classList.toggle('flowing', !!flowing);
      var barPct = Math.max(0, Math.min(100, (s.cmdRate || 0) * 8));   // ~12/s fills the bar
      streamBody.innerHTML =
        '<div class="kv"><span class="k">scene (.blend)</span><span class="v">' + esc(s.scene || '(none)') + '</span></div>' +
        '<div class="kv"><span class="k">flow</span><span class="v">' + (s.desktop ? ((s.cmdRate || 0) + ' cmd/s') : 'desktop offline') + '</span></div>' +
        '<div class="bar"><i style="width:' + barPct + '%"></i></div>' +
        '<div class="kv"><span class="k">total commands</span><span class="v">' + (s.totalCommands || 0).toLocaleString() + '</span></div>' +
        '<div class="kv"><span class="k">clients · relay</span><span class="v">' + (s.clients || 0) + ' · ' + (s.online ? 'up' : 'down') + ' · up ' + fmtUp(s.uptime) + '</span></div>';
    }
    function pollStream() {
      fetch('/api/bleevr/stream', { cache: 'no-store' }).then(function (r) { return r.json(); }).then(renderStream)
        .catch(function () { if (streamBody) streamBody.textContent = 'stream unreachable'; });
    }
    poll(); pollStream();
    setInterval(poll, 10000);
    setInterval(function () { if (pop.classList.contains('show')) pollStream(); }, 4000);

    // grabbable / resizable / collapsible modules + floating AI heads in the frame layer
    var dragrefs = [];
    function loadScript(src, cb) { var s = document.createElement('script'); s.src = src; s.onload = cb; s.onerror = cb; document.head.appendChild(s); }
    loadScript('/farmforge/lib/draggable.js?v=2', function () {
      if (root.Draggable) {
        dragrefs.push(root.Draggable.make(btn, { key: 'devterm-b' }));
        dragrefs.push(root.Draggable.make(pop, { key: 'devterm-bp', resize: true, collapse: true }));
      }
      var rb = document.getElementById('bleevr-reset');
      if (rb) rb.addEventListener('click', function () { dragrefs.forEach(function (d) { if (d && d.reset) d.reset(); }); });
      loadScript('/farmforge/lib/aicollab.js?v=2', function () {
        try { var col = root.AICollab && root.AICollab.mount({ pollMs: 5000 }); if (root.Draggable && col && col.el) dragrefs.push(root.Draggable.make(col.el, { key: 'devterm-heads', collapse: true })); } catch (e) {}
      });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
  root.DevtermBleevr = { mount: mount, statusColor: statusColor, dotColor: dotColor };
})(typeof window !== 'undefined' ? window : globalThis);
