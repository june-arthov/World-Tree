/* recorder.js — 🔴 recording + sound seeds (plan 63 E11/E12/E13 fused). Two moves:
 *   loopSeed(placeFn)  — record 8s of YOUR MIC -> upload (/api/public/upload, our disk, sovereign)
 *                        -> PLANT it in the world as a looping audionode at your feet. Layer several
 *                        people's seeds = LOOP-JAM: the room becomes a sequencer.
 *   mix(secs)          — record the MASTER mix (what your ears hear) -> upload -> shareable /uploads
 *                        link. TRANSPARENCY LAW: if live voice links exist, the room is told in chat
 *                        ('🔴 <name> is recording the mix') BEFORE recording starts — voices are
 *                        biometric; nobody is recorded in silence.
 * Recordings are webm/opus, land on OUR box, deletable. No MediaRecorder existed anywhere before this.
 * Pure helpers fname/needsAnnounce are node-testable: `node recorder.js`.
 */
(function (root) {
  'use strict';

  function fname(prefix, now) { var d = new Date(now || 0); return prefix + '-' + d.toISOString().slice(0, 19).replace(/[T:]/g, '-') + '.webm'; }
  function needsAnnounce(links) { return (links | 0) > 0; }

  var API = { fname: fname, needsAnnounce: needsAnnounce };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.strictEqual(fname('loop', 0), 'loop-1970-01-01-00-00-00.webm');
      assert.ok(/^mix-\d{4}-/.test(fname('mix', 1783400000000)));
      assert.strictEqual(needsAnnounce(0), false);
      assert.strictEqual(needsAnnounce(2), true);
      assert.strictEqual(needsAnnounce(undefined), false);
      console.log('recorder self-test: 5/5 OK');
    }
    return;
  }

  function mount(opts) {
    opts = opts || {};
    var toast = opts.toast || function () {};
    var send = opts.send || function () {};
    var voice = opts.voice || function () { return null; };
    var myName = opts.name || 'someone';
    var busy = false;

    function record(stream, secs, mime) {
      return new Promise(function (resolve, reject) {
        var mr;
        try { mr = new MediaRecorder(stream, { mimeType: mime || 'audio/webm;codecs=opus' }); }
        catch (e) { try { mr = new MediaRecorder(stream); } catch (e2) { reject(e2); return; } }
        var chunks = [];
        mr.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
        mr.onstop = function () { resolve(new Blob(chunks, { type: mr.mimeType || 'audio/webm' })); };
        mr.onerror = function (e) { reject(e.error || e); };
        mr.start();
        setTimeout(function () { try { mr.stop(); } catch (e) { reject(e); } }, Math.max(1, secs) * 1000);
      });
    }

    function upload(blob, name) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () {
          var b64 = String(r.result).split(',')[1];
          fetch('/api/public/upload', { method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ name: name, mime: 'audio/webm', dataBase64: b64 }) })
            .then(function (x) { return x.json(); })
            .then(function (j) { j && j.url ? resolve(j.url) : reject(new Error(j && j.error || 'upload failed')); })
            .catch(reject);
        };
        r.onerror = function () { reject(new Error('read failed')); };
        r.readAsDataURL(blob);
      });
    }

    // E11+E13: record your mic 8s -> upload -> plant as a looping sound seed via placeFn(url)
    function loopSeed(placeFn, secs) {
      if (busy) { toast('already recording'); return Promise.resolve(null); }
      if (!navigator.mediaDevices || !window.MediaRecorder) { toast('no recorder here'); return Promise.resolve(null); }
      busy = true; secs = secs || 8;
      toast('🔴 recording your loop (' + secs + 's)… make some sound');
      return navigator.mediaDevices.getUserMedia({ audio: true }).then(function (mic) {
        return record(mic, secs).then(function (blob) {
          mic.getTracks().forEach(function (t) { t.stop(); });
          toast('☁ planting your loop…');
          return upload(blob, fname('loop', Date.now()));
        });
      }).then(function (url) {
        busy = false;
        var id = placeFn ? placeFn(url) : null;
        toast('🌱 loop seed planted — it plays where you stood');
        return { url: url, id: id };
      }).catch(function (e) { busy = false; toast('recording failed: ' + (e && e.message || e)); return null; });
    }

    // E12: record the master mix -> shareable link. Announces to the room when voices are live.
    function mix(secs) {
      if (busy) { toast('already recording'); return Promise.resolve(null); }
      if (!root.Audiobus || !root.Audiobus.recordTap || !window.MediaRecorder) { toast('no mix recorder here'); return Promise.resolve(null); }
      busy = true; secs = secs || 15;
      var v = voice(), links = v && v.links ? v.links() : 0;
      if (needsAnnounce(links)) { try { send(root.Net ? Net.buildChat('🔴 ' + myName + ' is recording the room mix (' + secs + 's)') : { type: 'room-chat', text: '🔴 recording' }); } catch (e) {} }
      var stream = root.Audiobus.recordTap();
      if (!stream) { busy = false; toast('no audio graph yet'); return Promise.resolve(null); }
      toast('🔴 recording the mix (' + secs + 's)…');
      return record(stream, secs).then(function (blob) {
        toast('☁ saving…');
        return upload(blob, fname('mix', Date.now()));
      }).then(function (url) {
        busy = false;
        try { navigator.clipboard && navigator.clipboard.writeText(location.origin + url); } catch (e) {}
        try { send(root.Net ? Net.buildChat('💿 mix saved: ' + url) : { type: 'room-chat', text: '💿 ' + url }); } catch (e) {}
        toast('💿 mix saved — link shared in chat');
        return url;
      }).catch(function (e) { busy = false; toast('mix failed: ' + (e && e.message || e)); return null; });
    }

    return { loopSeed: loopSeed, mix: mix, busy: function () { return busy; } };
  }

  API.mount = mount;
  root.Recorder = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
