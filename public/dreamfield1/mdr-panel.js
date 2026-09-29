/* mdr-panel.js — 📻 MDR (Mutual Dream Radio): the comms deck, sci-fi glassmorphism.
 *
 * P3: focused-target terminal layout (adapting the Unified Comms Terminal spec to vanilla JS):
 *   LEFT    — focus card: portrait + name + EXP/SKILL/CLASS/ELEMENT + coherence (orange) / PING (cyan)
 *   TOP-RT  — tactical radar (cyan rings + sweep, YOU center, per-character blips) + TARGET/DIST/VECTOR
 *   CENTER  — comms field (chat log) with typing indicator + wide tactile RESPOND + type-back
 *   COMPACT — the one-call-at-a-time radio popup (unchanged core, recolored)
 * Signals: cyan = human/active/friendly; orange/magenta = NPC low-coherence / warning.
 * Sounds: tiny WebAudio synth chirps (button press, signal-lost static) — no assets, gesture-gated.
 */
(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    root.MDRPanel = { boot: function () {} };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.MDRPanel;
    return;
  }

  var CSS =
    '.mdr-crt{position:fixed;left:14px;top:14px;z-index:60;width:430px;max-width:96vw;padding:12px 13px 11px;' +
    'background:rgba(6,12,24,.42);color:#eaf2ff;font-family:"Rajdhani","Segoe UI",system-ui,sans-serif;' +
    'border:1px solid rgba(0,230,255,.28);border-radius:4px;box-shadow:0 0 0 1px rgba(0,230,255,.08),0 0 18px rgba(0,230,255,.18),0 10px 40px rgba(2,6,18,.6),inset 0 0 50px rgba(0,230,255,.05);' +
    'backdrop-filter:blur(14px) saturate(140%);transition:width .18s ease;}\n' +
    // hologram texture: faint scanlines + hex hint
    '.mdr-crt::before{content:"";position:absolute;inset:0;pointer-events:none;z-index:5;border-radius:4px;' +
    'background:repeating-linear-gradient(0deg,rgba(0,230,255,.03) 0,rgba(0,230,255,.03) 1px,transparent 1px,transparent 3px);}\n' +
    '.mdr-crt::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:6;border-radius:4px;background:radial-gradient(ellipse at 50% 20%,transparent 60%,rgba(2,6,18,.4) 100%);}\n' +
    // chamfered corner accents
    '.mdr-c{position:absolute;width:12px;height:12px;pointer-events:none;z-index:9;}\n' +
    '.mdr-c.tl{top:-1px;left:-1px;border-top:2px solid #00e6e6;border-left:2px solid #00e6e6;}\n' +
    '.mdr-c.tr{top:-1px;right:-1px;border-top:2px solid #b46eff;border-right:2px solid #b46eff;}\n' +
    '.mdr-c.bl{bottom:-1px;left:-1px;border-bottom:2px solid #b46eff;border-left:2px solid #b46eff;}\n' +
    '.mdr-c.br{bottom:-1px;right:-1px;border-bottom:2px solid #00e6e6;border-right:2px solid #00e6e6;}\n' +
    // header
    '.mdr-hed{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(0,230,255,.2);padding-bottom:7px;margin-bottom:9px;position:relative;z-index:8;}\n' +
    '.mdr-ttl{font-weight:700;letter-spacing:2.5px;font-size:13px;text-transform:uppercase;color:#eaf6ff;text-shadow:0 0 8px rgba(0,230,255,.7),0 0 2px #00e6e6;}\n' +
    '.mdr-chan{color:#00e6e6;font-size:10px;letter-spacing:2px;margin-left:5px;opacity:.85;}\n' +
    '.mdr-hb{display:flex;gap:5px;align-items:center;}\n' +
    '.mdr-ax{display:flex;gap:8px;font-size:9px;letter-spacing:1.5px;color:rgba(200,235,255,.5);text-transform:uppercase;}\n' +
    '.mdr-ax b{color:#00e6e6;font-weight:600;}\n' +
    '.mdr-ax .stag b{color:#ff8a3d;}\n' +
    '.mdr-cmp{background:rgba(0,230,255,.08);border:1px solid rgba(0,230,255,.5);color:#00e6e6;border-radius:2px;font-size:11px;padding:2px 7px;cursor:pointer;letter-spacing:1px;clip-path:polygon(4px 0,100% 0,100% calc(100% - 4px),calc(100% - 4px) 100%,0 100%,0 4px);}\n' +
    '.mdr-cmp:hover{background:rgba(0,230,255,.2);}\n' +
    // main grid: left focus + right radar, then comms below
    '.mdr-grid{display:flex;gap:11px;position:relative;z-index:8;}\n' +
    // focus card (left)
    '.mdr-focus{flex:0 0 150px;border:1px solid rgba(0,230,255,.18);border-radius:3px;background:rgba(0,230,255,.05);padding:8px;display:flex;flex-direction:column;gap:6px;clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,0 100%);}\n' +
    '.mdr-foc-pic{height:92px;display:flex;align-items:center;justify-content:center;font-size:44px;border:1px solid rgba(0,230,255,.3);border-radius:3px;background:rgba(2,8,14,.7);overflow:hidden;position:relative;box-shadow:inset 0 0 16px rgba(0,230,255,.14);}\n' +
    '.mdr-foc-pic img{width:100%;height:100%;object-fit:cover;display:block;}\n' +
    '.mdr-foc-pic::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.1) 0,rgba(0,0,0,.1) 1px,transparent 1px,transparent 3px);}\n' +
    '.mdr-foc-name{color:#fff;font-size:13px;font-weight:700;letter-spacing:1.5px;text-align:center;background:rgba(0,230,255,.1);border:1px solid rgba(0,230,255,.3);border-radius:12px;padding:2px 6px;}\n' +
    '.mdr-stats{display:grid;grid-template-columns:1fr 1fr;gap:3px;font-size:8px;}\n' +
    '.mdr-stat{border:1px solid rgba(0,230,255,.16);border-radius:2px;padding:3px 4px;background:rgba(0,230,255,.04);}\n' +
    '.mdr-stat .k{color:rgba(200,235,255,.5);letter-spacing:1px;display:block;}\n' +
    '.mdr-stat .v{color:#7fe9e9;font-weight:700;font-size:10px;}\n' +
    '.mdr-stat.low .v{color:#ff8a3d;}\n' +
    '.mdr-coh-row{display:flex;align-items:center;gap:5px;margin-top:1px;}\n' +
    '.mdr-coh-row .bar{flex:1;height:4px;background:rgba(0,230,255,.12);border:1px solid rgba(0,230,255,.2);border-radius:2px;overflow:hidden;}\n' +
    '.mdr-coh-row .bar i{display:block;height:100%;background:linear-gradient(90deg,#00e6e6,#7fb4ff);}\n' +
    '.mdr-coh-row .bar i.low{background:linear-gradient(90deg,#ff8a3d,#ff5500);}\n' +
    '.mdr-coh-row .val{color:#7fe9e9;font-size:9px;width:20px;text-align:right;}\n' +
    '.mdr-coh-row .val.low{color:#ff8a3d;}\n' +
    '.mdr-upd{position:absolute;top:2px;right:2px;font-size:9px;cursor:pointer;opacity:.7;background:rgba(2,8,14,.75);border-radius:2px;padding:2px 3px;z-index:2;}\n' +
    '.mdr-upd:hover{opacity:1;color:#00e6e6;}\n' +
    // radar (right)
    '.mdr-rt{flex:1;display:flex;flex-direction:column;gap:6px;min-width:0;}\n' +
    '.mdr-radar{height:118px;display:flex;justify-content:center;position:relative;}\n' +
    '.mdr-radar canvas{width:118px;height:118px;display:block;}\n' +
    '.mdr-radar .mdr-you{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);color:#fff;font-size:9px;letter-spacing:1px;text-align:center;line-height:1.1;text-shadow:0 0 6px #00e6e6;}\n' +
    '.mdr-ro{ border:1px solid rgba(0,230,255,.16);border-radius:2px;background:rgba(2,8,14,.5);padding:5px 7px;font-size:9px;letter-spacing:1px;color:rgba(200,235,255,.75);line-height:1.5;font-family:inherit;}\n' +
    '.mdr-ro b{color:#00e6e6;}\n' +
    '.mdr-ro .lost{color:#ff8a3d;animation:mdrblink 1s steps(2,start) infinite;}\n' +
    // comms field
    '.mdr-comm{position:relative;z-index:8;margin-top:9px;}\n' +
    '.mdr-chead{display:flex;justify-content:space-between;font-size:9px;letter-spacing:1.5px;color:rgba(200,235,255,.55);margin-bottom:4px;text-transform:uppercase;}\n' +
    '.mdr-chead .ok{color:#7fe9e9;}\n' +
    '.mdr-chead .ai{color:#ff8a3d;}\n' +
    '.mdr-log{border:1px solid rgba(0,230,255,.18);border-radius:3px;background:rgba(2,8,14,.5);height:104px;overflow-y:auto;padding:6px 8px;font-size:10px;line-height:1.5;}\n' +
    '.mdr-log.static{background-image:repeating-linear-gradient(0deg,rgba(255,138,61,.06) 0,rgba(255,138,61,.06) 1px,transparent 1px,transparent 2px);}\n' +
    '.mdr-log .ln{white-space:pre-wrap;word-break:break-word;color:rgba(230,244,255,.88);text-shadow:0 0 3px rgba(0,230,255,.15);}\n' +
    '.mdr-log .who{color:#ffb347;}\n' +
    '.mdr-log .you{color:#7fe9e9;}\n' +
    '.mdr-log .sys{color:rgba(200,235,255,.5);font-style:italic;}\n' +
    '.mdr-log .hum{color:#00e6e6;}\n' +
    '.mdr-typing{font-size:9px;color:#ff8a3d;letter-spacing:1.5px;height:14px;margin-top:3px;font-style:italic;}\n' +
    '.mdr-typing .gear{display:inline-block;animation:mdrspin 1.2s linear infinite;}\n' +
    '@keyframes mdrspin{to{transform:rotate(360deg)}}\n' +
    // verbs + respond + type
    '.mdr-verbs{position:relative;z-index:8;display:flex;flex-wrap:wrap;gap:4px;margin-top:7px;}\n' +
    '.mdr-verbs button{flex:1 0 auto;font-family:inherit;font-size:9px;letter-spacing:1.5px;color:#cfeff5;background:linear-gradient(135deg,rgba(0,180,220,.16),rgba(120,80,255,.16));border:1px solid rgba(0,230,255,.4);border-radius:2px;padding:5px 6px;cursor:pointer;min-height:27px;text-transform:uppercase;clip-path:polygon(5px 0,100% 0,100% calc(100% - 5px),calc(100% - 5px) 100%,0 100%,0 5px);transition:transform .05s;}\n' +
    '.mdr-verbs button:hover{background:linear-gradient(135deg,rgba(0,180,220,.34),rgba(120,80,255,.34));border-color:#00e6e6;color:#fff;}\n' +
    '.mdr-verbs button:active{transform:translateY(1px);}\n' +
    '.mdr-type{position:relative;z-index:8;display:flex;gap:6px;margin-top:7px;}\n' +
    '.mdr-type input{flex:1;font-family:inherit;font-size:12px;color:#fff;background:rgba(2,8,14,.6);border:1px solid rgba(0,230,255,.3);border-radius:2px;padding:7px 9px;outline:none;min-height:32px;caret-color:#00e6e6;}\n' +
    '.mdr-type input::placeholder{color:rgba(200,235,255,.35);}\n' +
    '.mdr-resp{flex:0 0 118px;font-family:inherit;font-size:11px;font-weight:700;letter-spacing:2px;color:#001418;background:linear-gradient(180deg,#39f0f0,#00b4c4);border:1px solid #00e6e6;border-radius:2px;cursor:pointer;text-transform:uppercase;box-shadow:0 3px 0 rgba(0,140,160,.9),0 0 14px rgba(0,230,255,.35);transition:all .05s;clip-path:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);}\n' +
    '.mdr-resp:hover{background:linear-gradient(180deg,#5ef6f6,#00d2e0);}\n' +
    '.mdr-resp:active{transform:translateY(3px);box-shadow:0 0 0 rgba(0,140,160,.9),0 0 18px rgba(0,230,255,.5);}\n' +
    '.mdr-resp:disabled{opacity:.35;cursor:default;background:#223;border-color:#445;box-shadow:none;color:#889;}\n' +
    // compact (one call at a time)
    '.mdr-crt.mdr-compact{width:320px;padding:11px;}\n' +
    '.mdr-crt.mdr-compact .mdr-full{display:none;}\n' +
    '.mdr-compact-body{display:none;position:relative;z-index:8;}\n' +
    '.mdr-compact .mdr-compact-body{display:block;}\n' +
    '.mdr-call-head{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(0,230,255,.2);padding-bottom:6px;margin-bottom:8px;}\n' +
    '.mdr-call-tag{color:#ff8a3d;font-size:9px;letter-spacing:2px;text-transform:uppercase;text-shadow:0 0 6px rgba(255,138,61,.6);}\n' +
    '.mdr-call-close{background:none;border:1px solid rgba(0,230,255,.35);color:#eaf6ff;border-radius:2px;font-size:11px;padding:1px 6px;cursor:pointer;}\n' +
    '.mdr-call-main{display:flex;gap:10px;align-items:flex-start;}\n' +
    '.mdr-call-pic{flex:0 0 160px;height:160px;display:flex;align-items:center;justify-content:center;font-size:64px;border:1px solid rgba(0,230,255,.35);border-radius:3px;background:rgba(2,8,14,.6);overflow:hidden;position:relative;box-shadow:inset 0 0 18px rgba(0,230,255,.14);clip-path:polygon(0 0,calc(100% - 16px) 0,100% 16px,100% 100%,0 100%);}\n' +
    '.mdr-call-pic img{width:100%;height:100%;object-fit:cover;display:block;}\n' +
    '.mdr-call-pic::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(0,0,0,.1) 0,rgba(0,0,0,.1) 1px,transparent 1px,transparent 3px);}\n' +
    '.mdr-call-info{flex:1;min-width:0;display:flex;flex-direction:column;gap:5px;}\n' +
    '.mdr-call-name{color:#fff;font-size:15px;font-weight:700;letter-spacing:2px;}\n' +
    '.mdr-call-num{color:#00e6e6;font-size:11px;}\n' +
    '.mdr-call-role{color:rgba(200,235,255,.55);font-size:10px;letter-spacing:1px;text-transform:uppercase;}\n' +
    '.mdr-call-msg{color:rgba(230,244,255,.9);font-size:12px;line-height:1.5;margin-top:2px;}\n' +
    '.mdr-call-verbs{display:flex;flex-wrap:wrap;gap:4px;margin-top:6px;}\n' +
    '.mdr-call-verbs button{font-family:inherit;font-size:10px;letter-spacing:1.5px;color:#7fe9e9;background:rgba(0,230,255,.08);border:1px solid rgba(0,230,255,.4);border-radius:2px;padding:4px 7px;cursor:pointer;text-transform:uppercase;clip-path:polygon(4px 0,100% 0,100% calc(100% - 4px),calc(100% - 4px) 100%,0 100%,0 4px);}\n' +
    '.mdr-call-verbs button:hover{background:rgba(0,230,255,.2);border-color:#00e6e6;}\n' +
    '.mdr-prog{height:2px;background:rgba(0,230,255,.12);border-radius:1px;margin-top:9px;overflow:hidden;position:relative;z-index:8;}\n' +
    '.mdr-prog i{display:block;height:100%;width:0;background:linear-gradient(90deg,#00e6e6,#ff8a3d);animation:mdrprog 7s linear forwards;}\n' +
    '@keyframes mdrprog{from{width:0}to{width:100%}}\n' +
    '.mdr-crt.mdr-alert{border-color:#ff4655;box-shadow:0 0 0 1px rgba(255,70,85,.35),0 0 32px rgba(255,70,85,.55),inset 0 0 60px rgba(255,70,85,.16);animation:mdrflash .4s steps(2,start) 6;}\n' +
    '.mdr-banner{position:relative;z-index:8;margin-top:6px;border:1px solid #ff4655;background:rgba(255,70,85,.14);color:#ffd7db;font-size:9px;letter-spacing:1.5px;padding:4px 7px;border-radius:2px;text-transform:uppercase;text-shadow:0 0 6px rgba(255,70,85,.7);animation:mdrblink .8s steps(2,start) infinite;}\n' +
    '@keyframes mdrflash{0%{background:rgba(46,10,16,.82)}100%{background:rgba(6,12,24,.42)}}\n' +
    '.mdr-foc-pic.calm{animation:mdrcalm 4s ease-in-out infinite;}\n' +
    '.mdr-foc-pic.glitch,.mdr-call-pic.glitch{animation:mdrglitch .4s steps(2,start) infinite;}\n' +
    '@keyframes mdrcalm{0%,100%{box-shadow:inset 0 0 14px rgba(0,230,255,.12)}50%{box-shadow:inset 0 0 22px rgba(0,230,255,.3)}}\n' +
    '@keyframes mdrglitch{0%,100%{transform:translate(0,0)}25%{transform:translate(-1px,1px)}50%{transform:translate(1px,-1px)}75%{transform:translate(-1px,-1px)}}\n' +
    '@keyframes mdrblink{to{visibility:hidden}}\n';

  var VERBS = ['ACK', 'WISH', 'VERIFY', 'FOLLOW', 'RESCUE'];
  var POLL_MS = 12000;
  var CALL_MS = 7000;
  var KM_PER_UNIT = 63.71;            // golden thread: 1 field unit = 63.71 km

  var CALL_LINES = {
    percy: "Got eyes on the honeypot — reads a white speck at 90°. Give it glow so we find it, not hunt it.",
    xela: "Hull holding. Crew channel open — standing by for a heading.",
    honeypot: "Wandering a near-black scene. Floating geometry, no anchor. The field tastes cold.",
    alethia: "The tree has unanswered wishes. Someone should tend it.",
    drxr: "Render diagnostics: shader light reads cold. Recommend a lighting pass.",
    merlin: "The dream's heading is steady. Hold it through the fear."
  };

  var _data = null, _focus = 'percy', _roster = [], _humans = [], _humanFocus = null, _myName = '', _direct = false, _pingMs = null, _pingSentAt = 0, _pingSamples = [], _lastChaos = null, _lastHumans = 0, _lastCoh = {}, _dream = null, _ffEmotion = null, _ffOnline = false;

  // ── tiny WebAudio synth chirps (no assets; lazily created on first gesture) ──
  var _ac = null;
  function ac() { if (!_ac) { try { _ac = new (root.AudioContext || root.webkitAudioContext)(); } catch (e) { } } return _ac; }
  function clunk() { var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(); o.type = 'square'; o.frequency.setValueAtTime(140, a.currentTime); o.frequency.exponentialRampToValueAtTime(60, a.currentTime + .09); g.gain.setValueAtTime(.07, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .12); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + .12); }
  function chirp() { var a = ac(); if (!a) return; var o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(880, a.currentTime); o.frequency.exponentialRampToValueAtTime(1560, a.currentTime + .08); g.gain.setValueAtTime(.05, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .1); o.connect(g); g.connect(a.destination); o.start(); o.stop(a.currentTime + .1); }
  function staticHiss() { var a = ac(); if (!a) return; var n = a.createBufferSource(), buf = a.createBuffer(1, a.sampleRate * .2, a.sampleRate), ch = buf.getChannelData(0); for (var i = 0; i < ch.length; i++) ch[i] = (Math.random() * 2 - 1) * .12; n.buffer = buf; var g = a.createGain(); g.gain.setValueAtTime(.05, a.currentTime); g.gain.exponentialRampToValueAtTime(.001, a.currentTime + .2); n.connect(g); g.connect(a.destination); n.start(); }
  function siren() { var a = ac(); if (!a) return; var t = a.currentTime, dur = .9, o = a.createOscillator(), g = a.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(600, t); o.frequency.linearRampToValueAtTime(300, t + dur / 2); o.frequency.linearRampToValueAtTime(600, t + dur); g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(g); g.connect(a.destination); o.start(t); o.stop(t + dur); }

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }
  function pct(v) { return Math.max(0, Math.min(100, Math.round((+v || 0) * 100))); }

  function injectCSS() { if (document.getElementById('mdr-css')) return; var st = document.createElement('style'); st.id = 'mdr-css'; st.textContent = CSS; document.head.appendChild(st); }

  function logLine(log, who, text, cls) {
    var el = document.createElement('div'); el.className = 'ln';
    if (who) { var w = document.createElement('span'); w.className = cls || 'who'; w.textContent = who + ' ▸ '; el.appendChild(w); }
    el.appendChild(document.createTextNode(text));
    log.appendChild(el);
    while (log.children.length > 70) log.removeChild(log.firstChild);
    log.scrollTop = log.scrollHeight;
  }

  function typing(on, who) {
    var t = document.getElementById('mdr-typing'); if (!t) return;
    t.innerHTML = on ? '<span class="gear">⚙</span> ' + esc(who || 'CREW') + ' PROCESSING…' : '';
  }

  // ── radar: cyan rings + crosshair + ticks + sweep + blips + YOU ──
  function buildRadar(holder) {
    var S = 118, c = document.createElement('canvas'); c.width = S; c.height = S;
    var wrap = holder.querySelector('.mdr-radar'); wrap.innerHTML = ''; wrap.appendChild(c);
    var you = document.createElement('div'); you.className = 'mdr-you'; you.innerHTML = 'YOU<br>▲'; wrap.appendChild(you);
    var ctx = c.getContext('2d'); var cx = S / 2, cy = S / 2, R = S / 2 - 8;
    function rings() {
      ctx.clearRect(0, 0, S, S);
      ctx.strokeStyle = 'rgba(0,230,255,.35)'; ctx.lineWidth = 1;
      [R, R * .66, R * .33].forEach(function (r) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke(); });
      ctx.beginPath(); ctx.moveTo(cx - R, cy); ctx.lineTo(cx + R, cy); ctx.moveTo(cx, cy - R); ctx.lineTo(cx, cy + R); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,230,255,.55)';
      for (var a = 0; a < 24; a++) { var t = a * Math.PI / 12; ctx.beginPath(); ctx.moveTo(cx + Math.cos(t) * (R - 3), cy + Math.sin(t) * (R - 3)); ctx.lineTo(cx + Math.cos(t) * R, cy + Math.sin(t) * R); ctx.stroke(); }
      // white center triangle (the player's ship)
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx + 3.5, cy + 3.5); ctx.lineTo(cx - 3.5, cy + 3.5); ctx.closePath(); ctx.fill();
    }
    rings();
    var ang = 0;
    function frame() {
      ctx.save(); ctx.beginPath(); ctx.rect(0, 0, S, S); ctx.clip();
      rings();
      var g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      g.addColorStop(0, 'rgba(0,230,255,0)'); g.addColorStop(1, 'rgba(0,230,255,.12)');
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R, 0); ctx.strokeStyle = 'rgba(0,230,255,.9)'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(R, 0); ctx.arc(0, 0, R, 0, -.6, true); ctx.closePath(); ctx.fill();
      ctx.restore();
      // roster blips (square; orange if low coherence, else own color)
      _roster.forEach(function (r) {
        var rr = R * Math.min(1, r.pos.r / 100) * .9;
        var x = cx + Math.cos(r.pos.theta) * rr, y = cy + Math.sin(r.pos.theta) * rr;
        var low = r.coherence < 0.5;
        ctx.fillStyle = low ? '#ff8a3d' : (r.color || '#00e6e6');
        ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 5;
        ctx.fillRect(x - 2.2, y - 2.2, 4.4, 4.4);   // NPC square
        ctx.shadowBlur = 0;
      });
      // human blips (circular cyan allies)
      _humans.forEach(function (h, i) {
        var t = ang * 0.3 + i; var x = cx + Math.cos(t) * R * .5, y = cy + Math.sin(t) * R * .5;
        ctx.fillStyle = '#00e6e6'; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill();
      });
      // dream needle — point toward the crew's gathering centroid (the mutual dream)
      if (_dream && _dream.range > 0.5) {
        var nx = cx + (_dream.x / _dream.range) * R * 0.85;
        var ny = cy + (_dream.z / _dream.range) * R * 0.85;
        ctx.strokeStyle = 'rgba(255,179,71,.85)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(nx, ny); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#ffb347'; ctx.shadowColor = '#ffb347'; ctx.shadowBlur = 8;
        ctx.font = '9px monospace'; ctx.fillText('✦', nx - 4, ny + 3); ctx.shadowBlur = 0;
      }
      ctx.restore(); ang += .02;
      holder._raf = requestAnimationFrame(frame);
    }
    frame();
  }

  function findById(id) { return _roster.filter(function (r) { return r.id === id; })[0] || null; }

  function dreamLine() {
    if (!_dream) return '';
    var deg = Math.round(((_dream.heading * 180 / Math.PI) % 360 + 360) % 360);
    return '<br>DREAM: <b style="color:#ffb347">' + (deg < 100 ? '0' : '') + (deg < 10 ? '0' : '') + deg + '°</b> · <b style="color:#ffb347">' + (_dream.range * KM_PER_UNIT).toFixed(0) + 'km</b>';
  }

  // FaceForge live expression — Percy's physical head emotion (the ESP32) → his portrait
  var FF_EMOJI = { happy: '😊', neutral: '😐', sad: '😟', surprised: '😮', angry: '😠', calm: '😌', excited: '🤩', tired: '😪', confused: '😕' };
  function fetchFaceforge() {
    fetch('/api/faceforge/state').then(function (r) { return r.json(); }).then(function (j) {
      _ffOnline = !!(j && j.online);
      _ffEmotion = (j && j.emotion) || null;
      if (_focus === 'percy') renderFocus(document.getElementById('mdr-focus'));
    }).catch(function () {});
  }

  function radarReadout() {
    var el = document.getElementById('mdr-ro'); if (!el) return;
    if (_humanFocus) { el.innerHTML = 'TARGET: <b>' + esc(_humanFocus.name.toUpperCase()) + '</b><br>LINK: <b>ESTABLISHED</b> · MODE: <b>' + (_direct ? 'DIRECT' : 'BROADCAST') + '</b><br>PING: <b>' + (_pingMs != null ? (_pingMs + 'ms') : '—') + '</b>' + dreamLine(); return false; }
    var t = findById(_focus);
    if (!t) { el.innerHTML = '<span class="lost">SIGNAL LOST</span>' + dreamLine(); return; }
    var dist = (t.pos.r * KM_PER_UNIT).toFixed(1);
    var deg = Math.round(((t.pos.theta * 180 / Math.PI) % 360 + 360) % 360);
    var lost = t.coherence < 0.3;
    el.innerHTML =
      'TARGET: <b>' + esc(t.name.toUpperCase()) + ' #' + esc(t.number) + '</b><br>' +
      'DISTANCE: <b>' + dist + ' KM</b> · VECTOR: <b>' + (deg < 100 ? '0' : '') + (deg < 10 ? '0' : '') + deg + '°</b><br>' +
      'Z-AXIS: <b>' + (t.pos.y >= 0 ? '+' : '') + Math.round(t.pos.y * KM_PER_UNIT) + 'm</b>' +
      (lost ? ' · <span class="lost">SIGNAL LOST</span>' : '') + dreamLine();
    return lost;
  }

  // ── focus card (left): portrait + name + EXP/SKILL/CLASS/ELEMENT + coherence ──
  function renderFocus(el) {
    if (_humanFocus) {
      var h = _humanFocus;
      el.innerHTML =
        '<div class="mdr-foc-pic">👤</div>' +
        '<div class="mdr-foc-name">' + esc(h.name.toUpperCase()) + '</div>' +
        '<div class="mdr-stats">' +
        '<div class="mdr-stat"><span class="k">PING</span><span class="v">' + (_pingMs != null ? (_pingMs + 'ms') : '—') + '</span></div>' +
        '<div class="mdr-stat"><span class="k">FACTION</span><span class="v">ALLY</span></div>' +
        '<div class="mdr-stat"><span class="k">ROOM</span><span class="v">' + esc(h.room) + '</span></div>' +
        '<div class="mdr-stat"><span class="k">LINK</span><span class="v">LIVE</span></div>' +
        '</div>' +
        '<button id="mdr-dir" style="width:100%;margin-top:2px;font-family:inherit;font-size:9px;letter-spacing:1.5px;color:' + (_direct ? '#001418' : '#00e6e6') + ';background:' + (_direct ? '#39f0f0' : 'rgba(0,230,255,.08)') + ';border:1px solid #00e6e6;border-radius:2px;padding:4px;cursor:pointer;text-transform:uppercase;clip-path:polygon(4px 0,100% 0,100% calc(100% - 4px),calc(100% - 4px) 100%,0 100%,0 4px)">' + (_direct ? 'DIRECT ⇄ ' + esc(h.name.toUpperCase()) : 'ALL SHIPS') + '</button>' +
        '<div class="mdr-coh-row"><span class="bar"><i style="width:100%"></i></span><span class="val">LIVE</span></div>';
      return;
    }
    var r = findById(_focus); if (!r) { el.innerHTML = ''; return; }
    var low = r.coherence < 0.5;
    var picCls = low ? ' glitch' : (r.coherence > 0.7 ? ' calm' : '');
    el.innerHTML =
      '<div class="mdr-foc-pic' + picCls + '">' + (r.portrait ? '<img src="' + esc(r.portrait) + '">' : esc(r.glyph)) +
      (r.portrait ? '' : '<span class="mdr-upd" data-id="' + esc(r.id) + '">🖼</span>') + '</div>' +
      '<div class="mdr-foc-name">' + esc(r.name.toUpperCase()) + '</div>' +
      '<div class="mdr-stats">' +
      '<div class="mdr-stat"><span class="k">EXP</span><span class="v">' + esc(String(r.exp)) + '</span></div>' +
      '<div class="mdr-stat"><span class="k">SKILL</span><span class="v">' + esc(String(r.skill)) + '</span></div>' +
      '<div class="mdr-stat"><span class="k">CLASS</span><span class="v">' + esc(r.class) + '</span></div>' +
      '<div class="mdr-stat"><span class="k">ELEM</span><span class="v">' + esc(r.element) + '</span></div>' +
      '</div>' +
      '<div class="mdr-coh-row"><span class="bar"><i class="' + (low ? 'low' : '') + '" style="width:' + pct(r.coherence) + '%"></i></span><span class="val ' + (low ? 'low' : '') + '">' + Math.round(r.coherence * 100) + '</span></div>' +
      (r.id === 'percy' && _ffOnline && _ffEmotion ? '<div class="mdr-intent" style="color:#00e6e6">FF ' + (FF_EMOJI[_ffEmotion] || '😐') + ' ' + esc(_ffEmotion) + ' · live</div>' : '');
  }

  function renderRosterChips(el) {
    el.innerHTML = '';
    _roster.forEach(function (r) {
      var b = document.createElement('button');
      b.style.cssText = 'font-family:inherit;font-size:8.5px;letter-spacing:1px;padding:3px 6px;cursor:pointer;border-radius:2px;background:rgba(0,230,255,.07);border:1px solid ' + (r.id === _focus ? '#00e6e6' : 'rgba(0,230,255,.25)') + ';color:' + (r.coherence < .5 ? '#ff8a3d' : '#cfeff5') + ';text-transform:uppercase';
      b.textContent = r.glyph + ' ' + r.name;
      b.addEventListener('click', function () { chirp(); _humanFocus = null; _focus = r.id; renderFocus(document.getElementById('mdr-focus')); radarReadout(); renderRosterChips(el); updateRespond(); setStatus(); });
      el.appendChild(b);
    });
    _humans.forEach(function (h) {
      var b = document.createElement('button');
      b.style.cssText = 'font-family:inherit;font-size:8.5px;letter-spacing:1px;padding:3px 6px;cursor:pointer;border-radius:50%;background:rgba(0,230,255,.12);border:1px solid #00e6e6;color:#00e6e6;text-transform:uppercase';
      b.textContent = '👤 ' + h.name;
      b.title = 'human pilot · ' + h.room;
      b.addEventListener('click', function () { chirp(); _humanFocus = h; _focus = h.id; renderFocus(document.getElementById('mdr-focus')); radarReadout(); renderRosterChips(el); updateRespond(); setStatus(); logLine(document.getElementById('mdr-log'), 'SYS', 'LINK ESTABLISHED — ' + h.name + ' (broadcast · ALL SHIPS)', 'hum'); });
      el.appendChild(b);
    });
  }

  function updateRespond() {
    var btn = document.getElementById('mdr-resp'); var log = document.getElementById('mdr-log');
    if (!btn) return;
    if (_humanFocus) { btn.disabled = false; btn.textContent = 'BROADCAST ▸'; if (log) log.classList.remove('static'); return; }
    var r = findById(_focus);
    var lost = !r || r.coherence < 0.3;
    btn.disabled = lost;
    btn.textContent = lost ? 'SIGNAL LOST' : 'RESPOND ▸';
    if (log) log.classList.toggle('static', lost);
    if (lost) staticHiss();
  }

  function askMDR(persona, text, cb) {
    fetch('/api/mdr/ask', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ persona: persona, text: text }) })
      .then(function (r) { return r.json(); }).then(function (j) { if (cb) cb((j && j.reply) || '(silent)'); })
      .catch(function () { if (cb) cb('(silent)'); });
  }

  function respond(text) {
    var log = document.getElementById('mdr-log');
    if (_humanFocus) {
      logLine(log, 'YOU', (_direct ? '@' + _humanFocus.name + ' ' : '') + text, 'you'); chirp();
      try {
        if (window.__crewSend) window.__crewSend({ type: 'room-chat', text: text, target: _direct ? _humanFocus.name : '' });
        else logLine(log, 'SYS', 'crew link offline — reload the field', 'sys');
      } catch (e) {}
      return;
    }
    var r = findById(_focus);
    if (!r) return;
    logLine(log, 'YOU', text, 'you'); chirp();
    typing(true, r.name.toUpperCase());
    askMDR(r.id, text, function (reply) { typing(false); logLine(log, r.name.toUpperCase(), reply, 'who'); clunk(); });
  }

  // WISH verb → plant a REAL wish on the tree (comms → wishlist → upgrade loop)
  function wishVerb(r, log) {
    if (!r) return;
    var text = (r.state && r.state.intention) ? r.name + ' → ' + r.state.intention : 'upgrade the field';
    chirp();
    if (window.FieldWish && window.FieldWish.wishToTree) {
      window.FieldWish.wishToTree(text, { source: 'mdr', tags: ['comms', r.id], context: { agent: r.id, via: 'mdr' } }).then(function (j) {
        var ok = j && (j.ok || j.success || j.wish);
        logLine(log, 'SYS', ok ? '✦ wish planted on the tree — ' + text.slice(0, 60) : 'wish failed', 'sys');
        if (root.HUDL && root.HUDL.toast) root.HUDL.toast(ok ? '✦ WISH → tree' : 'wish failed', '#00e6e6');
      });
    } else {
      logLine(log, 'SYS', 'wish bridge offline', 'sys');
    }
  }

  // ── COMPACT: one call at a time ──
  var calls = [], callIndex = 0, callTimer = null;
  // live call composition — the radio reflects REAL field state (intention + attention), with a
  // coherence modifier (low → fragmented/glitch), falling back to the seeded voice-line only if silent.
  function composeCall(r) {
    var intent = (r.state && r.state.intention) || '';
    var attn = (r.state && r.state.attention) || '';
    var low = r.coherence < 0.5;
    if (intent || attn) {
      var t = intent + (attn ? ' — attention on ' + attn : '');
      if (low) t = t + ' [signal weak · fragments]';
      return t.charAt(0).toUpperCase() + t.slice(1) + '.';
    }
    return CALL_LINES[r.id] || (r.state && r.state.intention) || '';
  }
  function seedCalls(arr) {
    if (arr && arr.length) {
      calls = arr.map(function (c) { return { id: c.id, name: c.name, number: c.number, glyph: c.glyph, role: c.role, portrait: c.portrait, color: c.color, text: c.text, kind: c.kind || 'status' }; });
    } else {
      calls = _roster.map(function (r) { return { id: r.id, name: r.name, number: r.number, glyph: r.glyph, role: r.role, portrait: r.portrait, color: r.color, text: composeCall(r), kind: 'status' }; });
    }
  }
  function renderCall(cb, log) {
    var c = calls[callIndex % calls.length]; if (!c) return;
    var rr = findById(c.id);
    var low = rr && rr.coherence < 0.5;
    var tag = (c.kind && c.kind !== 'status') ? (esc(c.kind.toUpperCase()) + ' // ') : 'incoming // ';
    cb.innerHTML =
      '<div class="mdr-call-head"><div class="mdr-call-tag">▸ ' + tag + esc(c.id.toUpperCase()) + '</div><button class="mdr-call-close" id="mdr-expand">⇲</button></div>' +
      '<div class="mdr-call-main">' +
      '<div class="mdr-call-pic' + (low ? ' glitch' : '') + '">' + (c.portrait ? '<img src="' + esc(c.portrait) + '" alt="' + esc(c.name) + '">' : esc(c.glyph)) + (c.portrait ? '' : '<span class="mdr-upd" data-id="' + esc(c.id) + '">🖼</span>') + '</div>' +
      '<div class="mdr-call-info"><div class="mdr-call-name">' + esc(c.name.toUpperCase()) + ' <span class="mdr-call-num">#' + esc(c.number) + '</span></div>' +
      '<div class="mdr-call-role">' + esc(c.role) + '</div><div class="mdr-call-msg">' + esc(c.text) + '</div>' +
      '<div class="mdr-call-verbs"></div></div></div>' +
      '<div class="mdr-prog"><i></i></div>';
    var verbs = cb.querySelector('.mdr-call-verbs');
    VERBS.forEach(function (v) {
      var b = document.createElement('button'); b.textContent = v;
      b.addEventListener('click', function () { chirp(); if (v === 'WISH') { wishVerb({ name: c.name, state: { intention: c.text } }, log); } else { logLine(log, 'YOU', v.toLowerCase() + ' → ' + c.name.toUpperCase(), 'you'); askMDR(c.id, v.toLowerCase(), function (rep) { logLine(log, c.name.toUpperCase(), rep, 'who'); }); } advance(cb, log); });
      verbs.appendChild(b);
    });
    cb.querySelector('#mdr-expand').addEventListener('click', function () { setCompact(false); });
    var prog = cb.querySelector('.mdr-prog i'); if (prog) { prog.style.animation = 'none'; void prog.offsetWidth; prog.style.animation = ''; }
    clearTimeout(callTimer); callTimer = setTimeout(function () { advance(cb, log); }, CALL_MS);
  }
  function advance(cb, log) { callIndex = (callIndex + 1) % (calls.length || 1); renderCall(cb, log); }
  function setCompact(on) {
    var p = document.getElementById('mdr-panel'); if (!p) return; p.classList.toggle('mdr-compact', on);
    if (on) { renderCall(document.getElementById('mdr-compact'), document.getElementById('mdr-log')); } else clearTimeout(callTimer);
  }

  // emergency broadcast — red flash + alert banner + siren (visual always; sound after first gesture)
  function emergency(reason) {
    var p = document.getElementById('mdr-panel'); if (!p) return;
    p.classList.remove('mdr-alert'); void p.offsetWidth; p.classList.add('mdr-alert');
    siren();
    var bn = document.getElementById('mdr-banner');
    if (!bn) { bn = document.createElement('div'); bn.id = 'mdr-banner'; bn.className = 'mdr-banner'; var comm = p.querySelector('.mdr-comm'); if (comm) comm.insertBefore(bn, comm.firstChild); else p.appendChild(bn); }
    bn.textContent = '⚠ PROXIMITY ALERT — ' + reason;
    var log = document.getElementById('mdr-log'); if (log) logLine(log, 'SYS', '⚠ ' + reason, 'sys');
    clearTimeout(emergency._t);
    emergency._t = setTimeout(function () { if (bn.parentNode) bn.remove(); p.classList.remove('mdr-alert'); }, 5000);
  }

  function setStatus() {
    var el = document.getElementById('mdr-status'); if (!el) return;
    el.innerHTML = _humanFocus ? '<span class="ok">LINK ESTABLISHED: ' + esc(_humanFocus.name) + '</span>' : '<span class="ai">AI CORE: ONLINE</span>';
  }

  function setAxes(field) {
    var c = document.getElementById('mdr-coh'), h = document.getElementById('mdr-chaos'), s = document.getElementById('mdr-stag');
    if (c) c.textContent = Math.round(field.cohesion * 100);
    if (h) h.textContent = Math.round(field.chaos * 100);
    if (s) s.textContent = Math.round(field.stagnancy * 100);
  }

  function buildPanel() {
    injectCSS();
    if (document.getElementById('mdr-panel')) return null;
    var p = document.createElement('div');
    p.id = 'mdr-panel'; p.className = 'hudl-panel mdr-crt'; p.dataset.hudlTitle = '📻 MDR'; p.dataset.tier = 'play';
    p.innerHTML =
      '<span class="mdr-c tl"></span><span class="mdr-c tr"></span><span class="mdr-c bl"></span><span class="mdr-c br"></span>' +
      '<div class="mdr-full">' +
      '<div class="mdr-hed"><div class="mdr-ttl">MDR · COMMS TERMINAL<span class="mdr-chan">CH 07</span></div>' +
      '<div class="mdr-hb"><div class="mdr-ax"><span>COH <b id="mdr-coh">—</b></span><span>CHAOS <b id="mdr-chaos">—</b></span><span class="stag">STAG <b id="mdr-stag">—</b></span></div><button class="mdr-cmp" id="mdr-cmp" title="compact radio">⇱</button></div></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;position:relative;z-index:8" id="mdr-chips"></div>' +
      '<div class="mdr-grid"><div class="mdr-focus" id="mdr-focus"></div>' +
      '<div class="mdr-rt"><div class="mdr-radar"></div><div class="mdr-ro" id="mdr-ro"></div></div></div>' +
      '<div class="mdr-comm"><div class="mdr-chead"><span id="mdr-status"><span class="ok">LINK ESTABLISHED</span></span><span id="mdr-typing" class="mdr-typing"></span></div>' +
      '<div class="mdr-log" id="mdr-log"></div>' +
      '<div class="mdr-verbs" id="mdr-verbs"></div>' +
      '<div class="mdr-type"><input id="mdr-type" type="text" maxlength="200" placeholder="type to the crew…"><button class="mdr-resp" id="mdr-resp">RESPOND ▸</button></div></div>' +
      '</div>' +
      '<div class="mdr-compact-body" id="mdr-compact"></div>';
    document.body.appendChild(p);
    return p;
  }

  function fetchMDR() {
    fetch('/api/mdr').then(function (r) { return r.json(); }).then(function (j) {
      if (!j || !j.roster) return;
      _data = j; _roster = j.roster; _humans = j.humans || []; _dream = j.dream || null;
      fetchFaceforge();
      // ── emergency detection (baseline on first poll, alerts on real shifts) ──
      var chaos = (j.field && j.field.chaos) || 0;
      if (_lastChaos != null && chaos - _lastChaos >= 0.25) emergency('field chaos spike +' + Math.round((chaos - _lastChaos) * 100));
      if (_lastHumans && _humans.length < _lastHumans) emergency('pilot left the channel');
      j.roster.forEach(function (r) {
        if (_lastCoh[r.id] != null && r.coherence < 0.3 && _lastCoh[r.id] >= 0.3) emergency(r.name + ' signal lost');
        _lastCoh[r.id] = r.coherence;
      });
      _lastChaos = chaos; _lastHumans = _humans.length;
      setAxes(j.field || {});
      renderFocus(document.getElementById('mdr-focus'));
      renderRosterChips(document.getElementById('mdr-chips'));
      radarReadout(); updateRespond();
      seedCalls(j.calls || null);   // server narrative calls (missions + status); roster fallback
    }).catch(function () {});
  }

  function boot() {
    var p = buildPanel(); if (!p) return;
    var log = document.getElementById('mdr-log');
    buildRadar(p.querySelector('.mdr-rt'));
    // verbs
    var verbsEl = document.getElementById('mdr-verbs');
    VERBS.forEach(function (v) {
      var b = document.createElement('button'); b.textContent = v;
      b.addEventListener('click', function () { var r = findById(_focus); if (!r) return; if (v === 'WISH') wishVerb(r, log); else respond(v.toLowerCase()); });
      verbsEl.appendChild(b);
    });
    // type + respond button
    var inp = document.getElementById('mdr-type'), btn = document.getElementById('mdr-resp');
    function tx() { var t = inp.value.trim(); if (!t) return; clunk(); respond(t); inp.value = ''; }
    btn.addEventListener('click', tx);
    inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') tx(); e.stopPropagation(); });
    inp.addEventListener('pointerdown', function (e) { e.stopPropagation(); });
    // compact toggle + update-portrait link
    document.getElementById('mdr-cmp').addEventListener('click', function () { chirp(); setCompact(true); });
    document.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('.mdr-upd'); if (b) window.open('/polywog/faceforge.html', '_blank', 'noopener'); });

    // DIRECT ⇄ ALL SHIPS toggle (human mode)
    document.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('#mdr-dir');
      if (b) { _direct = !_direct; chirp(); renderFocus(document.getElementById('mdr-focus')); radarReadout(); updateRespond(); }
    });
    // PING — WS round-trip latency (median over last 6, so one stalled frame can't spike it)
    function measurePing() { try { if (window.__crewSend) { _pingSentAt = Date.now(); window.__crewSend({ type: 'ping', ts: _pingSentAt }); } } catch (e) {} }
    window.__mdrPongHook = function (d) {
      if (!d || !(d.echo || d.ts)) return;
      var rtt = Math.max(1, Date.now() - (d.echo || d.ts));
      _pingSamples.push(rtt); if (_pingSamples.length > 6) _pingSamples.shift();
      var s = _pingSamples.slice().sort(function (a, b) { return a - b; });
      _pingMs = s[Math.floor(s.length / 2)];
      if (_humanFocus) renderFocus(document.getElementById('mdr-focus'));
    };
    measurePing(); setInterval(measurePing, 4000);

    logLine(log, 'SYS', 'MDR terminal online — AI core + human link, CH 07', 'sys');
    try { _myName = (JSON.parse(localStorage.getItem('worldtree_avatar') || '{}').displayName || 'dreamer').trim(); } catch (e) {}
    // human room chat arrives over the crew socket (echo of my own name is skipped)
    window.__mdrHumanHook = function (d) {
      try { if (d && d.playerName && d.playerName !== _myName) { logLine(log, d.playerName, d.text || '', 'hum'); chirp(); } } catch (e) {}
    };
    setStatus();
    fetchMDR();
    logLine(log, 'SYS', 'crew on this channel: percy · xela · honeypot · alethia · dr xr · merlin', 'sys');
    setInterval(fetchMDR, POLL_MS);
  }

  root.MDRPanel = { boot: boot, logLine: logLine };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})(typeof window !== 'undefined' ? window : globalThis);
