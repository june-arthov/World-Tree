/* ear.js — 👂 THE EAR (plan 63 E2): the ONE user surface for all audio. Opens from a scape tool
 * button -> mixer panel: master + per-bus sliders/mutes (voice/council/music/sfx/ambient/media,
 * persisted via Audiobus/wt_mixer) + a live spectrum strip fed by the ONE master analyser tap.
 * Spectrum draws on a ~12fps interval ONLY while the panel is open (no main-loop spam). Null-guarded:
 * without Audiobus it mounts nothing. Pure helper busLabel is node-testable: `node ear.js`.
 */
(function (root) {
  'use strict';

  var LABELS = { master: '🌳 master', voice: '🎙 voice', council: '🐝 council', music: '📻 music', sfx: '✨ sfx', ambient: '🌫 ambient', media: '🎬 media' };
  function busLabel(name) { return LABELS[name] || name; }

  var API = { busLabel: busLabel };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(busLabel('music'), '📻 music');
      assert.strictEqual(busLabel('voice'), '🎙 voice');
      assert.strictEqual(busLabel('weird'), 'weird');
      assert.strictEqual(Object.keys(LABELS).length, 7);
      console.log('ear self-test: 4/4 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    if (!root.Audiobus) return null;
    var AB = root.Audiobus;
    var panel = null, drawT = null;

    function row(name) {
      var r = document.createElement('div'); r.className = 'ear-row' + (name === 'master' ? ' ear-master' : '');
      var lab = document.createElement('span'); lab.className = 'ear-lab'; lab.textContent = busLabel(name);
      var slider = document.createElement('input'); slider.type = 'range'; slider.min = 0; slider.max = 100; slider.value = Math.round(AB.getLevel(name) * 100);
      slider.setAttribute('aria-label', name + ' volume');
      slider.oninput = function () { AB.setLevel(name, slider.value / 100); };
      var mute = document.createElement('button'); mute.className = 'ear-mute' + (AB.isMuted(name) ? ' on' : '');
      mute.textContent = AB.isMuted(name) ? '🔇' : '🔊';
      mute.onclick = function () { var m = AB.mute(name); mute.textContent = m ? '🔇' : '🔊'; mute.classList.toggle('on', m); };
      r.appendChild(lab); r.appendChild(slider); r.appendChild(mute);
      return r;
    }

    function build() {
      var css = document.createElement('style');
      css.textContent = '#ear-panel{position:fixed;right:12px;bottom:64px;z-index:9;width:min(78vw,280px);background:rgba(8,14,26,.94);border:1px solid #6fd8ff55;border-radius:14px;padding:10px 12px;color:#cfe9ff;font:12.5px system-ui;box-shadow:0 8px 26px rgba(0,0,0,.5);}' +
        '#ear-panel h3{font-size:12px;letter-spacing:.08em;color:#7fd8ff;margin:0 0 6px;display:flex;justify-content:space-between;}#ear-panel h3 span{cursor:pointer;}' +
        '#ear-panel canvas{width:100%;height:34px;display:block;border-radius:8px;background:#060b16;margin-bottom:8px;}' +
        '.ear-row{display:flex;align-items:center;gap:7px;margin:4px 0;}.ear-row.ear-master{border-bottom:1px solid #20304a;padding-bottom:6px;margin-bottom:6px;}' +
        '.ear-lab{width:86px;font-weight:700;font-size:11.5px;}.ear-row input[type=range]{flex:1;accent-color:#6fd8ff;height:18px;}' +
        '.ear-mute{cursor:pointer;background:none;border:1px solid #2a3a55;border-radius:8px;padding:2px 6px;font-size:12px;color:#cfe9ff;}.ear-mute.on{border-color:#ff5a7e;}';
      document.head.appendChild(css);
      panel = document.createElement('div'); panel.id = 'ear-panel'; panel.className = 'scape-ui';
      var h = document.createElement('h3'); h.textContent = '👂 THE EAR';
      var x = document.createElement('span'); x.textContent = '✕'; x.onclick = function () { API_toggle(false); };
      h.appendChild(x); panel.appendChild(h);
      var spec = document.createElement('canvas'); spec.width = 256; spec.height = 34; panel.appendChild(spec);
      // hardware truth (auto-runs on open): mic/headphones/webcam counts + permissions — the
      // 'why is there no audio' answer, visible to the user
      var devRow = document.createElement('div'); devRow.className = 'ear-row'; devRow.id = 'ear-devices';
      devRow.style.cssText = 'font-size:10.5px;color:#8b949e;justify-content:center;';
      devRow.textContent = '🩺 checking devices…'; panel.appendChild(devRow);
      panel.appendChild(row('master'));
      AB.BUSES.forEach(function (b) { panel.appendChild(row(b)); });
      // voice masks (E6): cycle 🎭 off/guardian/percy/echo on the live mic
      if (opts.voice) {
        var vr = document.createElement('div'); vr.className = 'ear-row'; vr.style.borderTop = '1px solid #20304a'; vr.style.paddingTop = '6px';
        var vlab = document.createElement('span'); vlab.className = 'ear-lab'; vlab.textContent = '🎭 mask';
        var vb = document.createElement('button'); vb.className = 'ear-mute';
        var curMask = function () { var v = opts.voice(); return (v && v.mask) ? v.mask() : 'off'; };
        vb.textContent = curMask();
        vb.onclick = function () {
          var v = opts.voice(); if (!v || !v.setMask || !root.Voicemask) return;
          var Ms = root.Voicemask.MASKS, nx = Ms[(Ms.indexOf(curMask()) + 1) % Ms.length];
          vb.textContent = v.setMask(nx);
        };
        vr.appendChild(vlab); vr.appendChild(vb); panel.appendChild(vr);
      }
      // echo hunt (E9): the first audio game
      if (opts.echohunt) {
        var gr = document.createElement('div'); gr.className = 'ear-row';
        var gb = document.createElement('button'); gb.className = 'ear-mute'; gb.textContent = '🎯 echo hunt';
        gb.onclick = function () { var h = opts.echohunt(); if (!h) return; if (h.active()) h.stop(); else h.start(); };
        gr.appendChild(gb); panel.appendChild(gr);
      }
      // world section (plan 63 E3/E4): place sound + reverb-zone tools when an Audionode engine is mounted
      if (opts.audionode) {
        var w = document.createElement('div'); w.className = 'ear-row'; w.style.borderTop = '1px solid #20304a'; w.style.paddingTop = '6px';
        var bs = document.createElement('button'); bs.className = 'ear-mute'; bs.textContent = '🎵 place sound';
        bs.onclick = function () { var u = prompt('sound URL (mp3/ogg — e.g. a /dropzone/ upload):', ''); if (u && u.trim()) opts.audionode.place(u.trim()); };
        var bz = document.createElement('button'); bz.className = 'ear-mute'; bz.textContent = '🌀 zone';
        bz.onclick = function () { var pr = prompt('reverb preset: dry / hall / cathedral / cave / underwater / shimmer', 'cathedral'); if (!pr) return; var r = prompt('radius (m):', '8'); opts.audionode.placeZone(pr.trim(), +r || 8); };
        w.appendChild(bs); w.appendChild(bz);
        if (opts.vizwave) { var bv = document.createElement('button'); bv.className = 'ear-mute'; bv.textContent = '📊 wave wall';
          bv.onclick = function () { opts.vizwave.place(); }; w.appendChild(bv); }
        if (opts.recorder) {
          var br = document.createElement('button'); br.className = 'ear-mute'; br.textContent = '🔴 loop seed';
          br.title = 'record 8s of your mic and plant it in the world as a looping sound';
          br.onclick = function () { var r = opts.recorder(); if (r) r.loopSeed(function (url) { return opts.audionode ? opts.audionode.place(url, { loop: true }) : null; }); };
          var bm = document.createElement('button'); bm.className = 'ear-mute'; bm.textContent = '💿 mix';
          bm.title = 'record 15s of the master mix (announces to the room when voices are live)';
          bm.onclick = function () { var r = opts.recorder(); if (r) r.mix(15); };
          w.appendChild(br); w.appendChild(bm);
        }
        panel.appendChild(w);
      }
      document.body.appendChild(panel);

      panel._spec = spec;
    }

    function startDraw() {
      if (drawT) return;
      var an = AB.tap(); if (!an || !panel || !panel._spec) return;
      var spec = panel._spec, sx = spec.getContext('2d'), data = new Uint8Array(an.frequencyBinCount);
      drawT = setInterval(function () {                      // ~12fps, panel-open only — not the render loop
        an.getByteFrequencyData(data);
        sx.clearRect(0, 0, spec.width, spec.height);
        var n = 48, bw = spec.width / n;
        for (var i = 0; i < n; i++) {
          var v = data[Math.floor(i * data.length / n)] / 255;
          sx.fillStyle = 'rgba(111,216,255,' + (0.35 + v * 0.65) + ')';
          sx.fillRect(i * bw + 1, spec.height - v * spec.height, bw - 2, v * spec.height || 1);
        }
      }, 80);
    }

    function refreshDevices() {
      var row = document.getElementById('ear-devices');
      var AC = root.AudioCheck || root.Audiocheck;                 // the lib exports AudioCheck (capital C)
      if (!row || !AC || !AC.probeDevices) { if (row) row.textContent = '🩺 device check unavailable here'; return; }
      AC.probeDevices().then(function (d) {
        if (!row.isConnected) return;
        row.textContent = '🩺 ' + AC.summarizeDevices(d);
        row.style.color = d && d.issues && d.issues.length ? '#ff9a6a' : '#6fdc8c';
      });
    }
    function API_toggle(force) {
      var show = force != null ? !!force : !(panel && panel.style.display !== 'none');
      if (show) { AB.resume(); if (!panel) build(); else panel.style.display = 'block'; startDraw(); refreshDevices(); }
      else if (panel) { panel.style.display = 'none'; clearInterval(drawT); drawT = null; }
      return show;
    }

    return { toggle: API_toggle, isOpen: function () { return !!(panel && panel.style.display !== 'none'); } };
  }

  API.mount = mount;
  root.Ear = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
