// vision-door.js — the SCIFI door: face, eye, retina, QR, image marker — recognized by sight.
//
// Master's wish (wish-1788546516154): "a face/eye/retina scan like a sci-fi option, or a QR code,
// or an image marker." The capture is browser-local (getUserMedia → base64 jpeg); the recognition
// rides the EXISTING perceiving eye (/api/dreamfield/perceive, kimi-k3) — no new endpoint, no lane
// overstep. A QR/marker fast-path: the encoded content IS the name, so the door recognizes it directly.
(function (root) {
  'use strict';

  function b64FromBlob(blob) {
    return new Promise(function (res, rej) {
      var r = new FileReader();
      r.onload = function () { res(String(r.result).split(',')[1] || ''); };
      r.onerror = rej;
      r.readAsDataURL(blob);
    });
  }

  // capture() — a single camera frame as base64 jpeg (no data: prefix), downscaled to 640px.
  function capture(opts) {
    opts = opts || {};
    return new Promise(function (res, rej) {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return rej(new Error('no camera'));
      navigator.mediaDevices.getUserMedia({ video: { facingMode: opts.facing || 'user' }, audio: false })
        .then(function (stream) {
          var v = document.createElement('video');
          v.srcObject = stream; v.setAttribute('playsinline', '');
          v.onloadedmetadata = function () {
            var c = document.createElement('canvas');
            c.width = Math.min(v.videoWidth || 640, 640); c.height = Math.min(v.videoHeight || 640, 640);
            c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
            var b64 = c.toDataURL('image/jpeg', 0.8).split(',')[1];
            stream.getTracks().forEach(function (t) { t.stop(); });
            res(b64 || '');
          };
          v.play().catch(rej);
        }).catch(rej);
    });
  }

  // recognize(b64, note) — the perceiving eye: what/who is this. Returns {ok, annotation}.
  function recognize(b64, note) {
    return fetch('/api/dreamfield/perceive', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: b64, note: note || 'recognize who or what this is — a face, an eye, a retina, a QR code, or an image marker', room: 'door' })
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false, error: 'the eye could not be reached' }; });
  }

  // see(b64) — the pixel-truth eye: the palette (the traveler's LIGHT). Returns {ok, palette}.
  function see(b64) {
    return fetch('/api/dreamfield/see', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: b64 })
    }).then(function (r) { return r.json(); }).catch(function () { return { ok: false }; });
  }

  root.VisionDoor = { capture: capture, recognize: recognize, see: see, b64FromBlob: b64FromBlob };
  if (typeof module !== 'undefined' && module.exports) module.exports = { capture: capture, recognize: recognize, see: see, b64FromBlob: b64FromBlob };
})(typeof window !== 'undefined' ? window : globalThis);
