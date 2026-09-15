/* facecam.js — Live Face + effects (plan 62, Ozone ingest). Capture the local webcam -> a processing canvas
 * -> a THREE.CanvasTexture, through a FACE-EFFECTS pipeline: 'raw', 'frame' (soft circular alpha window — the
 * gaussian-round transparent frame), and 'cutout' (background/body removed via MediaPipe Selfie Segmentation,
 * loaded on demand; falls back to 'frame' if unavailable). Self-preview PiP shows the processed face. Exposes
 * stream() (for voice.js video-track, stone 3) + texture() (for avatar.js face-plane, stone 2). Sovereign:
 * getUserMedia + client-side ML (no data leaves the browser) — NO Twilio. Camera OFF by default; consent-only.
 *
 * Pure helpers fitPlane / aspectOf / pickConstraints / softAlpha / EFFECTS are node-testable: `node facecam.js`.
 */
(function (root) {
  'use strict';

  var EFFECTS = ['raw', 'frame', 'cutout'];
  function fitPlane(aspect, h) { h = +h || 0.5; aspect = +aspect || (4 / 3); return { w: h * aspect, h: h }; }
  function aspectOf(vw, vh) { vw = +vw || 0; vh = +vh || 0; return vh > 0 ? vw / vh : (4 / 3); }
  function pickConstraints(quality) {
    var q = { low: { width: 160, height: 120, frameRate: 12 }, med: { width: 320, height: 240, frameRate: 20 }, high: { width: 640, height: 480, frameRate: 30 } };
    return { audio: false, video: Object.assign({ facingMode: 'user' }, q[quality] || q.med) };
  }
  // soft radial alpha at normalized distance d (0=center,1=edge): 1 inside r0, feathered to 0 by r1
  function softAlpha(d, r0, r1) { r0 = r0 == null ? 0.6 : r0; r1 = r1 == null ? 0.95 : r1; if (d <= r0) return 1; if (d >= r1) return 0; return 1 - (d - r0) / (r1 - r0); }

  var API = { EFFECTS: EFFECTS, fitPlane: fitPlane, aspectOf: aspectOf, pickConstraints: pickConstraints, softAlpha: softAlpha };

  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      assert.deepStrictEqual(fitPlane(2, 0.5), { w: 1, h: 0.5 });
      assert.ok(Math.abs(aspectOf(640, 480) - 1.3333) < 0.01);
      assert.strictEqual(aspectOf(1, 0), 4 / 3);
      assert.strictEqual(pickConstraints('low').video.width, 160);
      assert.strictEqual(pickConstraints().audio, false);
      assert.strictEqual(softAlpha(0.3), 1);          // inside -> opaque
      assert.strictEqual(softAlpha(0.99), 0);         // outside -> transparent
      assert.ok(softAlpha(0.775, 0.6, 0.95) > 0.4 && softAlpha(0.775, 0.6, 0.95) < 0.6); // feathered mid
      assert.deepStrictEqual(EFFECTS, ['raw', 'frame', 'cutout']);
      console.log('facecam self-test: 9/9 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var toast = opts.toast || function () {};
    var video = document.createElement('video'); video.autoplay = true; video.muted = true; video.playsInline = true;
    var canvas = document.createElement('canvas'), cx = canvas.getContext('2d');
    var mask = document.createElement('canvas'), mcx = mask.getContext('2d');   // reusable radial-alpha mask
    var stream = null, texture = null, on = false, preview = null, effect = 'frame', seg = null, segReady = false, outstr = null;
    canvas.width = 256; canvas.height = 256;

    function buildMask(w, h) {
      if (mask.width === w && mask._built) return; mask.width = w; mask.height = h; mask._built = true;
      var g = mcx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.30, w / 2, h / 2, Math.min(w, h) * 0.5);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.7, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      mcx.clearRect(0, 0, w, h); mcx.fillStyle = g; mcx.fillRect(0, 0, w, h);
    }
    function draw() {
      if (!on || !video.videoWidth) return;
      var w = canvas.width, h = canvas.height;
      cx.save(); cx.clearRect(0, 0, w, h); cx.translate(w, 0); cx.scale(-1, 1);   // mirror (selfie)
      cx.drawImage(video, 0, 0, w, h); cx.restore();
      if (effect === 'frame') { cx.globalCompositeOperation = 'destination-in'; buildMask(w, h); cx.drawImage(mask, 0, 0); cx.globalCompositeOperation = 'source-over'; }
      else if (effect === 'cutout') { applyCutout(w, h); }
      if (texture) texture.needsUpdate = true;
    }
    // background/body removal via MediaPipe Selfie Segmentation (loaded on demand)
    function loadSeg() {
      if (seg || window.__facecamSegLoading) return; window.__facecamSegLoading = true;
      var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/selfie_segmentation.js';
      s.onload = function () {
        try {
          seg = new window.SelfieSegmentation({ locateFile: function (f) { return 'https://cdn.jsdelivr.net/npm/@mediapipe/selfie_segmentation/' + f; } });
          seg.setOptions({ modelSelection: 1 });
          seg.onResults(function (r) { lastSeg = r; segReady = true; });
        } catch (e) { toast('cutout unavailable — using frame'); effect = 'frame'; }
      };
      s.onerror = function () { toast('cutout model blocked — using frame'); effect = 'frame'; };
      document.head.appendChild(s);
    }
    var lastSeg = null;
    function applyCutout(w, h) {
      if (!segReady || !lastSeg || !lastSeg.segmentationMask) { // not ready -> soft frame meanwhile
        cx.globalCompositeOperation = 'destination-in'; buildMask(w, h); cx.drawImage(mask, 0, 0); cx.globalCompositeOperation = 'source-over'; return;
      }
      cx.globalCompositeOperation = 'destination-in'; cx.drawImage(lastSeg.segmentationMask, 0, 0, w, h); cx.globalCompositeOperation = 'source-over';
    }

    function makePreview() {
      if (preview) return;
      var css = document.createElement('style');
      css.textContent = '#facecam-pip{position:fixed;right:12px;bottom:110px;z-index:9;width:132px;border:2px solid #6fd8ff;border-radius:12px;overflow:hidden;background:transparent;box-shadow:0 6px 20px rgba(0,0,0,.5);}#facecam-pip canvas{width:100%;display:block;}#facecam-pip .bar{display:flex;justify-content:space-between;background:rgba(6,14,26,.85);}#facecam-pip .bar span{cursor:pointer;color:#cfe9ff;font:900 12px system-ui;padding:3px 7px;}';
      document.head.appendChild(css);
      preview = document.createElement('div'); preview.id = 'facecam-pip';
      preview.appendChild(canvas);
      var bar = document.createElement('div'); bar.className = 'bar';
      var fx = document.createElement('span'); fx.textContent = '✨ ' + effect; fx.title = 'cycle face effect'; fx.onclick = function () { self.cycleEffect(); fx.textContent = '✨ ' + effect; };
      var x = document.createElement('span'); x.textContent = '✕'; x.title = 'camera off'; x.onclick = function () { self.stop(); };
      bar.appendChild(fx); bar.appendChild(x); preview.appendChild(bar); document.body.appendChild(preview);
    }

    var self = {
      isOn: function () { return on; },
      effect: function () { return effect; },
      setEffect: function (e) { if (EFFECTS.indexOf(e) !== -1) { effect = e; if (e === 'cutout') loadSeg(); } },
      cycleEffect: function () { effect = EFFECTS[(EFFECTS.indexOf(effect) + 1) % EFFECTS.length]; if (effect === 'cutout') loadSeg(); toast('face fx: ' + effect); return effect; },
      start: function (quality) {
        if (on) return Promise.resolve(true);
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { toast('📷 no camera API'); return Promise.resolve(false); }  // resolve like the denied path — callers .then(ok) without a .catch
        return navigator.mediaDevices.getUserMedia(pickConstraints(quality)).then(function (s) {
          stream = s; video.srcObject = s; video.play().catch(function () {});
          texture = new THREE.CanvasTexture(canvas); if (THREE.sRGBEncoding) texture.encoding = THREE.sRGBEncoding;
          on = true; makePreview(); toast('📷 camera on — face is live (P2P, consent-only)');
          if (opts.onStart) try { opts.onStart(s); } catch (e) {}
          return true;
        }).catch(function () { toast('📷 camera denied'); return false; });
      },
      stop: function () {
        on = false;
        try { if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
        try { if (outstr) outstr.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}   // the canvas-capture track is live too — or it leaks per toggle
        outstr = null;
        stream = null; if (texture) { try { texture.dispose(); } catch (e) {} texture = null; }
        if (preview) { preview.remove(); preview = null; }
        if (opts.onStop) try { opts.onStop(); } catch (e) {}
        toast('📷 camera off');
      },
      toggle: function () { return on ? (this.stop(), false) : this.start(); },
      stream: function () { return stream; },                // raw webcam (reference)
      // EFFECT-processed video for WebRTC/sharing (peers see the framed/cutout face). Cached —
      // captureStream() mints a NEW live track per call and nothing else could ever stop it.
      outStream: function (fps) { if (outstr) return outstr; try { outstr = canvas.captureStream ? canvas.captureStream(fps || 20) : stream; } catch (e) { outstr = stream; } return outstr; },
      texture: function () { return texture; },
      aspect: function () { return aspectOf(video.videoWidth, video.videoHeight); },
      update: function () {
        draw();
        if (effect === 'cutout' && seg && on && video.videoWidth) { try { seg.send({ image: video }); } catch (e) {} }
      }
    };
    return self;
  }

  API.mount = mount;
  root.Facecam = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
