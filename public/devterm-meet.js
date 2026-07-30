/* ══════════════════════════════════════════════════════════════════════════
   devterm-meet.js — one-button mic + camera meeting for the devterm.

   WHY this exists rather than reusing the compositor. The compositor is a
   COMPOSITING tool that happens to support camera layers, and getting a call out
   of it took three steps: open the panel, add a 📷 CAM layer, then tick "📡 share
   to room" on that layer. On a phone those controls are a few pixels tall. Wrong
   tool for "I want to talk to Mark and see his face".

   This is the meeting: ONE button, mic + camera on, everyone in tiles, big touch
   targets, thumb-reachable.

   It rides DevtermStream (the existing WebRTC mesh) - no new signalling, no new
   server. Two bugs had to be fixed underneath before any of this could work:
     * devterm-stream.js attached only getVideoTracks()[0] at all three peer-attach
       sites, so the microphone never transmitted to anyone, ever (fixed 2026-07-30).
     * turnIceServers() was returning STUN-only platform-wide because nothing loaded
       .env, so no phone behind carrier NAT could connect at all (fixed 32e122d).

   iOS notes that shaped the design:
     * getUserMedia MUST be called synchronously inside the tap handler, so the
       button calls it directly - no awaits, no timers before it.
     * Remote audio needs a real element that is NOT muted. Autoplay is permitted
       because joining was a user gesture.
     * ttyd advertises apple-mobile-web-app-capable, and WebKit blocks capture in
       home-screen standalone mode. Detected and reported plainly instead of
       failing silently.
   ══════════════════════════════════════════════════════════════════════════ */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || root.__devtermMeet) return;
  root.__devtermMeet = true;

  var local = null;                 // our MediaStream
  var tiles = {};                   // peerId -> { wrap, video }
  var joined = false;
  var micOn = true, camOn = true, facing = 'user';

  // ── styles: sized for thumbs, not mice ───────────────────────────────────
  function css() {
    if (document.getElementById('dtm-css')) return;
    var st = document.createElement('style');
    st.id = 'dtm-css';
    st.textContent = [
      '#dtm-btn{position:fixed;right:14px;bottom:calc(14px + env(safe-area-inset-bottom));z-index:100000;',
      '  min-width:64px;min-height:64px;border-radius:32px;border:2px solid #39ff6a;background:#07120b;',
      '  color:#39ff6a;font:700 13px ui-monospace,monospace;cursor:pointer;box-shadow:0 4px 18px #000a;',
      '  display:flex;align-items:center;justify-content:center;gap:6px;padding:0 18px}',
      '#dtm-btn.live{border-color:#ff4d4d;color:#ff8080}',
      '#dtm-bar{position:fixed;left:0;right:0;bottom:0;z-index:99999;display:none;',
      '  padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:#04080699;',
      '  backdrop-filter:blur(6px);border-top:1px solid #1e3a26}',
      '#dtm-bar.on{display:block}',
      '#dtm-tiles{display:flex;gap:8px;overflow-x:auto;padding-bottom:6px}',
      '#dtm-tiles::-webkit-scrollbar{height:0}',
      '.dtm-t{position:relative;flex:0 0 auto;width:132px;height:99px;border-radius:10px;overflow:hidden;',
      '  background:#000;border:1px solid #24402c}',
      '.dtm-t video{width:100%;height:100%;object-fit:cover;display:block}',
      '.dtm-t.me video{transform:scaleX(-1)}',
      '.dtm-t b{position:absolute;left:5px;bottom:4px;font:600 10px ui-monospace,monospace;color:#bfe9c9;',
      '  text-shadow:0 1px 3px #000;pointer-events:none}',
      '#dtm-ctl{display:flex;gap:8px;justify-content:center;margin-top:2px}',
      '#dtm-ctl button{min-width:56px;min-height:52px;border-radius:12px;border:1px solid #2b5c3a;',
      '  background:#0a1a10;color:#cfeeda;font:600 18px ui-monospace,monospace;cursor:pointer}',
      '#dtm-ctl button.off{border-color:#6b2b2b;background:#1a0a0a;color:#ff9b9b}',
      '#dtm-ctl button.end{border-color:#ff4d4d;color:#ff8080}',
      '#dtm-msg{color:#ffd18a;font:600 11px ui-monospace,monospace;text-align:center;padding:4px 2px 0}'
    ].join('');
    document.head.appendChild(st);
  }

  function msg(t) { var m = document.getElementById('dtm-msg'); if (m) m.textContent = t || ''; }

  function ui() {
    css();
    if (document.getElementById('dtm-btn')) return;

    var b = document.createElement('button');
    b.id = 'dtm-btn';
    b.textContent = '🎥 MEET';
    b.onclick = function () { joined ? leave() : join(); };
    document.body.appendChild(b);

    var bar = document.createElement('div');
    bar.id = 'dtm-bar';
    bar.innerHTML =
      '<div id="dtm-tiles"></div>' +
      '<div id="dtm-ctl">' +
      '  <button id="dtm-mic" title="mute / unmute">🎙</button>' +
      '  <button id="dtm-cam" title="camera on / off">📷</button>' +
      '  <button id="dtm-flip" title="front / back camera">🔄</button>' +
      '  <button id="dtm-end" class="end" title="leave">✕</button>' +
      '</div><div id="dtm-msg"></div>';
    document.body.appendChild(bar);

    document.getElementById('dtm-mic').onclick = toggleMic;
    document.getElementById('dtm-cam').onclick = toggleCam;
    document.getElementById('dtm-flip').onclick = flip;
    document.getElementById('dtm-end').onclick = leave;
  }

  // ── tiles ────────────────────────────────────────────────────────────────
  function tile(id, stream, label, isMe) {
    var host = document.getElementById('dtm-tiles');
    if (!host) return;
    var t = tiles[id];
    if (!t) {
      var wrap = document.createElement('div');
      wrap.className = 'dtm-t' + (isMe ? ' me' : '');
      var v = document.createElement('video');
      v.autoplay = true;
      v.playsInline = true;                 // iOS refuses inline playback without this
      v.muted = !!isMe;                     // never play our own mic back - feedback loop
      wrap.appendChild(v);
      var n = document.createElement('b');
      n.textContent = label;
      wrap.appendChild(n);
      host.appendChild(wrap);
      t = tiles[id] = { wrap: wrap, video: v };
    }
    try { t.video.srcObject = stream; } catch (e) {}
    t.video.play().catch(function () {});
  }

  function dropTile(id) {
    var t = tiles[id];
    if (!t) return;
    try { t.wrap.remove(); } catch (e) {}
    delete tiles[id];
  }

  // ── join / leave ─────────────────────────────────────────────────────────
  function join() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg('this browser exposes no camera API'); return;
    }
    // Standalone home-screen mode on iOS blocks capture outright. Say so rather
    // than letting getUserMedia fail with an opaque name.
    if (root.navigator.standalone === true) {
      msg('opened from the home screen — iOS blocks the camera there. Open in Safari.');
      return;
    }
    msg('asking for camera + mic…');
    // Called straight from the tap: iOS discards the gesture across an await.
    navigator.mediaDevices.getUserMedia({
      video: { facingMode: facing },
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    }).then(function (s) {
      local = s;
      joined = true;
      micOn = camOn = true;
      document.getElementById('dtm-bar').classList.add('on');
      var btn = document.getElementById('dtm-btn');
      btn.classList.add('live'); btn.textContent = '● LIVE';
      tile('me', s, 'you', true);
      hook();
      try { root.DevtermStream.start(); } catch (e) {}
      try { root.DevtermStream.publish(s); } catch (e) {}
      var a = s.getAudioTracks().length, v = s.getVideoTracks().length;
      msg('live — mic ' + (a ? 'on' : 'MISSING') + ', cam ' + (v ? 'on' : 'MISSING'));
    }).catch(function (e) {
      var n = (e && e.name) || 'failed';
      var why = n === 'NotAllowedError' ? 'permission denied — allow camera+mic for this site'
        : n === 'NotFoundError' ? 'no camera/mic found on this device'
        : n === 'NotReadableError' ? 'camera busy — close other apps using it'
        : n === 'SecurityError' ? 'blocked by the browser (needs https / not standalone)'
        : n;
      msg('✗ ' + why);
      document.getElementById('dtm-bar').classList.add('on');
    });
  }

  function leave() {
    joined = false;
    try { root.DevtermStream.unpublish(); } catch (e) {}
    if (local) { local.getTracks().forEach(function (t) { try { t.stop(); } catch (e) {} }); local = null; }
    Object.keys(tiles).forEach(dropTile);
    var bar = document.getElementById('dtm-bar');
    if (bar) bar.classList.remove('on');
    var btn = document.getElementById('dtm-btn');
    if (btn) { btn.classList.remove('live'); btn.textContent = '🎥 MEET'; }
    msg('');
  }

  function toggleMic() {
    if (!local) return;
    micOn = !micOn;
    local.getAudioTracks().forEach(function (t) { t.enabled = micOn; });
    document.getElementById('dtm-mic').classList.toggle('off', !micOn);
    msg(micOn ? 'mic on' : 'mic muted');
  }

  function toggleCam() {
    if (!local) return;
    camOn = !camOn;
    local.getVideoTracks().forEach(function (t) { t.enabled = camOn; });
    document.getElementById('dtm-cam').classList.toggle('off', !camOn);
    msg(camOn ? 'camera on' : 'camera off');
  }

  // Re-grab with the other camera and hand the new track to every peer. publish()
  // replaces same-kind tracks in place, so this does not renegotiate the call.
  function flip() {
    if (!local) return;
    facing = (facing === 'user') ? 'environment' : 'user';
    navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false })
      .then(function (ns) {
        var nt = ns.getVideoTracks()[0];
        if (!nt) return;
        local.getVideoTracks().forEach(function (t) { try { t.stop(); } catch (e) {} local.removeTrack(t); });
        local.addTrack(nt);
        tile('me', local, 'you', true);
        try { root.DevtermStream.publish(local); } catch (e) {}
        msg('camera: ' + (facing === 'user' ? 'front' : 'back'));
      }).catch(function () { msg('could not switch camera'); });
  }

  // ── chain onto DevtermStream without stealing it from the compositor ──────
  var hooked = false;
  function hook() {
    if (hooked || !root.DevtermStream) return;
    hooked = true;
    var prevStream = root.DevtermStream.onStream;
    var prevGone = root.DevtermStream.onGone;
    root.DevtermStream.onStream = function (pid, stream) {
      if (joined) tile(pid, stream, String(pid).slice(0, 6), false);
      if (typeof prevStream === 'function') { try { prevStream(pid, stream); } catch (e) {} }
    };
    root.DevtermStream.onGone = function (pid) {
      dropTile(pid);
      if (typeof prevGone === 'function') { try { prevGone(pid); } catch (e) {} }
    };
  }

  var tries = 0;
  (function boot() {
    if (!document.body) { return setTimeout(boot, 200); }
    ui();
    // the compositor claims onStream at its own leisure; chain after it settles
    if (!root.DevtermStream && tries++ < 60) return setTimeout(boot, 500);
  })();

  root.DevtermMeet = { join: join, leave: leave, toggleMic: toggleMic, toggleCam: toggleCam, flip: flip };
})(typeof window !== 'undefined' ? window : this);
