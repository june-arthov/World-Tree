/* devterm-compositor.js — the DEVTERM // COMPOSITOR inside the terminal page.
 * Master: "a module i can see to display these layers and properties in this devterm page."
 * The /layers/ page's OBS-style layer system, mounted as a devterm HUD module: a 🎚 pod
 * button opens the LAYER STACK panel (per layer: name · 👁 · opacity · blend · ▲▼ z · ✕;
 * ⇪ upload media / 🜃 add web layer), and the layers COMPOSITE over the live terminal in a
 * pointer-transparent stage (visuals never steal your keystrokes). Shares the SAME
 * localStorage state as /layers/ (devterm_compositor_v1) — build a stack there, see it
 * here, and vice-versa (storage events = live cross-tab sync). Injected via the nginx
 * sub_filter list like every devterm-*.js module.
 *
 * Pure helpers normLayer / moveIdx are node-testable: `node devterm-compositor.js`.
 */
(function (root) {
  'use strict';

  var BLENDS = ['normal', 'multiply', 'screen', 'overlay', 'difference'];
  var LS = 'devterm_compositor_v1';

  // pure: sanitize a stored layer record (bad/missing fields → safe defaults; null if unusable)
  var TYPES = ['image', 'video', 'web', 'audio', 'webcam', 'screen', 'remote'];
  var FILTERS = ['none', 'grayscale', 'sepia', 'invert', 'blur', 'brightness', 'contrast', 'hue'];
  function normLayer(l) {
    if (!l) return null;
    var live = (l.type === 'webcam' || l.type === 'screen' || l.type === 'remote');   // live streams have no persistable url
    if (!live && (typeof l.url !== 'string' || !l.url)) return null;
    return {
      id: String(l.id || 'L' + Math.floor(Math.random() * 1e6)),
      name: String(l.name || 'layer').slice(0, 40),
      type: TYPES.indexOf(l.type) >= 0 ? l.type : 'image',
      url: l.url || (live ? 'live:' + l.type : ''),
      mirror: l.mirror === true,                                        // ⇄ flip horizontal (great for the webcam)
      filter: FILTERS.indexOf(l.filter) >= 0 ? l.filter : 'none',       // 🎨 CSS visual filter
      mute: l.mute === true,                                            // 🔇 hard mute (audio/video/webcam/screen)
      facing: l.facing === 'environment' ? 'environment' : 'user',      // 📷 webcam front/back
      mic: l.mic === true,                                              // 🎙 webcam/screen: capture audio too
      share: l.share === true,                                          // 📡 stream this cam/screen to every peer (session-only)
      opacity: (typeof l.opacity === 'number' && l.opacity >= 0 && l.opacity <= 1) ? l.opacity : 1,
      blend: BLENDS.indexOf(l.blend) >= 0 ? l.blend : 'normal',
      visible: l.visible !== false,
      // media properties (2026-07-13 upgrade): video sound/loop/pingpong, web interactivity,
      // grab-and-place transform for media layers
      audio: l.audio === true,           // video: autoplay WITH sound (unmuted)
      vol: (typeof l.vol === 'number' && l.vol >= 0 && l.vol <= 1) ? l.vol : 1,   // video/web: playback volume 0..1
      loop: l.loop !== false,            // video: loop (default on)
      playing: l.playing !== false,      // 🎵 audio: shared play/pause state (default playing)
      startedAt: (typeof l.startedAt === 'number' && l.startedAt > 0) ? l.startedAt : 0,   // epoch ms — phase-aligns the loop across users
      pingpong: l.pingpong === true,     // video: forward↔backward bounce
      interact: l.interact === true,     // ANY layer: clicks reach it (web page / 🔗 link)
      move: l.move === true,             // grab-and-place mode
      x: (typeof l.x === 'number') ? l.x : 0,
      y: (typeof l.y === 'number') ? l.y : 0,
      scale: (typeof l.scale === 'number' && l.scale >= 0.01 && l.scale <= 4) ? l.scale : 1,
      link: (typeof l.link === 'string') ? l.link.slice(0, 300) : '',   // 🔗 open in a separate window on click
      pulse: l.pulse === true,                                           // ☄ breathing scale animation
      pulseSpd: (typeof l.pulseSpd === 'number' && l.pulseSpd >= 0.2 && l.pulseSpd <= 10) ? l.pulseSpd : 2,
      spin: l.spin === true,                                             // ↻ continuous rotation
      spinSpd: (typeof l.spinSpd === 'number' && l.spinSpd >= 0.5 && l.spinSpd <= 30) ? l.spinSpd : 6,
      boxed: l.boxed === true                                            // ⬚ confine layer to the media's bounding box
    };
  }
  // pure: move array index i by dir (+1 up / -1 down), clamped; returns new index
  function moveIdx(len, i, dir) { var j = i + dir; return (j < 0 || j >= len) ? i : j; }

  // pure: video-site URLs → their FRAMEABLE embed form (watch pages send X-Frame-Options:
  // deny, so a raw youtube.com/watch link shows nothing). autoplay+loop+sound params on;
  // (browsers may still gate unmuted autoplay until a click — the 🖱 interact tick covers it).
  function embedURL(u) {
    u = String(u || '');
    var m = u.match(/(?:youtube\.com\/(?:watch\?[^#]*v=|shorts\/|live\/)|youtu\.be\/)([A-Za-z0-9_-]{6,20})/);
    if (m) return 'https://www.youtube-nocookie.com/embed/' + m[1] + '?autoplay=1&mute=0&loop=1&playlist=' + m[1] + '&rel=0&playsinline=1&enablejsapi=1';
    if (/youtube\.com\/embed\//.test(u)) return u;   // already an embed
    m = u.match(/vimeo\.com\/(\d{6,12})/);
    if (m) return 'https://player.vimeo.com/video/' + m[1] + '?autoplay=1&loop=1';
    m = u.match(/twitch\.tv\/([A-Za-z0-9_]{3,30})$/);
    if (m) return 'https://player.twitch.tv/?channel=' + m[1] + '&parent=' + (typeof location !== 'undefined' ? location.hostname : 'dreamballz.com') + '&autoplay=true';
    return u;
  }

  if (typeof document === 'undefined') {
    var API0 = { normLayer: normLayer, moveIdx: moveIdx, embedURL: embedURL, BLENDS: BLENDS };
    if (typeof module !== 'undefined' && module.exports) module.exports = API0;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(normLayer(null), null);
      assert.strictEqual(normLayer({}), null);
      var n = normLayer({ url: 'x.png', blend: 'bogus', opacity: 7, type: 'nope' });
      assert.strictEqual(n.blend, 'normal'); assert.strictEqual(n.opacity, 1); assert.strictEqual(n.type, 'image');
      assert.strictEqual(normLayer({ url: 'a', type: 'web', opacity: 0.5, blend: 'screen' }).blend, 'screen');
      assert.strictEqual(moveIdx(3, 0, -1), 0);
      assert.strictEqual(moveIdx(3, 2, 1), 2);
      assert.strictEqual(moveIdx(3, 1, 1), 2);
      // media-property defaults + pass-through
      var m = normLayer({ url: 'v.mp4', type: 'video' });
      assert.strictEqual(m.audio, false); assert.strictEqual(m.loop, true); assert.strictEqual(m.pingpong, false);
      assert.strictEqual(m.scale, 1); assert.strictEqual(m.x, 0);
      var m2 = normLayer({ url: 'v.mp4', type: 'video', audio: true, loop: false, pingpong: true, x: 40, y: -20, scale: 1.5, interact: true, move: true });
      assert.strictEqual(m2.audio, true); assert.strictEqual(m2.loop, false); assert.strictEqual(m2.pingpong, true);
      assert.strictEqual(m2.x, 40); assert.strictEqual(m2.scale, 1.5); assert.strictEqual(m2.interact, true); assert.strictEqual(m2.move, true);
      assert.strictEqual(normLayer({ url: 'v', scale: 99 }).scale, 1);   // out-of-range scale → default
      // 10x wave: 1% scale accepted, link/pulse/spin defaults + pass-through, speed guards
      assert.strictEqual(normLayer({ url: 'v', scale: 0.01 }).scale, 0.01);
      var t = normLayer({ url: 'v' });
      assert.strictEqual(t.link, ''); assert.strictEqual(t.pulse, false); assert.strictEqual(t.spin, false);
      assert.strictEqual(t.pulseSpd, 2); assert.strictEqual(t.spinSpd, 6);
      var t2 = normLayer({ url: 'v', link: 'https://x.io', pulse: true, pulseSpd: 0.5, spin: true, spinSpd: 12 });
      assert.strictEqual(t2.link, 'https://x.io'); assert.strictEqual(t2.pulse, true); assert.strictEqual(t2.pulseSpd, 0.5);
      assert.strictEqual(t2.spin, true); assert.strictEqual(t2.spinSpd, 12);
      assert.strictEqual(normLayer({ url: 'v', pulseSpd: 99 }).pulseSpd, 2);
      assert.strictEqual(normLayer({ url: 'v' }).boxed, false);
      assert.strictEqual(normLayer({ url: 'v', boxed: true }).boxed, true);
      // NEW layer types (2026-07-14): audio (uploaded url) + live webcam/screen (no url → 'live:' marker)
      assert.strictEqual(normLayer({ url: 'song.mp3', type: 'audio' }).type, 'audio');
      assert.strictEqual(normLayer({ type: 'webcam' }).url, 'live:webcam');   // live layer allowed WITHOUT a url
      assert.strictEqual(normLayer({ type: 'screen' }).url, 'live:screen');
      assert.strictEqual(normLayer({ type: 'audio' }), null);                 // audio still requires a url
      assert.strictEqual(normLayer({ type: 'bogus-live' }), null);            // unknown + urlless → rejected
      // NEW props: mirror / filter (whitelist) / mute / facing / mic
      var nm = normLayer({ type: 'webcam', mirror: true, filter: 'grayscale', mic: true, facing: 'environment' });
      assert.strictEqual(nm.mirror, true); assert.strictEqual(nm.filter, 'grayscale'); assert.strictEqual(nm.mic, true); assert.strictEqual(nm.facing, 'environment');
      assert.strictEqual(normLayer({ type: 'webcam' }).facing, 'user');       // default front camera
      assert.strictEqual(normLayer({ url: 'i.png', filter: 'evil' }).filter, 'none');   // bad filter → none
      assert.strictEqual(normLayer({ url: 'i.png' }).mirror, false);
      // embedURL: watch / youtu.be / shorts → frameable embed w/ autoplay+loop; passthrough otherwise
      assert.ok(embedURL('https://www.youtube.com/watch?v=dQw4w9WgXcQ').indexOf('youtube-nocookie.com/embed/dQw4w9WgXcQ') > 0);
      assert.ok(embedURL('https://youtu.be/dQw4w9WgXcQ').indexOf('/embed/dQw4w9WgXcQ') > 0);
      assert.ok(embedURL('https://www.youtube.com/shorts/abcdEFGh123').indexOf('/embed/abcdEFGh123') > 0);
      assert.ok(embedURL('https://www.youtube.com/watch?v=dQw4w9WgXcQ').indexOf('autoplay=1') > 0);
      assert.ok(embedURL('https://vimeo.com/76979871').indexOf('player.vimeo.com/video/76979871') === 8);
      assert.strictEqual(embedURL('https://example.com/page'), 'https://example.com/page');
      var yt = embedURL('https://www.youtube.com/embed/xyz123AB'); assert.ok(yt.indexOf('/embed/') > 0);
      console.log('devterm-compositor self-test: OK');
    }
    return;
  }

  if (root.__dtCompositor) return;
  root.__dtCompositor = true;

  function ready(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    if (root.__dtcMounted) return; root.__dtcMounted = true;   // guard: never mount twice (stray double-include → double panels/timers/WS)
    var layers = [], _rev = 0, _saveT = null;
    // one-time stack wipe (2026-07-13, jitter cleanup). SAFETY ORDER: set the flag FIRST —
    // in storage-hostile browsers (private mode) setItem throws, and the old order (remove →
    // set) then wiped on EVERY refresh. That was master's "layers gone on refresh."
    try { if (localStorage.getItem('dtc_wipe_v1') !== '1') { localStorage.setItem('dtc_wipe_v1', '1'); localStorage.removeItem(LS); localStorage.removeItem('dtc_stage_on'); } } catch (e) {}
    function load() { try { var j = JSON.parse(localStorage.getItem(LS) || '[]'); layers = (Array.isArray(j) ? j : []).map(normLayer).filter(Boolean); } catch (e) { layers = []; } }
    var MYNAME = (function () { try { return localStorage.getItem('ff_name') || 'dreamer'; } catch (e) { return 'dreamer'; } })();
    // AUTO-SAVE (2026-07-13): the composition lives on the SERVER — one shared comp, consistent
    // for every user, immune to phone-storage eviction. localStorage stays as offline cache.
    function serverSave() {
      clearTimeout(_saveT);
      _saveT = setTimeout(function () {
        fetch('/api/public/compositor', { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ layers: layers.filter(function (l) { return l.type !== 'remote'; }), by: MYNAME }) })
          .then(function (r) { return r.json(); })
          .then(function (j) { if (j && j.rev) _rev = j.rev; })
          .catch(function () {});
      }, 1500);   // debounced — sliders don't spam the server
    }
    function serverLoad(apply) {
      return fetch('/api/public/compositor', { cache: 'no-store' }).then(function (r) { return r.json(); })
        .then(function (j) {
          if (!j || !Array.isArray(j.layers)) return false;
          if (j.rev && j.rev !== _rev) {
            _rev = j.rev;
            if (apply) { var remotes = layers.filter(function (l) { return l.type === 'remote'; });   // keep live peer streams across comp polls
              layers = j.layers.map(normLayer).filter(Boolean).concat(remotes); return true; }
          }
          return false;
        }).catch(function () { return false; });
    }
    var _adopting = false;   // guard: adopting a remote comp must NOT re-save it (2-client ping-pong storm)
    function save() { if (_adopting) return; try { localStorage.setItem(LS, JSON.stringify(layers)); } catch (e) {} serverSave(); }

    var css = document.createElement('style');
    css.textContent = [
      // stage: composites OVER the terminal, but never eats a keystroke/click
      '#dtc-stage{position:fixed;inset:0;z-index:2147483630;pointer-events:none;display:none;}',
      '#dtc-stage.on{display:block;}',
      '#dtc-stage .dtc-layer{position:absolute;inset:0;pointer-events:none;}',
      // flex-center + max-w/h: the media element\'s box equals its DRAWN pixels (no invisible
      // letterbox sheet) — so interact/grab applies to the image itself, not the whole screen
      '#dtc-stage .dtc-wrap{position:absolute;inset:0;transform-origin:center center;display:flex;align-items:center;justify-content:center;}',
      '#dtc-stage img,#dtc-stage video{max-width:100%;max-height:100%;width:auto;height:auto;display:block;user-select:none;-webkit-user-drag:none;}',
      '#dtc-stage iframe{width:100%;height:100%;border:0;background:transparent;}',
      // panel: 70%-transparent dark GLASS (blur + a whisper of purple), neon-green ink, draggable
      '#dtc-panel{position:fixed;top:64px;left:14px;z-index:2147483646;display:none;flex-direction:column;gap:7px;',
        'width:min(92vw,300px);max-height:74vh;overflow-y:auto;background:rgba(14,8,22,.42);',
        // blur 8px (was 14): backdrop blur over a constantly-redrawing xterm recomputes every
        // frame — the hover jitter. Lighter blur + slightly deeper tint keeps the glass look cheap.
        '-webkit-backdrop-filter:blur(8px) saturate(1.2);backdrop-filter:blur(8px) saturate(1.2);',
        'border:1px solid rgba(57,255,136,.55);border-radius:12px;padding:10px;color:#b9ffd6;',
        'font:12px/1.5 ui-monospace,Menlo,monospace;box-shadow:0 8px 30px rgba(0,0,0,.45),0 0 22px rgba(120,80,255,.15),inset 0 0 30px rgba(120,80,255,.06);}',
      '#dtc-panel.dtc-show{display:flex;}',
      '#dtc-panel h4{margin:0;font-size:11px;letter-spacing:2px;color:#39ff88;display:flex;align-items:center;gap:7px;cursor:grab;}',
      // min/max + close: real buttons, readable on a phone (no hover needed)
      '#dtc-panel h4 .mn,#dtc-panel h4 .x{cursor:pointer;color:#39ff88;font-weight:900;font-size:12px;',
        'border:1px solid rgba(57,255,136,.45);border-radius:5px;padding:2px 8px;background:rgba(57,255,136,.08);line-height:1.2;}',
      '#dtc-panel h4 .mn{margin-left:auto;}',
      '#dtc-panel h4 .mn:active,#dtc-panel h4 .x:active{background:rgba(57,255,136,.25);}',
      '#dtc-panel.dtc-min{gap:0;}',
      '#dtc-panel.dtc-min>*:not(h4){display:none!important;}',
      '#dtc-panel.dtc-min h4 .mn{box-shadow:0 0 8px rgba(57,255,136,.5);}',   // glow = "expand me"
      // ☄ pulse + ↻ spin live on SEPARATE elements so they compose with place/scale
      '@keyframes dtcPulse{0%,100%{transform:scale(1);}50%{transform:scale(1.08);}}',
      '@keyframes dtcSpin{from{transform:rotate(0);}to{transform:rotate(360deg);}}',
      // will-change promotes the animated bits to their own GPU layers → no repaint jitter
      '#dtc-stage .dtc-anim{position:absolute;inset:0;transform-origin:center center;will-change:transform;}',
      '#dtc-stage img,#dtc-stage video,#dtc-stage iframe{will-change:transform;}',
      // ⬚ BOXED: the layer hugs the media\'s bounding box (a sticker) instead of the full
      // viewport — grab/click/blend applies to the actual media, not an invisible sheet.
      '#dtc-stage .dtc-layer.boxed{inset:auto;left:50%;top:50%;width:auto;height:auto;margin:-1px;}',
      '#dtc-stage .dtc-layer.boxed .dtc-wrap,#dtc-stage .dtc-layer.boxed .dtc-anim{position:static;inset:auto;}',
      '#dtc-stage .dtc-layer.boxed img,#dtc-stage .dtc-layer.boxed video{width:auto;height:auto;max-width:70vw;max-height:70vh;}',
      '#dtc-stage .dtc-layer.boxed iframe{width:min(70vw,760px);height:min(60vh,560px);}',
      // 🎵 audio badge (a small draggable presence — the track plays; this is what you place/scale)
      '#dtc-stage .dtc-audio{display:flex;align-items:center;gap:8px;padding:10px 16px;border-radius:12px;',
        'background:rgba(8,20,12,.82);border:1px solid #1a7a44;box-shadow:0 0 18px rgba(57,255,136,.35);backdrop-filter:blur(4px);}',
      '#dtc-stage .dtc-audio .dtc-note{font-size:26px;filter:drop-shadow(0 0 6px #39ff88);animation:dtcPulse 2.4s ease-in-out infinite;}',
      '#dtc-stage .dtc-audio .dtc-aname{color:#b9ffd6;font:600 12px ui-monospace,monospace;max-width:200px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}',
      // ▶ re-open chip for a live layer whose stream needs a fresh gesture (cold load / denied)
      '#dtc-stage .dtc-reopen{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);pointer-events:auto;cursor:pointer;',
        'background:rgba(8,20,12,.9);border:1px solid #39ff88;color:#39ff88;border-radius:8px;padding:10px 16px;font:700 13px ui-monospace,monospace;}',
      '#dtc-panel .dtc-add{display:flex;gap:6px;flex-wrap:wrap;}',
      '#dtc-panel button{cursor:pointer;background:#0c1710;border:1px solid #1a7a44;color:#39ff88;border-radius:4px;',
        'padding:5px 8px;font:700 11px ui-monospace,monospace;}',
      '#dtc-panel button:hover{box-shadow:0 0 8px rgba(57,255,136,.5);}',
      '#dtc-panel .dtc-add button{flex:1;}',
      '#dtc-panel .lrow{border:1px solid #16351f;border-radius:6px;padding:6px;background:#07110b;}',
      '#dtc-panel .lrow.off{opacity:.45;}',
      '#dtc-panel .lrow .r{display:flex;align-items:center;gap:5px;margin-top:4px;font-size:10px;color:#57c98a;}',
      '#dtc-panel .lrow .r:first-child{margin-top:0;}',
      '#dtc-panel .lrow input[type=text]{flex:1;min-width:0;background:#050d08;border:1px solid #16351f;border-radius:3px;color:#b9ffd6;font:11px ui-monospace,monospace;padding:3px 5px;}',
      '#dtc-panel .lrow input[type=range]{flex:1;accent-color:#39ff88;height:12px;}',
      '#dtc-panel .lrow select{background:#050d08;border:1px solid #16351f;border-radius:3px;color:#b9ffd6;font:10px ui-monospace,monospace;padding:2px;}',
      '#dtc-panel .lrow .tag{font-size:8px;color:#57c98a;border:1px solid #16351f;border-radius:3px;padding:0 4px;}',
      '#dtc-panel .lrow .del{border-color:#5c1f2e;color:#ff6d8a;}',
      '#dtc-panel .lrow label.tk{display:inline-flex;align-items:center;gap:3px;cursor:pointer;font-size:10px;color:#57c98a;white-space:nowrap;}',
      '#dtc-panel .lrow label.tk input{accent-color:#39ff88;margin:0;width:12px;height:12px;}',
      '#dtc-panel .lrow label.tk.on{color:#39ff88;}',
      '#dtc-panel .wish{border-color:#F5BE4F!important;color:#F5BE4F!important;}',
      '#dtc-panel .dtc-empty{color:#2f8f57;font-size:11px;text-align:center;padding:8px 0;}',
      '#dtc-panel .dtc-foot{display:flex;gap:6px;font-size:9px;color:#2f8f57;align-items:center;}',
      '#dtc-panel .dtc-foot a{color:#39ff88;text-decoration:none;}'
    ].join('');
    document.head.appendChild(css);

    var stage = document.createElement('div'); stage.id = 'dtc-stage'; document.body.appendChild(stage);
    var panel = document.createElement('div'); panel.id = 'dtc-panel';
    panel.innerHTML =
      '<h4 id="dtc-grip">🎚 LAYER STACK <span style="font-weight:400;color:#2f8f57" id="dtc-n"></span><span class="mn" title="minimise / maximise">—</span><span class="x" title="close">✕</span></h4>' +
      '<div class="dtc-add"><button id="dtc-up" title="image / video / gif">⇪ MEDIA</button><button id="dtc-web" title="embed a live site">🜃 WEB</button><button id="dtc-music" title="upload a music/audio track (volume + loop)">🎵 MUSIC</button><button id="dtc-cam" title="open your webcam as a layer">📷 CAM</button><button id="dtc-screen" title="share your screen as a layer">🖥 SCREEN</button><button id="dtc-stagetog" title="show/hide the composite over the terminal">👁 STAGE</button><button id="dtc-wish" class="wish" title="wish an upgrade for the compositor">✦</button></div>' +
      '<div id="dtc-rows"></div>' +
      '<div class="dtc-foot"><span>same stack as</span><a href="/layers/" target="_blank">/layers/</a><span>· blends composite over the live terminal</span></div>';
    document.body.appendChild(panel);

    function toast(m) { // reuse the devterm toast if present, else console
      var t = document.getElementById('dt-toast');
      if (t) { t.textContent = m; t.classList.add('dt-show'); clearTimeout(t._cx); t._cx = setTimeout(function () { t.classList.remove('dt-show'); }, 2200); }
      else console.log('[compositor] ' + m);
    }

    function contentEl(l) {
      if (l.type === 'image') { var i = document.createElement('img'); i.src = l.url; i.alt = l.name; i.draggable = false; return i; }
      if (l.type === 'video') {
        var v = document.createElement('video'); v.src = l.url; v.autoplay = true; v.playsInline = true;
        applyVideoProps(v, l);
        return v;
      }
      if (l.type === 'audio') {
        // an audio layer shows a small draggable 🎵 badge (so place/scale still work) + plays via <audio>
        var box = document.createElement('div'); box.className = 'dtc-audio';
        var au = document.createElement('audio'); au.src = l.url;
        box.appendChild(au); box._audio = au;
        var badge = document.createElement('span'); badge.className = 'dtc-note'; badge.textContent = '🎵';
        var nm = document.createElement('span'); nm.className = 'dtc-aname'; nm.textContent = l.name;
        box.appendChild(badge); box.appendChild(nm);
        applyAudioProps(au, l);
        return box;
      }
      if (l.type === 'webcam' || l.type === 'screen' || l.type === 'remote') {
        var lv = document.createElement('video'); lv.autoplay = true; lv.playsInline = true; lv.muted = (l.type !== 'remote' ? true : !!l.mute);
        if (l.type === 'remote') { if (l._stream) { try { lv.srcObject = l._stream; } catch (e) {} lv.play().catch(function () {}); } }   // a peer's live stream — never grabbed locally
        else grabStream(lv, l);
        return lv;
      }
      // ensure YouTube embeds (incl. ones saved before enablejsapi existed) accept API volume commands
      var src = l.url;
      if (/youtube(-nocookie)?\.com\/embed\//.test(src) && !/[?&]enablejsapi=1/.test(src)) src += (src.indexOf('?') >= 0 ? '&' : '?') + 'enablejsapi=1';
      var f = document.createElement('iframe'); f.src = src;
      f.sandbox = 'allow-scripts allow-same-origin allow-forms allow-presentation allow-popups';
      f.allow = 'autoplay; fullscreen; encrypted-media; picture-in-picture';   // delegate autoplay+sound to the player
      f.loading = 'lazy';
      // YouTube (enablejsapi=1): push the layer's saved volume once the player is ready.
      if (/youtube(-nocookie)?\.com\/embed\//.test(l.url)) f.addEventListener('load', function () { setTimeout(function () { ytVol(f, l.vol); }, 700); });
      return f;
    }
    // YouTube IFrame API over postMessage — set volume 0..1 (and mute at 0) on an embed iframe.
    function ytVol(f, vol) {
      if (!f || !f.contentWindow) return;
      var pct = Math.round((typeof vol === 'number' ? vol : 1) * 100);
      try {
        f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: pct === 0 ? 'mute' : 'unMute', args: [] }), '*');
        f.contentWindow.postMessage(JSON.stringify({ event: 'command', func: 'setVolume', args: [pct] }), '*');
      } catch (e) {}
    }
    // video sound / loop / pingpong. Autoplay-with-audio: browsers demand a user gesture —
    // ticking 🔊 IS one, so we unmute + play() right there; on cold reload it may re-mute
    // until any click (honest browser policy, not a bug).
    var ppTimers = [];   // pingpong reverse intervals — each self-clears when its video disconnects
    function applyVideoProps(v, l) {
      var liveV = (l.type === 'webcam' || l.type === 'screen');
      v.muted = liveV ? (l.mute || !l.mic) : (l.mute || !l.audio);   // live: muted unless mic ticked (no feedback)
      try { v.volume = (typeof l.vol === 'number') ? l.vol : 1; } catch (e) {}
      v.loop = !liveV && l.loop && !l.pingpong;
      if (v._ppHooked) return;
      v._ppHooked = true;
      v.addEventListener('ended', function () {
        var lay = layers.filter(function (x) { return x.id === v._lid; })[0];
        if (!lay || !lay.pingpong) return;
        // reverse: HTML5 video can't play backwards natively — step currentTime down
        var iv = setInterval(function () {
          if (!v.isConnected) { clearInterval(iv); return; }
          v.currentTime = Math.max(0, v.currentTime - 0.066);
          if (v.currentTime <= 0.07) { clearInterval(iv); try { v.play(); } catch (e) {} }
        }, 33);
        ppTimers.push(iv);
      });
    }
    // 🎵 audio layer playback: volume / loop / hard-mute
    function applyAudioProps(au, l) {
      if (!au) return;
      au.muted = !!l.mute;
      try { au.volume = (typeof l.vol === 'number') ? l.vol : 1; } catch (e) {}
      au.loop = l.loop !== false;
      if (l.playing === false) { try { au.pause(); } catch (e) {} return; }
      // phase-align the loop to the shared startedAt clock (only when meaningfully out of phase — no per-frame seek stutter)
      if (l.startedAt > 0 && au.duration && isFinite(au.duration)) {
        var want = ((Date.now() - l.startedAt) / 1000) % au.duration;
        if (Math.abs((au.currentTime || 0) - want) > 1.2) { try { au.currentTime = want; } catch (e) {} }
      }
      try { au.play().catch(function () {}); } catch (e) {}
    }
    // 📷/🖥 live streams — grab the camera/screen once, cache on the layer, reuse across re-renders.
    // A MediaStream can't be saved, so on a cold load (no _stream) we re-grab; if that needs a gesture
    // or is denied, a ▶ chip appears on the layer (clicking it = the gesture, re-grabs).
    function grabStream(v, l) {
      if (l._stream) { try { v.srcObject = l._stream; } catch (e) {} v.play().catch(function () {}); return; }
      if (!navigator.mediaDevices) { streamFail(v, l, 'no media API'); return; }
      var p = (l.type === 'webcam')
        ? navigator.mediaDevices.getUserMedia({ video: { facingMode: l.facing }, audio: !!l.mic })
        : navigator.mediaDevices.getDisplayMedia({ video: true, audio: !!l.mic });
      p.then(function (s) {
        l._stream = s; try { v.srcObject = s; } catch (e) {} v.play().catch(function () {});
        applyVideoProps(v, l);
        try { (s.getVideoTracks()[0] || {}).addEventListener('ended', function () { l._stream = null; }); } catch (e) {}   // user hit "stop sharing"
      }).catch(function (e) { streamFail(v, l, (e && e.name) || 'denied'); });
    }
    function streamFail(v, l, why) {
      toast('📷 ' + l.type + ': ' + why + ' — click ▶ on the layer to open');
      var d = v && v.closest ? v.closest('.dtc-layer') : null;
      if (d && !d.querySelector('.dtc-reopen')) {
        var b = document.createElement('button'); b.className = 'dtc-reopen'; b.textContent = '▶ open ' + l.type;
        b.onclick = function (e) { e.stopPropagation(); b.remove(); grabStream(v, l); };
        d.appendChild(b);
      }
    }
    function stopStream(l) { if (l && l._stream) { try { l._stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {} l._stream = null; } }
    function regrab(l) { stopStream(l); var vd = stage.querySelector('.dtc-layer[data-id="' + l.id + '"] video'); if (vd) grabStream(vd, l); }
    function applyTransform(d, l) {
      var w = d.querySelector('.dtc-wrap'); if (!w) return;
      d.classList.toggle('boxed', !!l.boxed);
      var mir = l.mirror ? ' scaleX(-1)' : '';   // ⇄ flip composes on the wrap, after scale
      if (l.boxed) {
        // translate on the LAYER div so the grab/click hit-area moves WITH the pixels;
        // centered at screen-middle, then placed by x/y. Scale stays on the wrap.
        d.style.transform = 'translate(-50%,-50%) translate(' + l.x + 'px,' + l.y + 'px)';
        w.style.transform = 'scale(' + l.scale + ')' + mir;
      } else {
        d.style.transform = '';
        w.style.transform = 'translate(' + l.x + 'px,' + l.y + 'px) scale(' + l.scale + ')' + mir;
      }
      // ☄ pulse on the anim element, ↻ spin on the media itself — separate transform
      // layers, so place/scale/pulse/spin all compose without fighting.
      var a = d.querySelector('.dtc-anim');
      if (a) a.style.animation = l.pulse ? ('dtcPulse ' + l.pulseSpd + 's ease-in-out infinite') : '';
      var m = d.querySelector('img,video,iframe,.dtc-audio');
      if (m) {
        m.style.animation = l.spin ? ('dtcSpin ' + l.spinSpd + 's linear infinite') : '';
        m.style.filter = FILT[l.filter] || '';   // 🎨 visual filter (none unless set)
      }
      // pointer modes on the MEDIA ELEMENT only — its box = the drawn pixels, so interact/
      // grab hits the png itself, never the empty space around it. The layer div stays
      // pointer-transparent; media events bubble up to the layer's drag/click handlers.
      var interactive = l.interact || l.move;
      if (m) {
        m.style.pointerEvents = interactive ? 'auto' : 'none';
        m.style.cursor = l.move ? 'grab' : (l.interact && l.link ? 'pointer' : '');
      }
    }
    var FILT = { none: '', grayscale: 'grayscale(1)', sepia: 'sepia(1)', invert: 'invert(1)', blur: 'blur(3px)', brightness: 'brightness(1.5)', contrast: 'contrast(1.6)', hue: 'hue-rotate(90deg)' };
    function hookMove(d) {
      if (d._mvHooked) return; d._mvHooked = true;
      // resolve the LIVE layer by id at event time — a remote adoption replaces the layers
      // array, and a captured object would be a dead orphan (drags silently lost)
      function lay() { return layers.filter(function (x) { return x.id === d.dataset.id; })[0]; }
      var drag = null;
      d.addEventListener('pointerdown', function (e) {
        var l = lay(); if (!l || !l.move) return;
        drag = { sx: e.clientX - l.x, sy: e.clientY - l.y };
        try { d.setPointerCapture(e.pointerId); } catch (x) {}
        e.preventDefault();
      });
      d.addEventListener('pointermove', function (e) {
        var l = lay(); if (!drag || !l || !l.move) return;
        l.x = Math.round(e.clientX - drag.sx); l.y = Math.round(e.clientY - drag.sy);
        applyTransform(d, l);
      });
      d.addEventListener('pointerup', function () { if (!drag) return; drag = null; save(); });
      // 🔗 open the layer's link in a SEPARATE window on click (not while placing, not for
      // interactive web pages — those want the click themselves)
      d.addEventListener('click', function () {
        var l = lay();
        if (!l || l.move || !l.interact || !l.link || l.type === 'web') return;
        try { window.open(l.link, '_blank', 'noopener'); } catch (e) {}
      });
    }
    // INCREMENTAL reconcile (2026-07-13): never innerHTML-wipe the stage — that destroyed
    // and recreated every media element on any add/delete/reorder/remote-update, so a
    // playing VIDEO restarted from 0 (with teammates editing, long videos never played
    // through). Existing layers keep their DOM node (playback position survives); only
    // new/changed layers build, only gone layers remove. Pingpong reverse intervals
    // self-clear when their video disconnects (isConnected check), so no global wipe.
    function buildLayer(l) {
      var d = document.createElement('div'); d.className = 'dtc-layer'; d.dataset.id = l.id; d._url = l.url;
      var w = document.createElement('div'); w.className = 'dtc-wrap';
      var a = document.createElement('div'); a.className = 'dtc-anim';
      var el = contentEl(l); el._lid = l.id;
      a.appendChild(el); w.appendChild(a); d.appendChild(w);
      hookMove(d);
      return d;
    }
    function renderStage() {
      var empty = stage.querySelector('.dtc-empty'); if (empty) empty.remove();
      var seen = {};
      layers.forEach(function (l, i) {
        seen[l.id] = 1;
        var d = stage.querySelector('.dtc-layer[data-id="' + l.id + '"]');
        if (d && d._url !== l.url) { d.remove(); d = null; }   // media swapped → rebuild this one
        if (!d) { d = buildLayer(l); stage.appendChild(d); }
        d.style.zIndex = String(i + 1); d.style.opacity = String(l.opacity);
        d.style.mixBlendMode = l.blend; d.style.display = l.visible ? '' : 'none';
        applyTransform(d, l);
        var v = d.querySelector('video'); if (v) applyVideoProps(v, l);
        var au = d.querySelector('audio'); if (au) applyAudioProps(au, l);
      });
      Array.prototype.forEach.call(stage.querySelectorAll('.dtc-layer'), function (d) {
        if (!seen[d.dataset.id]) d.remove();
      });
    }
    function refreshStyles() {
      layers.forEach(function (l, i) {
        var d = stage.querySelector('.dtc-layer[data-id="' + l.id + '"]'); if (!d) return;
        d.style.zIndex = String(i + 1); d.style.opacity = String(l.opacity);
        d.style.mixBlendMode = l.blend; d.style.display = l.visible ? '' : 'none';
        applyTransform(d, l);
        var v = d.querySelector('video');
        if (v) { applyVideoProps(v, l); if (l.audio) { try { v.play(); } catch (e) {} } }
        var au = d.querySelector('audio'); if (au) applyAudioProps(au, l);
        var f = d.querySelector('iframe');
        if (f && /youtube(-nocookie)?\.com\/embed\//.test(l.url)) ytVol(f, l.vol);
      });
    }
    function renderStack() {
      var rows = document.getElementById('dtc-rows'); rows.innerHTML = '';
      document.getElementById('dtc-n').textContent = layers.length ? '· ' + layers.length : '';
      if (!layers.length) { rows.innerHTML = '<div class="dtc-empty">no layers — ⇪ media or 🜃 web to begin</div>'; save(); try { renderMusic(); } catch (e) {} return; }
      for (var i = layers.length - 1; i >= 0; i--) rows.appendChild(row(layers[i], i)); // top layer first
      save();
      try { renderMusic(); } catch (e) {}   // keep the 🎵 player in sync with the stack
    }
    function tick(cls, label, on, title) {
      return '<label class="tk' + (on ? ' on' : '') + '" title="' + title + '"><input type="checkbox" class="' + cls + '"' + (on ? ' checked' : '') + '>' + label + '</label>';
    }
    function row(l, idx) {
      var d = document.createElement('div'); d.className = 'lrow' + (l.visible ? '' : ' off');
      var tag = { image: 'IMG', video: 'VID', web: 'WEB' }[l.type];
      var html =
        '<div class="r"><button class="eye" title="visibility">' + (l.visible ? '👁' : '—') + '</button>' +
          '<input type="text" value="' + String(l.name).replace(/"/g, '&quot;') + '" /><span class="tag">' + tag + '</span></div>' +
        '<div class="r">α<input type="range" class="op" min="0" max="100" value="' + Math.round(l.opacity * 100) + '" />' +
          '<select>' + BLENDS.map(function (b) { return '<option' + (b === l.blend ? ' selected' : '') + '>' + b + '</option>'; }).join('') + '</select></div>';
      // per-type MEDIA PROPERTIES
      if (l.type === 'video') html += '<div class="r">' + tick('tk-audio', '🔊 sound', l.audio, 'autoplay WITH audio (your tick = the browser gesture it needs)') + tick('tk-loop', '∞ loop', l.loop, 'loop playback') + tick('tk-pp', '↔ pingpong', l.pingpong, 'bounce forward↔backward') + '</div>';
      if (l.type === 'audio') html += '<div class="r">' + tick('tk-loop', '∞ loop', l.loop, 'loop the track') + tick('tk-mute', '🔇 mute', l.mute, 'silence') + '</div>';
      if (l.type === 'webcam') html += '<div class="r">' + tick('tk-mic', '🎙 mic', l.mic, 'capture your microphone too') + tick('tk-facing', '🔄 back cam', l.facing === 'environment', 'toggle front / back camera') + '</div>';
      if (l.type === 'screen') html += '<div class="r">' + tick('tk-mic', '🔊 share audio', l.mic, 'include system/tab audio in the share') + tick('tk-mute', '🔇 mute', l.mute, 'silence') + '</div>';
      // 📡 stream this cam/screen to everyone in the devterm (WebRTC mesh)
      if ((l.type === 'webcam' || l.type === 'screen') && root.DevtermStream && !root.DevtermStream.unsupported) html += '<div class="r">' + tick('tk-share', '📡 share to room', l.share, 'stream this live to every peer in the devterm') + (l.share ? '<span style="color:#39ff88;font-size:10px">● LIVE to room</span>' : '') + '</div>';
      // 🎨 media FX — mirror + visual filter (any visual layer)
      if (['image', 'video', 'webcam', 'screen'].indexOf(l.type) >= 0) html += '<div class="r">' + tick('tk-mirror', '⇄ mirror', l.mirror, 'flip horizontally') + '🎨<select class="filt" title="visual filter">' + FILTERS.map(function (fn) { return '<option' + (fn === l.filter ? ' selected' : '') + '>' + fn + '</option>'; }).join('') + '</select></div>';
      // 🔉 volume — video/web (YouTube IFrame API), audio track, and live streams when the mic is on
      if (['video', 'web', 'audio', 'webcam', 'screen'].indexOf(l.type) >= 0) html += '<div class="r">🔉<input type="range" class="vol" min="0" max="100" value="' + Math.round(l.vol * 100) + '" title="volume" /><span class="scv volv">' + Math.round(l.vol * 100) + '%</span></div>';
      // EVERY layer: interact + place + scale (1%–300%)
      html += '<div class="r">' + tick('tk-int', '🖱 interact', l.interact, l.type === 'web' ? 'clicks reach the page (covers the terminal while on)' : 'clickable — pair with a 🔗 link below') +
        tick('tk-move', '✋ place', l.move, 'grab the layer on the stage and drag it') +
        tick('tk-box', '⬚ box', l.boxed, 'confine the layer to the media\'s bounding box (sticker mode)') + '</div>';
      html += '<div class="r">⤢<input type="range" class="sc" min="1" max="300" value="' + Math.round(l.scale * 100) + '" title="scale (1%–300%)" /><span class="scv">' + Math.round(l.scale * 100) + '%</span></div>';
      // 🔗 open-in-separate-window link (media layers; web pages take their own clicks)
      if (l.type !== 'web') html += '<div class="r">🔗<input type="text" class="lk" placeholder="paste a link — click layer opens it in a new window" value="' + String(l.link).replace(/"/g, '&quot;') + '" /></div>';
      // ☄ pulse + ↻ spin, each with a speed slider
      html += '<div class="r">' + tick('tk-pulse', '☄ pulse', l.pulse, 'breathing scale animation') + '<input type="range" class="pspd" min="2" max="100" value="' + Math.round(l.pulseSpd * 10) + '" title="pulse cycle ' + l.pulseSpd + 's" /></div>';
      html += '<div class="r">' + tick('tk-spin', '↻ rotate', l.spin, 'continuous rotation') + '<input type="range" class="sspd" min="5" max="300" value="' + Math.round(l.spinSpd * 10) + '" title="rotation period ' + l.spinSpd + 's" /></div>';
      html += '<div class="r" style="justify-content:flex-end"><button class="up" title="raise">▲</button><button class="dn" title="lower">▼</button><button class="del" title="delete">✕</button></div>';
      d.innerHTML = html;
      d.querySelector('.eye').onclick = function () { l.visible = !l.visible; renderStack(); refreshStyles(); };
      d.querySelector('input[type=text]').onchange = function () { l.name = this.value.slice(0, 40); save(); };
      d.querySelector('.op').oninput = function () { l.opacity = this.value / 100; refreshStyles(); };
      d.querySelector('.op').onchange = save;
      d.querySelector('select').onchange = function () { l.blend = this.value; refreshStyles(); save(); };
      var q = function (c) { return d.querySelector(c); };
      if (q('.vol')) { q('.vol').oninput = function () { l.vol = this.value / 100; var vv = q('.volv'); if (vv) vv.textContent = this.value + '%'; refreshStyles(); }; q('.vol').onchange = save; }
      if (q('.tk-audio')) q('.tk-audio').onchange = function () { l.audio = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.tk-loop')) q('.tk-loop').onchange = function () { l.loop = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.tk-pp')) q('.tk-pp').onchange = function () { l.pingpong = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.tk-int')) q('.tk-int').onchange = function () { l.interact = this.checked; refreshStyles(); save(); renderStack(); toast(l.interact ? '🖱 layer interactive — covers the terminal while on' : '🖱 back to visual-only'); };
      if (q('.tk-move')) q('.tk-move').onchange = function () { l.move = this.checked; refreshStyles(); save(); renderStack(); toast(l.move ? '✋ grab it on the stage' : '✋ placed'); };
      if (q('.tk-box')) q('.tk-box').onchange = function () { l.boxed = this.checked; refreshStyles(); save(); renderStack(); toast(l.boxed ? '⬚ confined to the media box' : '⬚ full-canvas layer'); };
      if (q('.tk-mute')) q('.tk-mute').onchange = function () { l.mute = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.tk-mirror')) q('.tk-mirror').onchange = function () { l.mirror = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.filt')) q('.filt').onchange = function () { l.filter = this.value; refreshStyles(); save(); };
      if (q('.tk-mic')) q('.tk-mic').onchange = function () { l.mic = this.checked; regrab(l); save(); renderStack(); toast(l.mic ? '🎙 audio on' : '🎙 audio off'); };
      if (q('.tk-facing')) q('.tk-facing').onchange = function () { l.facing = this.checked ? 'environment' : 'user'; regrab(l); save(); renderStack(); };
      if (q('.tk-share')) q('.tk-share').onchange = function () {
        l.share = this.checked;
        if (l.share) { layers.forEach(function (x) { if (x !== l) x.share = false; });   // one shared source at a time
          if (root.DevtermStream && l._stream) { root.DevtermStream.publish(l._stream); toast('📡 sharing to the room — everyone sees it'); }
          else toast('📡 stream not ready — toggle again in a moment'); }
        else { if (root.DevtermStream) root.DevtermStream.unpublish(); toast('📡 stopped sharing'); }
        renderStack();
      };
      if (q('.sc')) { q('.sc').oninput = function () { l.scale = this.value / 100; q('.scv').textContent = this.value + '%'; refreshStyles(); }; q('.sc').onchange = save; }
      if (q('.lk')) q('.lk').onchange = function () { l.link = this.value.trim().slice(0, 300); if (l.link && !/^https?:\/\//i.test(l.link)) l.link = 'https://' + l.link; this.value = l.link; refreshStyles(); save(); if (l.link && !l.interact) toast('🔗 saved — tick 🖱 interact to make it clickable'); };
      if (q('.tk-pulse')) q('.tk-pulse').onchange = function () { l.pulse = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.pspd')) { q('.pspd').oninput = function () { l.pulseSpd = this.value / 10; this.title = 'pulse cycle ' + l.pulseSpd + 's'; refreshStyles(); }; q('.pspd').onchange = save; }
      if (q('.tk-spin')) q('.tk-spin').onchange = function () { l.spin = this.checked; refreshStyles(); save(); renderStack(); };
      if (q('.sspd')) { q('.sspd').oninput = function () { l.spinSpd = this.value / 10; this.title = 'rotation period ' + l.spinSpd + 's'; refreshStyles(); }; q('.sspd').onchange = save; }
      d.querySelector('.up').onclick = function () { var j = moveIdx(layers.length, idx, 1); if (j !== idx) { layers.splice(idx, 1); layers.splice(j, 0, l); renderStack(); refreshStyles(); } };
      d.querySelector('.dn').onclick = function () { var j = moveIdx(layers.length, idx, -1); if (j !== idx) { layers.splice(idx, 1); layers.splice(j, 0, l); renderStack(); refreshStyles(); } };
      d.querySelector('.del').onclick = function () { stopStream(l); layers.splice(idx, 1); renderStack(); renderStage(); };
      return d;
    }
    function addLayer(type, url, name) {
      var l = normLayer({ id: 'L' + Date.now() % 1e7, name: name || type, type: type, url: url });
      if (!l) return;
      layers.push(l); renderStack(); renderStage(); stage.classList.add('on');
      toast('+ layer: ' + l.name);
    }

    // ⇪ media → the proven public uploader (persistent /uploads URL, same as /layers/)
    document.getElementById('dtc-up').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/*,.gif';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > 80 * 1024 * 1024) { toast('too big (max 80MB)'); return; }
        toast('uploading ' + f.name + '…');
        var r = new FileReader();
        r.onload = function () {
          var b64 = String(r.result).split(',')[1];
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: b64 }) })
            .then(function (x) { return x.json(); })
            .then(function (j) { if (j && j.url) addLayer(/^video\//.test(f.type) ? 'video' : 'image', j.url, f.name.slice(0, 32)); else toast('upload failed'); })
            .catch(function () { toast('upload error'); });
        };
        r.readAsDataURL(f);
      };
      inp.click();
    };
    // 🎵 music/audio → upload → an audio layer (volume + loop; a small draggable 🎵 badge on the stage)
    document.getElementById('dtc-music').onclick = function () {
      var inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*';
      inp.onchange = function () {
        var f = inp.files && inp.files[0]; if (!f) return;
        if (f.size > 80 * 1024 * 1024) { toast('too big (max 80MB)'); return; }
        toast('uploading ' + f.name + '…');
        var r = new FileReader();
        r.onload = function () {
          var b64 = String(r.result).split(',')[1];
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: f.name, mime: f.type, dataBase64: b64 }) })
            .then(function (x) { return x.json(); })
            .then(function (j) { if (j && j.url) { addLayer('audio', j.url, f.name.slice(0, 32)); toast('🎵 track added — 🔉 volume + ∞ loop in its row'); } else toast('upload failed'); })
            .catch(function () { toast('upload error'); });
        };
        r.readAsDataURL(f);
      };
      inp.click();
    };
    // 📷 webcam / 🖥 screen — LIVE stream layers (session-only; the button click IS the gesture
    // getUserMedia/getDisplayMedia needs). They save as placeholders that re-open on a ▶ click.
    document.getElementById('dtc-cam').onclick = function () { addLayer('webcam'); toast('📷 opening camera — ⇄ mirror · 🎙 mic · 🔄 back-cam in its row'); };
    document.getElementById('dtc-screen').onclick = function () { addLayer('screen'); toast('🖥 pick a window/screen to share'); };
    // 🜃 web layer — YouTube/Vimeo/Twitch links auto-transform to their FRAMEABLE embed
    // player (raw watch pages send X-Frame-Options:deny and show nothing) with autoplay+
    // loop+sound on, full-canvas, interact pre-ticked so one tap starts sound if the
    // browser gates unmuted autoplay.
    document.getElementById('dtc-web').onclick = function () {
      var u = prompt('🜃 embed a website / video URL as a layer (YouTube · Vimeo · Twitch · any site):'); if (!u) return;
      u = u.trim(); if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
      try { new URL(u); } catch (e) { toast('not a valid URL'); return; }
      var emb = embedURL(u), isPlayer = emb !== u || /\/embed\//.test(u);
      addLayer('web', emb, u.replace(/^https?:\/\//, '').slice(0, 32));
      if (isPlayer) {
        var l = layers[layers.length - 1];
        l.interact = true; l.boxed = false;              // full expand + controllable player
        renderStack(); refreshStyles();
        toast('▶ player embedded full-canvas — if sound is gated, one tap on it starts audio');
      }
    };
    // 👁 stage on/off (visuals over the terminal)
    document.getElementById('dtc-stagetog').onclick = function () {
      var on = stage.classList.toggle('on');
      try { localStorage.setItem('dtc_stage_on', on ? '1' : '0'); } catch (e) {}
      toast(on ? '🎚 composite ON over the terminal' : '🎚 composite hidden');
    };
    panel.querySelector('.x').onclick = function () {
      panel.classList.remove('dtc-show');
      try { localStorage.setItem('dtc_panel_hidden', '1'); } catch (e) {}   // stays closed until 🎚
    };
    // — minimise / ⛶ maximise: one clear glowing button (remembers across reloads)
    var mnBtn = panel.querySelector('.mn');
    function setMin(min) {
      panel.classList.toggle('dtc-min', min);
      mnBtn.textContent = min ? '⛶' : '—';
      mnBtn.title = min ? 'maximise' : 'minimise';
      try { localStorage.setItem('dtc_panel_min', min ? '1' : '0'); } catch (e) {}
    }
    // pointerdown must NOT reach the drag-grip: __dtDrag pointer-captures the header, which
    // retargets the click to the grip and silently eats mn/x clicks (the broken-minimise bug)
    mnBtn.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    panel.querySelector('.x').addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    mnBtn.onclick = function (e) { e.stopPropagation(); setMin(!panel.classList.contains('dtc-min')); };
    // tapping ANYWHERE on the minimised title bar maximises (natural phone gesture) —
    // unless the tap was actually a drag (track pointer travel on the grip)
    var _gripDown = null;
    panel.querySelector('#dtc-grip').addEventListener('pointerdown', function (e) { _gripDown = { x: e.clientX, y: e.clientY }; });
    panel.querySelector('#dtc-grip').addEventListener('click', function (e) {
      if (e.target === mnBtn || e.target.classList.contains('x')) return;
      if (_gripDown && (Math.abs(e.clientX - _gripDown.x) + Math.abs(e.clientY - _gripDown.y)) > 8) return; // was a drag
      if (panel.classList.contains('dtc-min')) setMin(false);
    });
    // first-ever visit: OUT by default but MINIMISED — visible title bar, terminal unobscured
    try { if (localStorage.getItem('dtc_panel_min') === null) localStorage.setItem('dtc_panel_min', '1'); } catch (e) {}
    try { setMin(localStorage.getItem('dtc_panel_min') === '1'); } catch (e) {}
    // ✦ context wishlist — same origin-stamped contract as every other module
    document.getElementById('dtc-wish').onclick = function () {
      var t = prompt('✦ wish an upgrade for the compositor (' + layers.length + ' layers up):'); if (!t || !t.trim()) return;
      fetch('/api/wishlist', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ agent: 'devterm', text: t.trim().slice(0, 300), priority: 3, source: 'devterm-compositor',
          tags: ['compositor'],
          context: { origin: 'devterm-compositor', module: 'devterm-compositor', ui: 'layer-stack', why: 'wished while compositing (' + layers.length + ' layers)', where: '/devterm', by: 'devterm', route: 'council' } }) })
        .then(function (r) { return r.json(); })
        .then(function () { toast('✦ wish on the tree'); })
        .catch(function () { toast('wish failed (offline?)'); });
    };

    // cross-tab live sync with /layers/ (same key) — edit there, see it here
    window.addEventListener('storage', function (e) {
      if (e.key !== LS) return;
      load(); renderStack(); renderStage();
    });

    // 🎚 launcher into the pod (same adoption pattern as the 💓 heartbeat button)
    var btn = document.createElement('button'); btn.id = 'dt-compositor'; btn.textContent = '🎚';
    btn.title = 'LAYER STACK — composite media + live sites over the terminal';
    function place(tries) {
      var pod = document.getElementById('dt-pod');
      if (pod) { var tog = document.getElementById('dt-pod-tog'); pod.insertBefore(btn, tog || null); }
      else if ((tries || 0) < 30) { setTimeout(function () { place((tries || 0) + 1); }, 250); }
      else { btn.style.cssText = 'position:fixed;left:14px;top:14px;z-index:2147483646;cursor:pointer;background:#07110b;color:#39ff88;border:2px solid #1a7a44;border-radius:11px;font-size:15px;padding:7px 10px;'; document.body.appendChild(btn); }
    }
    place(0);
    btn.addEventListener('click', function () {
      var show = !panel.classList.contains('dtc-show');
      panel.classList.toggle('dtc-show', show);
      try { localStorage.setItem('dtc_panel_hidden', show ? '0' : '1'); } catch (e) {}
      if (show) { load(); renderStack(); renderStage(); if (layers.length) stage.classList.add('on'); }
    });

    // drag the panel by its header (shared helper from devterm-mobile if present)
    if (root.__dtDrag) { try { root.__dtDrag(panel, panel.querySelector('#dtc-grip'), 'dtc_panel_pos'); } catch (e) {} }

    // boot: local cache first (instant + offline), then the SERVER composition wins (the
    // shared comp every user sees). Then poll — teammates' edits arrive live.
    load(); renderStage();
    function adopt(note) {
      _adopting = true;
      try { renderStack(); renderStage(); try { localStorage.setItem(LS, JSON.stringify(layers)); } catch (e) {} } finally { _adopting = false; }
      if (layers.length) stage.classList.add('on');
      if (note) toast('🎚 composition updated (' + layers.length + ' layers)');
    }
    serverLoad(true).then(function (adopted) { if (adopted) adopt(false); });
    setInterval(function () {
      serverLoad(true).then(function (adopted) { if (adopted) adopt(true); });
    }, 9000);
    try { if (localStorage.getItem('dtc_stage_on') === '1' && layers.length) stage.classList.add('on'); } catch (e) {}
    try { if (localStorage.getItem('dtc_panel_hidden') !== '1') { renderStack(); panel.classList.add('dtc-show'); } } catch (e) {}

    // ── multi-user video mesh bridge (devterm-stream.js) — a peer's shared cam/screen becomes a
    // live layer everyone sees; peers leaving remove theirs. Remote layers never persist (serverSave
    // filters type 'remote'). Publishing MY cam/screen is a per-layer 📡 toggle (row).
    function addRemoteLayer(pid, stream) {
      var id = 'remote-' + pid;
      var ex = layers.filter(function (x) { return x.id === id; })[0];
      if (ex) { ex._stream = stream; renderStage(); return; }
      var l = normLayer({ id: id, name: '📡 ' + String(pid).slice(0, 6), type: 'remote', url: 'live:remote' });
      if (!l) return; l._stream = stream; l._pid = pid;
      layers.push(l); renderStack(); renderStage(); stage.classList.add('on');
      toast('📡 ' + l.name + ' joined the stage');
    }
    function removeRemoteLayer(pid) {
      var i = -1; layers.forEach(function (x, k) { if (x.id === 'remote-' + pid) i = k; });
      if (i >= 0) { layers.splice(i, 1); renderStack(); renderStage(); }
    }
    if (root.DevtermStream) {
      root.DevtermStream.onStream = function (pid, stream) { addRemoteLayer(pid, stream); };
      root.DevtermStream.onGone = function (pid) { removeRemoteLayer(pid); };
      try { root.DevtermStream.start(); } catch (e) {}
    }

    // ── 🎵 MUSIC PLAYER — a movable media-player over the audio layers, multiuser-realtime.
    // play/pause/volume/seek sync to every peer INSTANTLY over the mesh data channel + persist in
    // the shared comp (so late-joiners catch up). startedAt phase-aligns the loop across users.
    var mp = document.getElementById('dtc-music');   // reuse-or-create (idempotent — never a duplicate panel)
    if (!mp) {
      mp = document.createElement('div'); mp.id = 'dtc-music'; mp.style.cssText =
        'position:fixed;left:14px;top:80px;z-index:9160;width:240px;display:none;background:#0b160fee;border:1px solid #2f8f57;'
        + 'border-radius:11px;padding:0 0 9px;font:11px ui-monospace,monospace;color:#b9ffd6;box-shadow:0 8px 26px #000a;backdrop-filter:blur(6px);';
      document.body.appendChild(mp);
    }
    function musicSync(l, broadcast) {   // persist + (optionally) realtime-broadcast one track's state
      save();
      if (broadcast !== false && root.DevtermStream && root.DevtermStream.sendData)
        root.DevtermStream.sendData({ t: 'music', id: l.id, playing: l.playing, startedAt: l.startedAt, vol: l.vol });
    }
    function fmtT(s) { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + ('0' + (s % 60)).slice(-2); }
    function renderMusic() {
      var auds = layers.filter(function (l) { return l.type === 'audio'; });
      if (!auds.length) { mp.style.display = 'none'; return; }
      mp.style.display = 'block';
      var allPlaying = auds.every(function (l) { return l.playing !== false; });
      var h = '<div id="dtc-mgrip" style="cursor:grab;user-select:none;padding:7px 10px;border-bottom:1px solid #1c3a26;display:flex;justify-content:space-between;align-items:center">'
        + '<b style="color:#39ff88">🎵 music</b><span><button class="mall" style="background:#123;border:1px solid #2f8f57;color:#b9ffd6;border-radius:5px;cursor:pointer;padding:2px 7px">' + (allPlaying ? '⏸ all' : '▶ all') + '</button></span></div>'
        + '<div style="padding:8px 10px 0;display:flex;flex-direction:column;gap:9px">';
      auds.forEach(function (l) {
        h += '<div class="mrow" data-id="' + l.id + '">'
          + '<div style="display:flex;align-items:center;gap:6px"><button class="mpp" style="background:none;border:0;color:#39ff88;font-size:14px;cursor:pointer">' + (l.playing !== false ? '⏸' : '▶') + '</button>'
          + '<span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="' + String(l.name).replace(/"/g, '&quot;') + '">' + String(l.name).slice(0, 22) + '</span></div>'
          + '<div style="display:flex;align-items:center;gap:5px;margin-top:3px">🔉<input type="range" class="mvol" min="0" max="100" value="' + Math.round((l.vol == null ? 1 : l.vol) * 100) + '" style="flex:1;accent-color:#39ff88;height:11px"></div>'
          + '<div style="display:flex;align-items:center;gap:5px;margin-top:2px"><input type="range" class="mseek" min="0" max="1000" value="0" style="flex:1;accent-color:#6fd8ff;height:9px"><span class="mtime" style="color:#6e9e80;min-width:66px;text-align:right">0:00</span></div>'
          + '</div>';
      });
      h += '</div>';
      mp.innerHTML = h;
      // master play/pause
      mp.querySelector('.mall').onclick = function () { var np = !allPlaying; var now = Date.now(); auds.forEach(function (l) { l.playing = np; if (np) l.startedAt = now; musicSync(l, false); }); if (root.DevtermStream && root.DevtermStream.sendData) auds.forEach(function (l) { root.DevtermStream.sendData({ t: 'music', id: l.id, playing: l.playing, startedAt: l.startedAt, vol: l.vol }); }); refreshStyles(); renderMusic(); };
      Array.prototype.forEach.call(mp.querySelectorAll('.mrow'), function (row) {
        var l = layers.filter(function (x) { return x.id === row.dataset.id; })[0]; if (!l) return;
        row.querySelector('.mpp').onclick = function () { l.playing = (l.playing === false); if (l.playing) l.startedAt = Date.now(); musicSync(l); refreshStyles(); renderMusic(); };
        row.querySelector('.mvol').oninput = function () { l.vol = this.value / 100; refreshStyles(); };
        row.querySelector('.mvol').onchange = function () { musicSync(l); };
        row.querySelector('.mseek').onchange = function () { var au = audioEl(l); if (au && au.duration) { au.currentTime = (this.value / 1000) * au.duration; l.startedAt = Date.now() - au.currentTime * 1000; musicSync(l); } };
      });
      var grip = mp.querySelector('#dtc-mgrip'); if (grip) dragPanel(mp, grip);
    }
    function audioEl(l) { var d = stage.querySelector('.dtc-layer[data-id="' + l.id + '"]'); return d ? d.querySelector('audio') : null; }
    function dragPanel(el, grip) {
      if (grip._d) return; grip._d = 1; var drag = null;
      grip.addEventListener('pointerdown', function (e) { if (e.target.closest('button,input')) return; var r = el.getBoundingClientRect(); drag = { x: e.clientX - r.left, y: e.clientY - r.top }; try { grip.setPointerCapture(e.pointerId); } catch (x) {} });
      grip.addEventListener('pointermove', function (e) { if (!drag) return; el.style.left = Math.max(0, e.clientX - drag.x) + 'px'; el.style.top = Math.max(0, e.clientY - drag.y) + 'px'; });
      grip.addEventListener('pointerup', function () { drag = null; });
    }
    // live progress bars for playing tracks (throttled, 1/s — never per-frame)
    setInterval(function () {
      if (mp.style.display === 'none') return;
      Array.prototype.forEach.call(mp.querySelectorAll('.mrow'), function (row) {
        var l = layers.filter(function (x) { return x.id === row.dataset.id; })[0]; if (!l) return;
        var au = audioEl(l); var seek = row.querySelector('.mseek'), tm = row.querySelector('.mtime');
        if (au && au.duration && isFinite(au.duration)) { if (seek && document.activeElement !== seek) seek.value = Math.round((au.currentTime / au.duration) * 1000); if (tm) tm.textContent = fmtT(au.currentTime) + ' / ' + fmtT(au.duration); }
      });
    }, 1000);

    if (root.DevtermStream) {
      root.DevtermStream.onStream = function (pid, stream) { addRemoteLayer(pid, stream); };
      root.DevtermStream.onGone = function (pid) { removeRemoteLayer(pid); };
      root.DevtermStream.onData = function (pid, o) {   // realtime control from a peer
        if (o && o.t === 'music') { var l = layers.filter(function (x) { return x.id === o.id; })[0];
          if (l) { if (typeof o.playing === 'boolean') l.playing = o.playing; if (typeof o.startedAt === 'number') l.startedAt = o.startedAt; if (typeof o.vol === 'number') l.vol = o.vol; refreshStyles(); renderMusic(); } }
      };
      try { root.DevtermStream.start(); } catch (e) {}
    }
    renderMusic();

    root.DevtermCompositor = { addLayer: addLayer, layers: function () { return layers; }, normLayer: normLayer, moveIdx: moveIdx, addRemoteLayer: addRemoteLayer, removeRemoteLayer: removeRemoteLayer, renderMusic: renderMusic };
  });
})(typeof window !== 'undefined' ? window : globalThis);
