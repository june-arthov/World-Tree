// ambient-sound.js — the world's breath, under everything: a soft drone + occasional chimes.
//
// The dojo speaks (voice.js) but between words it is silent. This gives it a pulse: a low two-note
// drone (A1 + E2, barely there) and soft pentatonic chimes that fall at long, uneven intervals, like
// the tree sighing. Web Audio, no asset files, no renderer. Starts on the first user gesture
// (autoplay is blocked); a mute toggle sits in the corner. Subtle on purpose — the world should
// breathe, not hum.
(function (root) {
  'use strict';

  var ctx = null, master = null, running = false, muted = false;
  var chimeTimer = null;

  function ensure() {
    if (ctx) return ctx;
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    return ctx;
  }

  // a single soft chime — a pentatonic bell that blooms and fades
  function chime(c) {
    if (!c || !running || muted) return;
    var t = c.currentTime;
    var freqs = [523.25, 587.33, 659.25, 783.99, 880.00];   // C5 pentatonic
    var f = freqs[Math.floor(Math.random() * freqs.length)];
    var o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f;
    var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = f * 2.001;   // faint shimmer
    var g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.035, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 4.5);
    o.connect(g); o2.connect(g); g.connect(master);
    o.start(t); o2.start(t); o.stop(t + 5); o2.stop(t + 5);
  }

  function scheduleChime() {
    if (!running) return;
    var delay = 18000 + Math.random() * 26000;   // every 18–44s, uneven
    chimeTimer = setTimeout(function () { chime(ctx); scheduleChime(); }, delay);
  }

  function start(opts) {
    var c = ensure();
    if (!c) return false;
    if (running) return true;
    var o1 = c.createOscillator(); o1.type = 'sine'; o1.frequency.value = 55;     // A1
    var o2 = c.createOscillator(); o2.type = 'sine'; o2.frequency.value = 82.41;  // E2
    var g = c.createGain(); g.gain.value = 0.06;
    o1.connect(g); o2.connect(g); g.connect(master);
    o1.start(); o2.start();
    master.gain.linearRampToValueAtTime(0.14, c.currentTime + 8);   // slow fade-in
    running = true;
    scheduleChime();
    return true;
  }

  function stop() {
    if (ctx && running) { master.gain.linearRampToValueAtTime(0, ctx.currentTime + 2); running = false; clearTimeout(chimeTimer); }
  }
  function toggle() {
    muted = !muted;
    if (ctx) master.gain.linearRampToValueAtTime(muted ? 0 : 0.14, ctx.currentTime + 1);
    return muted;
  }

  root.Ambient = { start: start, stop: stop, toggle: toggle, muted: function () { return muted; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = { start: start, stop: stop, toggle: toggle };

  // self-boot: begin on the first user gesture; a corner toggle mutes/unmutes
  if (typeof document !== 'undefined') {
    function kick() {
      if (!root.__ambient) {
        root.__ambient = start({});
        var t = document.createElement('div');
        t.id = 'ambient-toggle';
        t.textContent = '🔊';
        t.style.cssText = 'position:fixed;bottom:10px;right:10px;z-index:2147483400;font-size:12px;cursor:pointer;opacity:.55;';
        t.title = 'the world\'s breath — click to mute/unmute';
        t.addEventListener('click', function (e) { e.stopPropagation(); t.textContent = root.Ambient.toggle() ? '🔇' : '🔊'; });
        document.body.appendChild(t);
      }
    }
    ['click', 'keydown', 'touchstart'].forEach(function (ev) { document.addEventListener(ev, kick); });
  }
})(typeof window !== 'undefined' ? window : globalThis);
