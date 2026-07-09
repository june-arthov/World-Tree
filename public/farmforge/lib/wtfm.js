/* wtfm.js — 📻 the WT-FM receiver: the World-Tree speaks in the scapes. Fetches the programme
 * (/api/radio/wtfm — real rings, real seals, real intention numbers, phrased per character) and
 * broadcasts it through the council's own voices (Councilvoices per-character TTS, gated by THE
 * EAR's council-bus speakable switch) with a three-bell interlude between segments. A ticker
 * strip carries the words visibly, so even a muted or voiceless client can read the broadcast.
 * "Not a narrator; a presence." — off by default, one 📻 chip to tune in, choice persisted.
 *
 *   var radio = Wtfm.mount({ toast });   // self-mounts the chip + ticker
 * Pure helper segDuration is node-testable: `node wtfm.js`.
 */
(function (root) {
  'use strict';

  // pure: how long a spoken segment holds the air (reading pace ~14 chars/sec, floor 3s cap 22s)
  function segDuration(text) { return Math.max(3000, Math.min(22000, String(text || '').length * 72)); }

  var API = { segDuration: segDuration };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(segDuration(''), 3000, 'floor');
      assert.strictEqual(segDuration('x'.repeat(1000)), 22000, 'cap');
      assert.ok(segDuration('a fifty char sentence for the radio to speak aloud') > 3000, 'scales');
      console.log('wtfm self-test: 3/3 OK');
    }
    return;
  }

  var GLYPH = { alethia: '✶', percy: '🐝', xibu: '🐕', merlin: '🧙', drxr: '🧪' };

  function mount(opts) {
    opts = opts || {};
    var toast = opts.toast || function () {};
    var on = false, timer = null, idx = 0, programme = [];

    var chip = document.createElement('div');
    chip.id = 'wt-fm';
    chip.title = 'WT-FM — the voice of the World-Tree (the council broadcasts real rings, seals, and counsel)';
    chip.style.cssText = 'position:fixed;left:12px;bottom:48px;z-index:2147480900;cursor:pointer;font:800 12px system-ui;padding:7px 12px;border-radius:16px;border:1px solid #c9b3ff55;background:rgba(10,16,30,.85);color:#e2d6ff;user-select:none;';
    var ticker = document.createElement('div');
    ticker.id = 'wt-fm-ticker';
    ticker.style.cssText = 'position:fixed;left:50%;bottom:8px;transform:translateX(-50%);z-index:2147480880;max-width:min(92vw,720px);font:600 12px/1.5 system-ui;padding:6px 14px;border-radius:14px;background:rgba(8,14,26,.88);border:1px solid #c9b3ff33;color:#dfeeff;display:none;text-align:center;';
    document.body.appendChild(chip); document.body.appendChild(ticker);
    function paint() { chip.textContent = on ? '📻 WT-FM on air' : '📻 WT-FM'; chip.style.opacity = on ? '1' : '.6'; }
    paint();

    function bells() {   // a three-bell interlude on the ambient bus (tiny — the full song is Treebells.sing)
      try {
        var AB = root.Audiobus; if (!AB) return;
        var ctx = AB.ctx(), t0 = ctx.currentTime;
        [523.25, 659.25, 784.0].forEach(function (f, i) {
          var o = ctx.createOscillator(), g = ctx.createGain();
          o.type = 'sine'; o.frequency.value = f;
          g.gain.setValueAtTime(0, t0 + i * 0.28); g.gain.linearRampToValueAtTime(0.07, t0 + i * 0.28 + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + i * 0.28 + 1.6);
          o.connect(g); g.connect(AB.bus('ambient')); o.start(t0 + i * 0.28); o.stop(t0 + i * 0.28 + 1.7);
        });
      } catch (e) {}
    }

    function playNext() {
      if (!on) return;
      if (idx >= programme.length) { idx = 0; tune(true); return; }   // refetch + loop gently
      var s = programme[idx++];
      ticker.style.display = 'block';
      ticker.textContent = '📻 ' + (GLYPH[s.who] || '·') + ' ' + s.who.toUpperCase() + ': ' + s.text;
      if (root.Councilvoices) try { root.Councilvoices.speak(s.who, s.text); } catch (e) {}
      timer = setTimeout(function () { bells(); timer = setTimeout(playNext, 2200); }, segDuration(s.text));
    }
    function tune(quiet) {
      fetch('/api/radio/wtfm').then(function (r) { return r.json(); }).then(function (d) {
        programme = (d && d.segments) || [];
        if (!programme.length) { toast('📻 the frequency is quiet'); return; }
        if (!quiet) toast('📻 WT-FM — the tree is on the air');
        playNext();
      }).catch(function () { toast('📻 static — try again'); });
    }
    function stop() {
      clearTimeout(timer); timer = null; idx = 0;
      ticker.style.display = 'none';
      if (root.Councilvoices) try { root.Councilvoices.stop(); } catch (e) {}
      try { speechSynthesis.cancel(); } catch (e) {}
    }
    chip.onclick = function () {
      on = !on; paint();
      if (on) tune(false); else { stop(); toast('📻 off air'); }
    };

    return { isOn: function () { return on; }, el: chip, ticker: ticker, stop: function () { on = false; paint(); stop(); } };
  }

  API.mount = mount;
  root.Wtfm = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
