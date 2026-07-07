/* forge-channel.js — 🌈 the Blender CHANNEL swirl for /forge (injected via nginx sub_filter, the
 * devterm pattern, so Merlin's re-deploys of the forge SPA never wipe it). Three gifts:
 *   1. RAINBOW SWIRL (bottom-left): spins in full color while the channel to Blender is open
 *      (BLEEVR relay or Merlin's desktop heartbeat answering) — grey when the far side sleeps.
 *      Polls /api/forge/channel every 25s, only while the tab is visible.
 *   2. SUMMON: click the swirl -> channel panel -> send a message to Blender through the BLEEVR/
 *      triangle bridge ("summon"); the newest desktop reply shows in the panel.
 *   3. VEIL RESCUE: if the forge's loading veil is still up after 10s, offer "enter the workshop
 *      anyway" — the forge opens BEFORE the scene finishes (or fails) loading. Never blocks again.
 */
(function () {
  'use strict';
  if (window.__forgeChannel) return; window.__forgeChannel = true;

  var css = document.createElement('style');
  css.textContent =
    '#fc-swirl{position:fixed;left:14px;bottom:14px;z-index:200;width:44px;height:44px;border-radius:50%;cursor:pointer;' +
    'background:conic-gradient(#f5792a,#ffd75e,#6fdc8c,#6fd8ff,#c08bff,#ff5a7e,#f5792a);display:flex;align-items:center;justify-content:center;' +
    'box-shadow:0 4px 18px rgba(0,0,0,.5);transition:filter .4s;}' +
    '#fc-swirl.open{animation:fcspin 3s linear infinite;}' +
    '#fc-swirl.closed{filter:grayscale(1) brightness(.55);}' +
    '#fc-swirl .eye{width:30px;height:30px;border-radius:50%;background:#0d1117;display:flex;align-items:center;justify-content:center;font-size:15px;}' +
    '@keyframes fcspin{to{transform:rotate(360deg)}}' +
    '#fc-panel{position:fixed;left:14px;bottom:66px;z-index:200;width:min(84vw,300px);background:rgba(13,17,23,.95);border:1px solid #30363d;' +
    'border-radius:12px;padding:12px;color:#c9d1d9;font:12px system-ui;display:none;box-shadow:0 8px 26px rgba(0,0,0,.5);}' +
    '#fc-panel h4{font-size:12px;color:#f5792a;margin:0 0 8px;}' +
    '#fc-panel .st{display:flex;justify-content:space-between;padding:2px 0;color:#8b949e;}#fc-panel .st b{color:#e6edf3;font-weight:600;}' +
    '#fc-panel textarea{width:100%;background:#0a0e14;color:#e6edf3;border:1px solid #30363d;border-radius:8px;padding:7px;font:12px system-ui;resize:none;margin:8px 0 6px;}' +
    '#fc-panel button{width:100%;background:linear-gradient(90deg,#f5792a,#c08bff);border:none;border-radius:8px;color:#fff;font-weight:700;padding:8px;cursor:pointer;}' +
    '#fc-reply{margin-top:8px;padding:8px;background:#0a0e14;border-radius:8px;color:#8b949e;font-size:11px;max-height:110px;overflow-y:auto;display:none;}' +
    '#fc-rescue{margin-top:14px;background:#21262d;border:1px solid #f5792a;border-radius:10px;color:#f5792a;font:700 13px system-ui;padding:9px 18px;cursor:pointer;}';
  document.head.appendChild(css);

  var swirl = document.createElement('div'); swirl.id = 'fc-swirl'; swirl.className = 'closed'; swirl.title = 'Blender channel';
  swirl.innerHTML = '<div class="eye">🌀</div>';
  var panel = document.createElement('div'); panel.id = 'fc-panel';
  panel.innerHTML = '<h4>🌈 Blender Channel</h4>' +
    '<div class="st"><span>BLEEVR relay</span><b id="fc-bleevr">…</b></div>' +
    '<div class="st"><span>Merlin (desktop)</span><b id="fc-merlin">…</b></div>' +
    '<textarea id="fc-text" rows="2" maxlength="300" placeholder="summon Blender… (what do you need?)"></textarea>' +
    '<button id="fc-send">🌈 Summon through the bridge</button>' +
    '<div id="fc-reply"></div>';
  document.body.appendChild(swirl); document.body.appendChild(panel);

  var lastReplyId = null;
  function paint(d) {
    swirl.className = d && d.open ? 'open' : 'closed';
    swirl.title = d && d.open ? 'channel OPEN — Blender side reachable' : 'channel quiet — far side sleeping';
    var b = document.getElementById('fc-bleevr'), m = document.getElementById('fc-merlin');
    if (b) b.textContent = d && d.bleevr && d.bleevr.online ? '🟢 online' : '⚫ quiet';
    if (m) m.textContent = d && d.merlin && d.merlin.alive ? '🟢 alive' : (d && d.merlin && d.merlin.ageSec != null ? '⚫ ' + Math.round(d.merlin.ageSec / 60) + 'm ago' : '⚫ unseen');
    if (d && d.lastReply && d.lastReply.id !== lastReplyId) {
      lastReplyId = d.lastReply.id;
      var r = document.getElementById('fc-reply');
      if (r) { r.style.display = 'block'; r.textContent = '🧙 ' + d.lastReply.text; }
    }
  }
  function poll() {
    if (document.hidden) return;
    fetch('/api/forge/channel').then(function (r) { return r.json(); }).then(paint).catch(function () { paint(null); });
  }
  poll(); setInterval(poll, 25000);

  swirl.onclick = function () { panel.style.display = panel.style.display === 'block' ? 'none' : 'block'; };
  document.getElementById('fc-send').onclick = function () {
    var t = document.getElementById('fc-text');
    var msg = (t.value || '').trim() || 'presence requested at the forge';
    var btn = this; btn.textContent = '🌈 sending…';
    fetch('/api/forge/summon', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: msg, by: (localStorage.getItem('ff_name') || 'forge-user') }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { btn.textContent = j.ok ? '✨ summoned — reply lands here' : '⚠ ' + (j.error || 'failed'); t.value = ''; setTimeout(function () { btn.textContent = '🌈 Summon through the bridge'; }, 3500); })
      .catch(function () { btn.textContent = '⚠ bridge unreachable'; });
  };

  // VEIL RESCUE — the forge opens BEFORE the scene loads: if the veil still covers after 10s,
  // offer the door. Purely additive; when the scene loads normally the veil (and button) vanish.
  setTimeout(function () {
    var veil = document.getElementById('loading');
    if (!veil) return;
    var cs = getComputedStyle(veil);                       // fixed-position veil: offsetParent is ALWAYS null — use computed display
    if (cs.display === 'none' || cs.visibility === 'hidden') return;
    if (document.getElementById('fc-rescue')) return;
    var btn = document.createElement('button'); btn.id = 'fc-rescue';
    btn.textContent = '⚒️ open the workshop anyway →';
    btn.onclick = function () { veil.style.display = 'none'; };
    veil.appendChild(btn);
  }, 10000);
})();
