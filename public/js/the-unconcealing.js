/* the-unconcealing.js — the Unconcealing fast pass (stage A) + the Forging (stage B), per
 * rnd/MIRROR-UX-INTERFACE-MAP.md. Four short prompts (Ren, Telos, one Shadow, one Origin) ->
 * forges a Hypersigil (POST /api/hypersigil/forge) and writes the two reflective answers into
 * the always-private, encrypted Mirror (POST /api/mirror/reflect). No 3D/engine dependency —
 * this never touches builderScene/Camera/Renderer, so it can never trip the null-guard bug class.
 * Self-contained IIFE, own modal, removed on close — matches the openAvatarSettings/
 * openMyPassport pattern already in app.js. Entry point: openTheUnconcealing().
 *
 * Encryption: AES-GCM key derived from the IdentiKey private key via Identikey.deriveKey()
 * (public/farmforge/lib/identikey.js) — deterministic, never leaves the browser, never stored.
 * Wire format: base64(12-byte random IV ++ AES-GCM ciphertext), matching server/services/mirror.js.
 */
(function () {
  'use strict';

  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }

  async function encryptReflection(obj) {
    var key = await window.Identikey.deriveKey('reflection-v1');
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var pt = new TextEncoder().encode(JSON.stringify(obj));
    var ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, pt));
    var combined = new Uint8Array(iv.length + ct.length);
    combined.set(iv, 0); combined.set(ct, iv.length);
    return b64(combined);
  }

  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  function toast(msg) { if (typeof window.showNotification === 'function') window.showNotification('The Mirror', msg); }

  async function writeReflection(domain, text) {
    var ciphertext = await encryptReflection({ domain: domain, text: text });
    var signed = await window.Identikey.sign(JSON.stringify({ domain: domain, ciphertext: ciphertext, keyVersion: 1 }));
    if (!signed) throw new Error('signing failed — no IdentiKey');
    var r = await fetch('/api/mirror/reflect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) });
    var j = await r.json();
    if (!j || !j.success) throw new Error((j && j.error) || 'reflection write failed');
  }

  async function forge(ren, telos) {
    await window.Identikey.announce('forging my Hypersigil');
    var signed = await window.Identikey.sign(JSON.stringify({ ren: ren, telos: telos }));
    if (!signed) throw new Error('signing failed — no IdentiKey');
    var r = await fetch('/api/hypersigil/forge', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) });
    var j = await r.json();
    if (!j || !j.success) throw new Error((j && j.error) || 'forging failed');
    return j.hypersigil;
  }

  function renderResult(modal, hs) {
    var body = modal.querySelector('#tu-body');
    body.innerHTML =
      '<div style="text-align:center; padding:8px 0;">' +
        '<div style="font-size:48px; margin-bottom:10px;">' + esc(hs.tonal && hs.tonal.glyph || '✶') + '</div>' +
        '<div style="font-size:1.1rem; font-weight:600; margin-bottom:4px;">' + esc(hs.ren) + '</div>' +
        '<div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:14px;">bija · ' + esc(hs.bija) + ' &nbsp;·&nbsp; tonal · ' + esc(hs.tonal && hs.tonal.name || '') + '</div>' +
        '<div style="font-size:0.85rem; font-style:italic; color:var(--text-primary); max-width:360px; margin:0 auto 18px;">“' + esc(hs.telos) + '”</div>' +
        '<p style="font-size:0.72rem; color:var(--text-muted); max-width:360px; margin:0 auto;">Your Hypersigil is forged. What you shared about your shadow and your origin stays in the Mirror — private, always, even from us.</p>' +
      '</div>';
    var footer = modal.querySelector('#tu-footer');
    footer.innerHTML = '<button class="btn btn-primary btn-sm" id="tu-done">Close</button>';
    footer.querySelector('#tu-done').onclick = function () { modal.remove(); };
  }

  function openTheUnconcealing() {
    if (!window.Identikey || !window.Identikey.deriveKey) { toast('Still loading — try again in a moment.'); return; }
    var prior = document.getElementById('the-unconcealing-modal');
    if (prior) prior.remove();

    var modal = document.createElement('div');
    modal.id = 'the-unconcealing-modal';
    modal.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(0,0,0,0.72); backdrop-filter:blur(8px); display:flex; justify-content:center; align-items:center; padding:16px;';
    modal.innerHTML =
      '<div class="glass-panel" style="width:480px; max-width:100%; max-height:90vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden;">' +
        '<div style="padding:18px 22px 12px; border-bottom:1px solid var(--border-color);">' +
          '<h3 style="margin:0; font-size:1rem;">✶ The Unconcealing</h3>' +
          '<p style="margin:4px 0 0; font-size:0.72rem; color:var(--text-muted);">Four short questions. Your name and your North Star become your Hypersigil — public. What you say about your shadow and your origin goes into the Mirror — private, always.</p>' +
        '</div>' +
        '<div id="tu-body" style="padding:18px 22px; overflow-y:auto; display:flex; flex-direction:column; gap:14px;">' +
          '<div><label class="av-lbl" style="display:block; font-size:0.7rem; color:var(--text-muted); margin-bottom:4px;">Your Ren — the name that is you</label>' +
            '<input id="tu-ren" type="text" maxlength="60" placeholder="What do you want to be called, truly?" style="width:100%; padding:9px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; box-sizing:border-box;"></div>' +
          '<div><label class="av-lbl" style="display:block; font-size:0.7rem; color:var(--text-muted); margin-bottom:4px;">Your Telos — if you could not fail, what would you build?</label>' +
            '<textarea id="tu-telos" maxlength="300" rows="2" style="width:100%; padding:9px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; resize:vertical; box-sizing:border-box;"></textarea></div>' +
          '<div><label class="av-lbl" style="display:block; font-size:0.7rem; color:var(--text-muted); margin-bottom:4px;">🔒 Private — what are you most afraid of?</label>' +
            '<textarea id="tu-shadow" maxlength="2000" rows="3" style="width:100%; padding:9px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; resize:vertical; box-sizing:border-box;"></textarea></div>' +
          '<div><label class="av-lbl" style="display:block; font-size:0.7rem; color:var(--text-muted); margin-bottom:4px;">🔒 Private — what childhood moment still echoes?</label>' +
            '<textarea id="tu-origin" maxlength="2000" rows="3" style="width:100%; padding:9px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; resize:vertical; box-sizing:border-box;"></textarea></div>' +
        '</div>' +
        '<div id="tu-footer" style="display:flex; gap:8px; justify-content:flex-end; padding:14px 22px; border-top:1px solid var(--border-color);">' +
          '<button class="btn btn-secondary btn-sm" id="tu-cancel">Not yet</button>' +
          '<button class="btn btn-primary btn-sm glow-btn" id="tu-forge">✶ Forge my Hypersigil</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });
    modal.querySelector('#tu-cancel').onclick = function () { modal.remove(); };

    modal.querySelector('#tu-forge').onclick = async function () {
      var ren = modal.querySelector('#tu-ren').value.trim();
      var telos = modal.querySelector('#tu-telos').value.trim();
      var shadow = modal.querySelector('#tu-shadow').value.trim();
      var origin = modal.querySelector('#tu-origin').value.trim();
      if (!ren || !telos) { toast('Your Ren and your Telos are needed to forge a Hypersigil.'); return; }
      var btn = modal.querySelector('#tu-forge');
      btn.disabled = true; btn.textContent = 'Forging…';
      try {
        var hs = await forge(ren, telos);
        if (shadow) await writeReflection('shadow', shadow);
        if (origin) await writeReflection('origin', origin);
        renderResult(modal, hs);
      } catch (e) {
        toast(e && e.message ? e.message : 'Something went wrong — try again.');
        btn.disabled = false; btn.textContent = '✶ Forge my Hypersigil';
      }
    };
  }

  window.openTheUnconcealing = openTheUnconcealing;

  // Direct link support: #the-unconcealing (registered in index.html's Router as an alias for
  // the dashboard view) auto-opens the modal once the dashboard is up. Wrapped so a timing hiccup
  // here can never break the router or the dashboard it decorates.
  function maybeAutoOpen() {
    try {
      if (window.location.hash.replace('#', '') !== 'the-unconcealing') return;
      setTimeout(function () { try { openTheUnconcealing(); } catch (e) {} }, 400);
    } catch (e) {}
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', maybeAutoOpen);
  else maybeAutoOpen();
  window.addEventListener('hashchange', maybeAutoOpen);
})();
