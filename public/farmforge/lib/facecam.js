/* facecam.js — Live Face stone 1 (plan 62, Ozone ingest). Capture the local webcam -> a THREE.VideoTexture
 * + a self-preview PiP, with an opt-in toggle. Exposes the MediaStream (for voice.js to add a video track,
 * stone 3) and a face-plane texture (for avatar.js to show faces, stone 2). Sovereign: raw getUserMedia +
 * our own WebRTC later — NO Twilio. Camera is OFF by default; explicit consent to turn on.
 *
 * Pure helpers fitPlane / pickConstraints / aspectOf are node-testable: `node facecam.js`.
 */
(function (root) {
  'use strict';

  // face-plane dimensions from a video aspect ratio + a target height (keeps faces un-stretched)
  function fitPlane(aspect, h) { h = +h || 0.5; aspect = +aspect || (4 / 3); return { w: h * aspect, h: h }; }
  function aspectOf(vw, vh) { vw = +vw || 0; vh = +vh || 0; return vh > 0 ? vw / vh : (4 / 3); }
  function pickConstraints(quality) {
    var q = { low: { width: 160, height: 120, frameRate: 12 }, med: { width: 320, height: 240, frameRate: 20 }, high: { width: 640, height: 480, frameRate: 30 } };
    return { audio: false, video: Object.assign({ facingMode: 'user' }, q[quality] || q.med) };
  }

  var API = { fitPlane: fitPlane, aspectOf: aspectOf, pickConstraints: pickConstraints };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.deepStrictEqual(fitPlane(2, 0.5), { w: 1, h: 0.5 });
      assert.deepStrictEqual(fitPlane(0, 0), { w: (4 / 3) * 0.5, h: 0.5 });   // defaults
      assert.ok(Math.abs(aspectOf(640, 480) - 1.3333) < 0.01);
      assert.strictEqual(aspectOf(100, 0), 4 / 3);                            // guard /0
      assert.strictEqual(pickConstraints('low').video.width, 160);
      assert.strictEqual(pickConstraints('bad').video.width, 320);           // -> med default
      assert.strictEqual(pickConstraints().audio, false);                    // facecam = video only (voice.js owns audio)
      console.log('facecam self-test: 7/7 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var toast = opts.toast || function () {};
    var video = document.createElement('video'); video.autoplay = true; video.muted = true; video.playsInline = true;
    var stream = null, texture = null, on = false, preview = null;

    function makePreview() {
      if (preview) return;
      var css = document.createElement('style');
      css.textContent = '#facecam-pip{position:fixed;right:12px;bottom:110px;z-index:9;width:132px;border:2px solid #6fd8ff;border-radius:10px;overflow:hidden;background:#05060e;box-shadow:0 6px 20px rgba(0,0,0,.6);}#facecam-pip video{width:100%;display:block;transform:scaleX(-1);}#facecam-pip .x{position:absolute;top:2px;right:4px;cursor:pointer;color:#fff;font:900 14px system-ui;text-shadow:0 1px 2px #000;}';
      document.head.appendChild(css);
      preview = document.createElement('div'); preview.id = 'facecam-pip';
      var v = document.createElement('video'); v.autoplay = true; v.muted = true; v.playsInline = true; v.srcObject = stream;
      var x = document.createElement('span'); x.className = 'x'; x.textContent = '✕'; x.title = 'turn camera off'; x.onclick = function () { self.stop(); };
      preview.appendChild(v); preview.appendChild(x); document.body.appendChild(preview);
    }

    var self = {
      isOn: function () { return on; },
      start: function (quality) {
        if (on) return Promise.resolve(true);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('📷 no camera API'); return Promise.reject(); }
        return navigator.mediaDevices.getUserMedia(pickConstraints(quality)).then(function (s) {
          stream = s; video.srcObject = s; video.play().catch(function () {});
          texture = new THREE.VideoTexture(video); if (THREE.sRGBEncoding) texture.encoding = THREE.sRGBEncoding;
          on = true; makePreview(); toast('📷 camera on — your face is live (P2P, consent-only)');
          if (opts.onStart) try { opts.onStart(s); } catch (e) {}
          return true;
        }).catch(function () { toast('📷 camera denied'); return false; });
      },
      stop: function () {
        on = false;
        try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        stream = null; if (texture) { try { texture.dispose(); } catch (e) {} texture = null; }
        if (preview) { preview.remove(); preview = null; }
        if (opts.onStop) try { opts.onStop(); } catch (e) {}
        toast('📷 camera off');
      },
      toggle: function () { return on ? (this.stop(), false) : this.start(); },
      stream: function () { return stream; },              // for voice.js to add the video track (stone 3)
      texture: function () { return texture; },            // for avatar.js face-plane (stone 2)
      aspect: function () { return aspectOf(video.videoWidth, video.videoHeight); },
      update: function () { if (texture) texture.needsUpdate = true; }
    };
    return self;
  }

  API.mount = mount;
  root.Facecam = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
