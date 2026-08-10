/* the-mirror.js — browse + add to your private, encrypted reflection journal, per
 * rnd/MIRROR-UX-INTERFACE-MAP.md ("the-mirror.js NEW — private journal UI, own view, no 3D dep").
 * Pure UI on top of the already-shipped server/services/mirror.js — no new endpoints. Lists all
 * 9 domains with counts, lets you open one to read past entries (decrypted client-side) and add
 * a new one. Self-contained IIFE, own modal, removed on close. Entry point: openTheMirror().
 *
 * Same encryption contract as the-unconcealing.js: AES-GCM key via Identikey.deriveKey
 * ('reflection-v1'), wire format base64(12-byte IV ++ ciphertext). Kept as its own small copy
 * here rather than a shared util, matching this codebase's existing self-contained-module style
 * (each of identikey.js/passport.js/alliance.js/hypersigil.js/mirror.js already does its own thing).
 */
(function () {
  'use strict';

  var DOMAINS = [
    { key: 'origin', label: 'Origin', glyph: '🌱' },
    { key: 'shadow', label: 'Shadow', glyph: '🌑' },
    { key: 'polarities', label: 'Polarities', glyph: '⚖️' },
    { key: 'vessel', label: 'Vessel', glyph: '🫀' },
    { key: 'flow', label: 'Flow', glyph: '🌊' },
    { key: 'fire', label: 'Fire', glyph: '🔥' },
    { key: 'values', label: 'Values', glyph: '🧭' },
    { key: 'capabilities', label: 'Capabilities', glyph: '🛠' },
    { key: 'telos', label: 'Telos', glyph: '✶' }
  ];

  // One real, cited, surface-tier candidate per domain from rnd/PHASE0-CONTENT-FOUNDATIONS.md's
  // deep-research pass (Attachment Theory, IFS, Bem, MAIA-2, Klontz, SDT, Schwartz, VIA, Frankl —
  // full citations there) — a suggestion above the blank box, never a required field. Was sitting
  // unused since 2026-08-06 (bd dashboard_v3-y0vo.1); this is that swap.
  var PROMPTS = {
    origin: 'What did your household teach you, without ever saying it out loud, about whether the world was safe?',
    shadow: 'What’s a mistake you keep making in slightly different costumes — same pattern, different situation?',
    polarities: 'What’s the first thing you do in an argument — get louder, go quiet, get logical, or get out?',
    vessel: 'Right now, without changing anything — what’s the first thing you notice in your body?',
    flow: 'Think back to an early memory involving money. What did that moment quietly teach you money means?',
    fire: 'Think of something you do without needing to force yourself. What makes it easy to start?',
    values: 'Pick one value you claim and one you actually live by that compete (freedom vs. security, say). Which wins when you’re tired?',
    capabilities: 'What’s something you can already do that people come to you for?',
    telos: 'What’s a small, ordinary thing that reliably gives you a reason to get out of bed — not the big dream, the daily one?'
  };

  function b64(bytes) { var s = ''; for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]); return btoa(s); }
  function fromB64(str) { var bin = atob(str); var out = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i); return out; }
  function esc(s) { var d = document.createElement('div'); d.textContent = s == null ? '' : s; return d.innerHTML; }
  function toast(msg) { if (typeof window.showNotification === 'function') window.showNotification('The Mirror', msg); }

  async function encryptReflection(key, obj) {
    var iv = crypto.getRandomValues(new Uint8Array(12));
    var pt = new TextEncoder().encode(JSON.stringify(obj));
    var ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, pt));
    var combined = new Uint8Array(iv.length + ct.length);
    combined.set(iv, 0); combined.set(ct, iv.length);
    return b64(combined);
  }
  async function decryptReflection(key, ciphertextB64) {
    var combined = fromB64(ciphertextB64);
    var iv = combined.slice(0, 12), ct = combined.slice(12);
    var pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv }, key, ct);
    return JSON.parse(new TextDecoder().decode(pt));
  }

  function fmtWhen(iso) {
    try { var d = new Date(iso); return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) + ' · ' + d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); }
    catch (e) { return ''; }
  }

  function openTheMirror() {
    if (!window.Identikey || !window.Identikey.deriveKey) { toast('Still loading — try again in a moment.'); return; }
    var prior = document.getElementById('the-mirror-modal');
    if (prior) prior.remove();

    var state = { view: 'loading', domain: null, entries: [], coherence: null };   // entries: [{domain, text, createdAt}] decrypted, this session only — never persisted in the clear

    var modal = document.createElement('div');
    modal.id = 'the-mirror-modal';
    modal.style.cssText = 'position:fixed; inset:0; z-index:10000; background:rgba(0,0,0,0.72); backdrop-filter:blur(8px); display:flex; justify-content:center; align-items:center; padding:16px;';
    modal.innerHTML =
      '<div class="glass-panel" style="width:520px; max-width:100%; max-height:90vh; padding:0; border-radius:14px; display:flex; flex-direction:column; overflow:hidden;">' +
        '<div style="padding:18px 22px 10px; border-bottom:1px solid var(--border-color); display:flex; align-items:center; justify-content:space-between;">' +
          '<div><h3 style="margin:0; font-size:1rem;">🪞 The Mirror</h3>' +
          '<p style="margin:4px 0 0; font-size:0.7rem; color:var(--text-muted);">Private, encrypted. Only you can read what\'s here.</p></div>' +
        '</div>' +
        '<div id="tm-body" style="padding:18px 22px; overflow-y:auto; flex:1;"></div>' +
        '<div id="tm-footer" style="display:flex; gap:8px; justify-content:flex-end; padding:14px 22px; border-top:1px solid var(--border-color);"></div>' +
      '</div>';
    document.body.appendChild(modal);
    modal.addEventListener('click', function (e) { if (e.target === modal) modal.remove(); });

    function footer(buttons) {
      var f = modal.querySelector('#tm-footer');
      f.innerHTML = '';
      buttons.forEach(function (b) {
        var btn = document.createElement('button');
        btn.className = 'btn btn-sm ' + (b.primary ? 'btn-primary glow-btn' : 'btn-secondary');
        btn.textContent = b.label;
        btn.onclick = b.onClick;
        f.appendChild(btn);
      });
    }

    async function loadEntries() {
      state.view = 'loading'; renderDomains();
      var key = await window.Identikey.deriveKey('reflection-v1');
      var signed = await window.Identikey.sign('list-mirror');
      if (!signed) { toast('Could not sign — no IdentiKey.'); return; }
      var r = await fetch('/api/mirror/list', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) });
      var j = await r.json();
      if (!j || !j.success) { toast((j && j.error) || 'could not load your Mirror'); return; }
      var out = [];
      for (var i = 0; i < j.entries.length; i++) {
        var e = j.entries[i];
        try {
          var plain = await decryptReflection(key, e.ciphertext);
          out.push({ id: e.id, domain: e.domain, text: plain.text, createdAt: e.createdAt });
        } catch (err) { out.push({ id: e.id, domain: e.domain, text: null, createdAt: e.createdAt }); }   // undecryptable — show as such, never crash the list
      }
      state.entries = out;
      state.view = 'domains';
      renderDomains();

      // Phase 5's "diminish entropy" score — private, self-facing only, never public. Fetched
      // after the main list so a slow/failed call can't block reading your own entries.
      try {
        var csigned = await window.Identikey.sign('coherence');
        var cr = await fetch('/api/mirror/coherence', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(csigned) });
        var cj = await cr.json();
        if (cj && cj.success) { state.coherence = cj.coherence; if (state.view === 'domains') renderDomains(); }
      } catch (e) { /* coherence is a nice-to-have header, never worth breaking the Mirror over */ }
    }

    function countFor(domainKey) { return state.entries.filter(function (e) { return e.domain === domainKey; }).length; }

    function renderDomains() {
      var body = modal.querySelector('#tm-body');
      if (state.view === 'loading') {
        body.innerHTML = '<p style="text-align:center; color:var(--text-muted); font-size:0.85rem; padding:30px 0;">Reading your Mirror…</p>';
        footer([{ label: 'Close', onClick: function () { modal.remove(); } }]);
        return;
      }
      var coherenceHtml = '';
      if (state.coherence) {
        var c = state.coherence;
        coherenceHtml = '<div style="margin-bottom:14px; padding:10px 12px; border:1px solid var(--border-color); border-radius:8px; display:flex; align-items:center; justify-content:space-between;">' +
          '<div><div style="font-size:0.85rem; font-weight:600;">' + esc(c.label) + '</div>' +
          '<div style="font-size:0.62rem; color:var(--text-muted);">Yours alone — never shown to anyone else. What you bring back to the world, though, shows up in every quest you walk.</div></div>' +
          '<div style="font-size:1.3rem; font-weight:700;">' + c.score + '%</div></div>';
      }
      body.innerHTML = coherenceHtml + '<div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">' +
        DOMAINS.map(function (d) {
          var n = countFor(d.key);
          return '<button class="btn btn-secondary btn-sm tm-domain-btn" data-domain="' + d.key + '" style="display:flex; align-items:center; justify-content:space-between; text-align:left;">' +
            '<span>' + d.glyph + ' ' + esc(d.label) + '</span>' +
            '<span style="font-size:0.7rem; color:var(--text-muted);">' + (n || '—') + '</span></button>';
        }).join('') + '</div>';
      body.querySelectorAll('.tm-domain-btn').forEach(function (btn) {
        btn.onclick = function () { state.view = 'detail'; state.domain = btn.getAttribute('data-domain'); renderDetail(); };
      });
      footer([{ label: 'Close', onClick: function () { modal.remove(); } }]);
    }

    function renderDetail() {
      var body = modal.querySelector('#tm-body');
      var d = DOMAINS.filter(function (x) { return x.key === state.domain; })[0];
      var mine = state.entries.filter(function (e) { return e.domain === state.domain; }).slice().reverse();   // newest first
      body.innerHTML =
        '<p style="font-size:0.72rem; color:var(--text-muted); text-transform:uppercase; letter-spacing:0.04em; margin:0 0 10px;">' + d.glyph + ' ' + esc(d.label) + '</p>' +
        (PROMPTS[d.key] ? '<p style="font-size:0.8rem; font-style:italic; color:var(--text-primary); background:rgba(167,139,250,0.08); border-left:2px solid var(--color-primary,#a78bfa); padding:8px 10px; margin:0 0 12px;">A place to start, not a requirement — ' + esc(PROMPTS[d.key]) + '</p>' : '') +
        // Shadow is flagged as the highest-risk domain in the research pass — its own disclaimer,
        // not just the one-time intro on the Unconcealing (this view can be revisited any time).
        (d.key === 'shadow' ? '<p style="font-size:0.68rem; color:var(--text-muted); opacity:0.8; margin:0 0 14px;">This isn’t therapy or diagnosis. If this stirs up more than you want to sit with alone, a real person — a friend, or a counselor — is worth talking to.</p>' : '') +
        (mine.length ? mine.map(function (e) {
          return '<div style="padding:10px 0; border-bottom:1px solid var(--border-color);">' +
            '<div style="font-size:0.65rem; color:var(--text-muted); margin-bottom:4px;">' + esc(fmtWhen(e.createdAt)) + '</div>' +
            '<div style="font-size:0.85rem; white-space:pre-wrap;">' + (e.text === null ? '<span style="color:var(--text-muted); font-style:italic;">(could not decrypt this entry)</span>' : esc(e.text)) + '</div>' +
          '</div>';
        }).join('') : '<p style="font-size:0.8rem; color:var(--text-muted); padding:10px 0;">Nothing here yet.</p>') +
        '<div style="margin-top:14px;"><textarea id="tm-new" rows="3" placeholder="Add a reflection…" style="width:100%; padding:9px 10px; background:rgba(0,0,0,0.3); border:1px solid var(--border-color); border-radius:6px; color:var(--text-primary); font-size:0.85rem; resize:vertical; box-sizing:border-box;"></textarea></div>';
      footer([
        { label: '← All domains', onClick: function () { state.view = 'domains'; renderDomains(); } },
        { label: 'Add', primary: true, onClick: async function () {
          var text = modal.querySelector('#tm-new').value.trim();
          if (!text) return;
          var btn = modal.querySelector('#tm-footer .btn-primary');
          btn.disabled = true; btn.textContent = 'Sealing…';
          try {
            var key = await window.Identikey.deriveKey('reflection-v1');
            var ciphertext = await encryptReflection(key, { domain: state.domain, text: text });
            var signed = await window.Identikey.sign(JSON.stringify({ domain: state.domain, ciphertext: ciphertext, keyVersion: 1 }));
            var r = await fetch('/api/mirror/reflect', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(signed) });
            var j = await r.json();
            if (!j || !j.success) throw new Error((j && j.error) || 'write failed');
            state.entries.push({ id: j.entry.id, domain: state.domain, text: text, createdAt: j.entry.createdAt });
            renderDetail();
          } catch (e) {
            toast(e && e.message ? e.message : 'Could not save — try again.');
            btn.disabled = false; btn.textContent = 'Add';
          }
        } }
      ]);
    }

    loadEntries();
  }

  window.openTheMirror = openTheMirror;
})();
