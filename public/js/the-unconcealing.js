/* the-unconcealing.js — the Unconcealing fast pass (stage A) + the Forging (stage B), per
 * rnd/MIRROR-UX-INTERFACE-MAP.md. A short, GUIDED wizard (not a wall of fields) — an intro step
 * explains what's about to happen and why, each prompt explains what happens to that answer
 * (public Hypersigil vs. private Mirror) before asking it, and the reveal renders an actual
 * generated glyph instead of a bare emoji. Forges a Hypersigil (POST /api/hypersigil/forge) and
 * writes the two reflective answers into the always-private, encrypted Mirror
 * (POST /api/mirror/reflect). No 3D/engine dependency — this never touches
 * builderScene/Camera/Renderer, so it can never trip the null-guard bug class. Self-contained
 * IIFE, own modal, removed on close. Entry point: openTheUnconcealing().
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

  // A deterministic, generative glyph from the server-computed seed (hue/shapes/jitter/
  // radiusRatio) — same seed every time for the same key, so it's genuinely yours, not decoration.
  function drawGlyph(canvas, seed) {
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width, h = canvas.height, cx = w / 2, cy = h / 2;
    var n = Math.max(3, seed.shapes || 4);
    var jitter = typeof seed.jitter === 'number' ? seed.jitter : 0.3;
    var baseR = Math.min(w, h) / 2 * (seed.radiusRatio || 0.6);
    var hue = seed.hue || 0;
    ctx.clearRect(0, 0, w, h);
    var pts = [];
    for (var i = 0; i < n; i++) {
      var angle = (i / n) * Math.PI * 2 - Math.PI / 2;
      var r = baseR * (1 - jitter * 0.35 + Math.sin(i * 2.4 + hue) * jitter * 0.3);
      pts.push({ x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r });
    }
    ctx.beginPath();
    pts.forEach(function (p, i) { if (i === 0) ctx.moveTo(p.x, p.y); else ctx.lineTo(p.x, p.y); });
    ctx.closePath();
    ctx.strokeStyle = 'hsla(' + hue + ',70%,70%,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    pts.forEach(function (p, i) {
      var h2 = (hue + i * (360 / n)) % 360;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 7 + jitter * 8, 0, Math.PI * 2);
      ctx.fillStyle = 'hsla(' + h2 + ',75%,62%,0.9)';
      ctx.fill();
    });
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'hsla(' + hue + ',20%,95%,0.9)';
    ctx.fill();
  }

  var FIELD_STYLE = 'width:100%; padding:9px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; box-sizing:border-box;';
  var LABEL_STYLE = 'display:block; font-size:0.7rem; color:var(--text-muted); margin-bottom:4px;';

  function progressDots(step) {
    // steps 1-4 are the four prompts; 0 is intro, 5 is the reveal — no dots on those.
    if (step < 1 || step > 4) return '';
    var out = '<div style="display:flex; gap:6px; justify-content:center; margin-top:10px;">';
    for (var i = 1; i <= 4; i++) out += '<span style="width:6px; height:6px; border-radius:50%; background:' + (i <= step ? 'var(--color-primary,#a78bfa)' : 'var(--border-color)') + ';"></span>';
    return out + '</div>';
  }

  function openTheUnconcealing() {
    if (!window.Identikey || !window.Identikey.deriveKey) { toast('Still loading — try again in a moment.'); return; }
    var prior = document.getElementById('the-unconcealing-modal');
    if (prior) prior.remove();

    var state = { step: 0, ren: '', telos: '', shadow: '', origin: '' };

    var modal = document.createElement('div');
    modal.id = 'the-unconcealing-modal';
    modal.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(0,0,0,0.72); backdrop-filter:blur(8px); display:flex; justify-content:center; align-items:center; padding:16px;';
    modal.innerHTML =
      '<div class="glass-panel" style="width:480px; max-width:100%; max-height:90vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden;">' +
        '<div style="padding:18px 22px 10px; border-bottom:1px solid var(--border-color);">' +
          '<h3 style="margin:0; font-size:1rem;">✶ The Unconcealing</h3>' +
          '<div id="tu-progress"></div>' +
        '</div>' +
        '<div id="tu-body" style="padding:20px 22px; overflow-y:auto; flex:1;"></div>' +
        '<div id="tu-footer" style="display:flex; gap:8px; justify-content:flex-end; padding:14px 22px; border-top:1px solid var(--border-color);"></div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });

    function footer(buttons) {
      var f = modal.querySelector('#tu-footer');
      f.innerHTML = '';
      buttons.forEach(function (b) {
        var btn = document.createElement('button');
        btn.className = 'btn btn-sm ' + (b.primary ? 'btn-primary glow-btn' : 'btn-secondary');
        btn.textContent = b.label;
        btn.onclick = b.onClick;
        f.appendChild(btn);
      });
    }

    function render() {
      modal.querySelector('#tu-progress').innerHTML = progressDots(state.step);
      var body = modal.querySelector('#tu-body');

      if (state.step === 0) {
        body.innerHTML =
          '<p style="font-size:0.85rem; line-height:1.6; margin:0 0 12px;">Four short questions. Here is exactly what happens to each answer, before you write a word:</p>' +
          '<div style="display:flex; gap:10px; align-items:flex-start; margin-bottom:10px;"><span style="font-size:1rem;">🧭</span><p style="margin:0; font-size:0.8rem; color:var(--text-muted);"><b style="color:var(--text-primary);">Your name and your North Star are public.</b> They become your Hypersigil — the card other people see, like a title.</p></div>' +
          '<div style="display:flex; gap:10px; align-items:flex-start; margin-bottom:16px;"><span style="font-size:1rem;">🔒</span><p style="margin:0; font-size:0.8rem; color:var(--text-muted);"><b style="color:var(--text-primary);">Your shadow and your origin are private.</b> They\'re encrypted in your own browser before they\'re ever sent — not even our server can read them.</p></div>' +
          '<p style="font-size:0.75rem; color:var(--text-muted); margin:0 0 14px;">Nothing here is graded. Answer honestly, or leave the private ones blank if you\'re not ready — you can always come back.</p>' +
          '<p style="font-size:0.68rem; color:var(--text-muted); opacity:0.75; border-top:1px solid var(--border-color); padding-top:10px; margin:0;">This is self-reflection, not therapy, diagnosis, or professional advice. If anything here brings up more than you want to sit with alone, a real person is worth talking to — a friend, or a counselor.</p>';
        footer([
          { label: 'Not yet', onClick: function () { modal.remove(); } },
          { label: 'Begin →', primary: true, onClick: function () { state.step = 1; render(); } }
        ]);
        return;
      }

      if (state.step === 1) {
        body.innerHTML =
          '<p style="font-size:0.72rem; color:var(--color-primary,#a78bfa); text-transform:uppercase; letter-spacing:0.04em; margin:0 0 6px;">🧭 Public — part of your Hypersigil</p>' +
          '<label style="' + LABEL_STYLE + '">What do you want to be called, truly? This is your Ren.</label>' +
          '<input id="tu-ren" type="text" maxlength="60" placeholder="Your true name" value="' + esc(state.ren) + '" style="' + FIELD_STYLE + '">';
        footer([
          { label: '← Back', onClick: function () { state.ren = modal.querySelector('#tu-ren').value.trim(); state.step = 0; render(); } },
          { label: 'Next →', primary: true, onClick: function () {
            var v = modal.querySelector('#tu-ren').value.trim();
            if (!v) { toast('Your Ren is needed — it names your Hypersigil.'); return; }
            state.ren = v; state.step = 2; render();
          } }
        ]);
        setTimeout(function () { var el = modal.querySelector('#tu-ren'); if (el) el.focus(); }, 0);
        return;
      }

      if (state.step === 2) {
        body.innerHTML =
          '<p style="font-size:0.72rem; color:var(--color-primary,#a78bfa); text-transform:uppercase; letter-spacing:0.04em; margin:0 0 6px;">🧭 Public — part of your Hypersigil</p>' +
          '<label style="' + LABEL_STYLE + '">If you could not fail, what would you build? This is your Telos — your North Star, not a destination.</label>' +
          '<textarea id="tu-telos" maxlength="300" rows="3" style="' + FIELD_STYLE + ' resize:vertical;">' + esc(state.telos) + '</textarea>';
        footer([
          { label: '← Back', onClick: function () { state.telos = modal.querySelector('#tu-telos').value.trim(); state.step = 1; render(); } },
          { label: 'Next →', primary: true, onClick: function () {
            var v = modal.querySelector('#tu-telos').value.trim();
            if (!v) { toast('Your Telos is needed — it gives your Hypersigil a direction.'); return; }
            state.telos = v; state.step = 3; render();
          } }
        ]);
        setTimeout(function () { var el = modal.querySelector('#tu-telos'); if (el) el.focus(); }, 0);
        return;
      }

      if (state.step === 3) {
        body.innerHTML =
          '<p style="font-size:0.72rem; color:#7dd3c0; text-transform:uppercase; letter-spacing:0.04em; margin:0 0 6px;">🔒 Private — encrypted, only you can read this</p>' +
          '<label style="' + LABEL_STYLE + '">What’s a mistake you keep making in slightly different costumes — same pattern, different situation?</label>' +
          '<textarea id="tu-shadow" maxlength="2000" rows="4" placeholder="Optional — you can skip this" style="' + FIELD_STYLE + ' resize:vertical;">' + esc(state.shadow) + '</textarea>' +
          '<p style="font-size:0.66rem; color:var(--text-muted); opacity:0.75; margin:10px 0 0;">This isn’t therapy or diagnosis. If this stirs up more than you want to sit with alone, a real person — a friend, or a counselor — is worth talking to.</p>';
        footer([
          { label: '← Back', onClick: function () { state.shadow = modal.querySelector('#tu-shadow').value.trim(); state.step = 2; render(); } },
          { label: 'Next →', primary: true, onClick: function () {
            state.shadow = modal.querySelector('#tu-shadow').value.trim(); state.step = 4; render();
          } }
        ]);
        return;
      }

      if (state.step === 4) {
        body.innerHTML =
          '<p style="font-size:0.72rem; color:#7dd3c0; text-transform:uppercase; letter-spacing:0.04em; margin:0 0 6px;">🔒 Private — encrypted, only you can read this</p>' +
          '<label style="' + LABEL_STYLE + '">What did your household teach you, without ever saying it out loud, about whether the world was safe?</label>' +
          '<textarea id="tu-origin" maxlength="2000" rows="4" placeholder="Optional — you can skip this" style="' + FIELD_STYLE + ' resize:vertical;">' + esc(state.origin) + '</textarea>';
        footer([
          { label: '← Back', onClick: function () { state.origin = modal.querySelector('#tu-origin').value.trim(); state.step = 3; render(); } },
          { label: '✶ Forge my Hypersigil', primary: true, onClick: async function () {
            state.origin = modal.querySelector('#tu-origin').value.trim();
            var btn = modal.querySelector('#tu-footer .btn-primary');
            btn.disabled = true; btn.textContent = 'Forging…';
            try {
              var hs = await forge(state.ren, state.telos);
              if (state.shadow) await writeReflection('shadow', state.shadow);
              if (state.origin) await writeReflection('origin', state.origin);
              state.step = 5; renderReveal(hs);
            } catch (e) {
              toast(e && e.message ? e.message : 'Something went wrong — try again.');
              btn.disabled = false; btn.textContent = '✶ Forge my Hypersigil';
            }
          } }
        ]);
        return;
      }
    }

    // step 5 (the reveal) needs the forged hypersigil, so it's rendered directly rather than
    // through the shared render() dispatcher above.
    function renderReveal(hs) {
      modal.querySelector('#tu-progress').innerHTML = '';
      var body = modal.querySelector('#tu-body');
      body.innerHTML =
        '<div style="text-align:center; padding:4px 0;">' +
          '<canvas id="tu-glyph" width="140" height="140" style="margin:0 auto 12px; display:block;"></canvas>' +
          '<div style="font-size:1.1rem; font-weight:600; margin-bottom:4px;">' + esc(hs.ren) + '</div>' +
          '<div style="font-size:0.78rem; color:var(--text-muted); margin-bottom:14px;">' + esc(hs.tonal && hs.tonal.glyph || '') + ' ' + esc(hs.tonal && hs.tonal.name || '') + ' &nbsp;·&nbsp; bija ' + esc(hs.bija) + '</div>' +
          '<div style="font-size:0.85rem; font-style:italic; color:var(--text-primary); max-width:360px; margin:0 auto 18px;">“' + esc(hs.telos) + '”</div>' +
          '<p style="font-size:0.72rem; color:var(--text-muted); max-width:360px; margin:0 auto;">Your Hypersigil is forged — this card is what others see. What you shared about your shadow and your origin is sealed in the Mirror, private, always.</p>' +
          '<div style="margin:18px auto 0; max-width:360px; padding:12px 14px; border:1px solid #F5BE4F55; border-radius:10px; background:rgba(245,190,79,0.08); text-align:left;">' +
            '<div style="font-size:0.78rem; font-weight:600; margin-bottom:4px;">🗝 Save your key now</div>' +
            '<div style="font-size:0.68rem; color:var(--text-muted); margin-bottom:8px;">Your name, Mirror, and everything above only exist because of this key. Nobody — not us, not anyone — can recover it if this browser loses it. One file, saved once, is the only backup that exists.</div>' +
            '<button type="button" id="tu-savekey" class="btn btn-sm btn-secondary">⬇ Download my key</button>' +
            '<span id="tu-savekey-status" style="font-size:0.68rem; color:#57E2CE; margin-left:8px;"></span>' +
          '</div>' +
        '</div>';
      footer([
        { label: 'Close', onClick: function () { modal.remove(); } },
        { label: '🚀 Enter your ship →', primary: true, onClick: function () { window.location.href = '/dreamfield1/'; } }
      ]);
      var canvas = modal.querySelector('#tu-glyph');
      if (canvas && hs.glyphSeed) drawGlyph(canvas, hs.glyphSeed);
      var saveBtn = modal.querySelector('#tu-savekey');
      if (saveBtn) saveBtn.addEventListener('click', async function () {
        try {
          if (!window.Identikey || !window.Identikey.exportKey) throw new Error('key module not loaded');
          var blob = await window.Identikey.exportKey();
          if (!blob) throw new Error('nothing to export yet');
          var url = URL.createObjectURL(new Blob([JSON.stringify(blob, null, 2)], { type: 'application/json' }));
          var a = document.createElement('a');
          a.href = url; a.download = 'identikey-' + (blob.name || 'me') + '.json'; a.click();
          setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
          modal.querySelector('#tu-savekey-status').textContent = '✓ downloaded';
        } catch (e) {
          modal.querySelector('#tu-savekey-status').textContent = 'could not export — try again';
        }
      });
    }
    render();
  }

  window.openTheUnconcealing = openTheUnconcealing;

  // Editing an ALREADY-forged Hypersigil — a real, checked-first gap: forge() already upserts
  // (server/services/hypersigil.js keeps forgedAt, refreshes everything else), but there was no
  // UI path back to it after the first Unconcealing. A returning traveler doesn't need the
  // 5-step educational wizard again — they know what public/private means; they just want to
  // change their Ren or Telos. One screen, same forge()/drawGlyph() the wizard already uses.
  async function openHypersigilEditor(onSaved) {
    if (!window.Identikey || !window.Identikey.mine) { toast('Still loading — try again in a moment.'); return; }
    var prior = document.getElementById('the-unconcealing-modal');
    if (prior) prior.remove();
    var mine = await window.Identikey.mine();
    if (!mine || !mine.name) { toast('No IdentiKey yet — announce yourself first.'); return; }
    var r = await fetch('/api/hypersigil/' + encodeURIComponent(mine.name));
    var j = await r.json();
    if (!j || !j.success) { toast('Nothing forged yet — begin the Unconcealing first.'); return; }
    var hs = j.hypersigil;

    var modal = document.createElement('div');
    modal.id = 'the-unconcealing-modal';
    modal.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(0,0,0,0.72); backdrop-filter:blur(8px); display:flex; justify-content:center; align-items:center; padding:16px;';
    modal.innerHTML =
      '<div class="glass-panel" style="width:440px; max-width:100%; max-height:90vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden;">' +
        '<div style="padding:18px 22px 10px; border-bottom:1px solid var(--border-color); display:flex; align-items:center; gap:12px;">' +
          '<canvas id="tue-glyph" width="46" height="46" style="flex:none;"></canvas>' +
          '<div><h3 style="margin:0; font-size:1rem;">✎ Edit your Hypersigil</h3>' +
          '<div style="font-size:0.7rem; color:var(--text-muted);">' + esc(hs.tonal && hs.tonal.glyph || '') + ' ' + esc(hs.tonal && hs.tonal.name || '') + ' &nbsp;·&nbsp; bija ' + esc(hs.bija) + '</div></div>' +
        '</div>' +
        '<div style="padding:20px 22px; overflow-y:auto; flex:1;">' +
          '<p style="font-size:0.72rem; color:var(--color-primary,#a78bfa); text-transform:uppercase; letter-spacing:0.04em; margin:0 0 6px;">🧭 Public — part of your Hypersigil</p>' +
          '<label style="' + LABEL_STYLE + '">Your Ren — what you want to be called, truly.</label>' +
          '<input id="tue-ren" type="text" maxlength="60" value="' + esc(hs.ren) + '" style="' + FIELD_STYLE + ' margin-bottom:14px;">' +
          '<label style="' + LABEL_STYLE + '">Your Telos — your North Star, not a destination.</label>' +
          '<textarea id="tue-telos" maxlength="300" rows="3" style="' + FIELD_STYLE + ' resize:vertical;">' + esc(hs.telos) + '</textarea>' +
          '<p style="font-size:0.68rem; color:var(--text-muted); margin:10px 0 0;">Your Bija and Tonal stay yours — they come from your key, never from a form. Your shadow and origin live in the Mirror, untouched by this.</p>' +
        '</div>' +
        '<div id="tue-footer" style="display:flex; gap:8px; justify-content:flex-end; padding:14px 22px; border-top:1px solid var(--border-color);"></div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });
    var glyphCanvas = modal.querySelector('#tue-glyph');
    if (glyphCanvas && hs.glyphSeed) drawGlyph(glyphCanvas, hs.glyphSeed);

    var footerEl = modal.querySelector('#tue-footer');
    var saveBtn = document.createElement('button');
    saveBtn.className = 'btn btn-sm btn-primary glow-btn';
    saveBtn.textContent = 'Save changes';
    saveBtn.onclick = async function () {
      var ren = modal.querySelector('#tue-ren').value.trim();
      var telos = modal.querySelector('#tue-telos').value.trim();
      if (!ren || !telos) { toast('Ren and Telos are both needed.'); return; }
      saveBtn.disabled = true; saveBtn.textContent = 'Saving…';
      try {
        var updated = await forge(ren, telos);
        toast('Hypersigil updated.');
        modal.remove();
        if (typeof onSaved === 'function') onSaved(updated);
      } catch (e) {
        toast(e && e.message ? e.message : 'Could not save — try again.');
        saveBtn.disabled = false; saveBtn.textContent = 'Save changes';
      }
    };
    var closeBtn = document.createElement('button');
    closeBtn.className = 'btn btn-sm btn-secondary';
    closeBtn.textContent = 'Cancel';
    closeBtn.onclick = function () { modal.remove(); };
    footerEl.appendChild(closeBtn); footerEl.appendChild(saveBtn);
  }
  window.openHypersigilEditor = openHypersigilEditor;

  // Direct link support: #the-unconcealing (registered in index.html's Router as an alias for
  // the dashboard view) auto-opens the modal once the dashboard settles. Wrapped so a timing
  // hiccup here can never break the router or the dashboard it decorates.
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
