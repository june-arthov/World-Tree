// field-voice.js — the field breathes: the wishes whisper, the poem drifts.
//
// The x10 "voice" extended to the field: the dojo speaks at the door; the field speaks as you stand
// in it. A slow breath — every pause, the next wish or the next verse is whispered (spoken if the
// voice is awake) and shown as a faint drifting line. The tree's whispers, heard in the field.
(function (root) {
  'use strict';

  var items = [];      // the breath queue: { text }
  var idx = 0;
  var overlay = null;
  var timer = null;

  function whisper(text) {
    if (root.Voice && root.Voice.speak) root.Voice.speak(text, 0.85);
    if (typeof document === 'undefined') return;
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'field-voice-overlay';
      overlay.style.cssText = 'position:fixed;bottom:70px;left:50%;transform:translateX(-50%);z-index:2147483400;max-width:70vw;text-align:center;font-size:11px;font-style:italic;color:#9aa0ab;opacity:0;transition:opacity 2s;pointer-events:none;font-family:monospace;';
      document.body.appendChild(overlay);
    }
    overlay.textContent = '“' + text + '”';
    overlay.style.opacity = '0.9';
    clearTimeout(overlay._t);
    overlay._t = setTimeout(function () { overlay.style.opacity = '0'; }, 9000);
  }

  function breathe() {
    if (!items.length) return;
    var it = items[idx % items.length];
    idx = (idx + 1) % items.length;
    whisper(it.text);
  }

  function mount(opts) {
    opts = opts || {};
    // the wishes — the tree's fruit, whispered
    fetch('/api/wishlist').then(function (r) { return r.json(); }).then(function (j) {
      var wishes = (j && j.wishes) || [];
      wishes.filter(function (w) { return w && w.status !== 'granted' && w.status !== 'done'; })
        .slice(0, 12).forEach(function (w) { items.push({ text: 'a wish — ' + String(w.text || '').slice(0, 110) }); });
    }).catch(function () {});
    // the poem — the tree's leaves, drifting
    fetch('/api/feed').then(function (r) { return r.json(); }).then(function (f) {
      if (root.LivingPoem && root.LivingPoem.verse) {
        root.LivingPoem.verse((f && f.deeds) || []).slice(0, 8).forEach(function (l) { items.push({ text: l }); });
      }
    }).catch(function () {});
    if (!timer) {
      timer = setInterval(breathe, 30000);
      setTimeout(breathe, 9000);   // the first breath
    }
    return { breathe: breathe, whisper: whisper };
  }

  root.FieldVoice = { mount: mount, whisper: whisper };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, whisper: whisper };

  // self-boot in the field (graceful — the voice and the poem are optional)
  if (typeof document !== 'undefined') {
    if (!root.__fieldVoice) root.__fieldVoice = mount({});
  }
})(typeof window !== 'undefined' ? window : globalThis);
