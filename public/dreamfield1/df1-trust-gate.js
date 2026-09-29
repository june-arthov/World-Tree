/* df1-trust-gate.js — Plan 24: THE TRUST GATE — passwordless onboarding for Dreamfield1.
 *
 * A first-room experience: the user arrives at the gate and chooses a trust path:
 *   1. FORGE — mint a fresh sovereign IdentiKey (Ed25519, browser-local). The original path.
 *   2. RECOVER — paste a previously exported recovery blob to restore a lost key.
 *   3. GOOGLE — sign in with Google; the server derives the same keypair from the Google sub.
 *      (requires GOOGLE_OAUTH_CLIENT_ID in .env — if missing, the button hides gracefully.)
 *
 * The gate is a PLACE, not a form. Dark starfield, the choice is the first act.
 * On success the gate calls Dreamfield1Gate.enter() and disappears.
 *
 *   DF1TrustGate.show()  — show the overlay (if no local key)
 *   DF1TrustGate.hide()  — dismiss
 *   DF1TrustGate.isOpen()
 *
 * Depends on /lib/identikey.js and /dreamfield1/dreamfield1-gate.js
 */
;(function (root) {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  var overlay = null;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function css() {
    return [
      'position:fixed;inset:0;z-index:9999',
      'background:radial-gradient(ellipse at 50% 30%, rgba(10,18,35,.92) 0%, rgba(2,4,12,.97) 70%)',
      'display:flex;align-items:center;justify-content:center',
      'font-family:ui-monospace,monospace;color:#bfe9f5'
    ].join(';');
  }

  function panelStyle() {
    return [
      'max-width:440px;width:90%;padding:36px 32px 28px',
      'background:rgba(8,14,26,.85);backdrop-filter:blur(20px)',
      'border:1px solid rgba(88,230,255,.25);border-radius:18px',
      'box-shadow:0 0 60px rgba(0,180,255,.06),0 8px 32px rgba(0,0,0,.5)',
      'text-align:center'
    ].join(';');
  }

  function btnStyle(accent) {
    var colors = {
      forge:  'background:linear-gradient(135deg,#1a3a5c,#2a6a8c);border-color:#58e6ff;color:#e6f6ff',
      recover:'background:rgba(20,30,50,.6);border-color:#3a5a7a;color:#8ab4d8',
      google: 'background:linear-gradient(135deg,#1a3a1c,#2a6a3c);border-color:#4a9a5a;color:#d6f6d6',
    };
    return 'display:block;width:100%;padding:14px 18px;margin:8px 0;border:1px solid #2a4a6a;'
      + 'border-radius:12px;font:600 14px ui-monospace,monospace;cursor:pointer;letter-spacing:.04em;'
      + 'transition:all .2s;' + (colors[accent] || colors.forge);
  }

  function build() {
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'df1-trust-gate';
    overlay.style.cssText = css();
    overlay.innerHTML = ''
      + '<div style="' + panelStyle() + '">'
      + '  <div style="font-size:2.2rem;margin-bottom:4px">🜨</div>'
      + '  <div style="font-size:.6rem;letter-spacing:.3em;color:#58e6ff;text-transform:uppercase;margin-bottom:2px">the dreamfield</div>'
      + '  <div style="font-size:.45rem;letter-spacing:.2em;color:#3a6a8a;text-transform:uppercase;margin-bottom:24px">choose your trust path</div>'
      + '  <div id="df1-tg-msg" style="min-height:20px;font-size:11px;color:#8a7a4a;margin-bottom:12px"></div>'
      + '  <button id="df1-tg-forge" style="' + btnStyle('forge') + '">⚒️ Forge a new key</button>'
      + '  <div style="font-size:9px;color:#4a6a8a;margin:2px 0 6px">mint a sovereign Ed25519 keypair in your browser — no email, no password, no server</div>'
      + '  <button id="df1-tg-recover" style="' + btnStyle('recover') + '">🔑 I have a recovery key</button>'
      + '  <div style="font-size:9px;color:#4a6a8a;margin:2px 0 6px">paste a previously exported recovery blob to restore your identity</div>'
      + '  <button id="df1-tg-google" style="' + btnStyle('google') + ';display:none">🌐 Enter with Google</button>'
      + '  <div id="df1-tg-google-note" style="font-size:9px;color:#4a6a8a;margin:2px 0 6px;display:none">sign in with Google for easier access + automatic recovery</div>'
      + '  <div id="df1-tg-recover-area" style="display:none;margin-top:12px;text-align:left">'
      + '    <textarea id="df1-tg-blob" placeholder="paste your recovery blob (JSON) here..." '
      + '      style="width:100%;height:80px;background:rgba(0,0,0,.4);border:1px solid #2a4a6a;border-radius:8px;'
      + '      color:#bfe9f5;font:10px monospace;padding:8px;resize:vertical"></textarea>'
      + '    <button id="df1-tg-restore" style="' + btnStyle('recover') + ';margin-top:6px">Restore identity</button>'
      + '  </div>'
      + '  <div style="margin-top:18px;font-size:9px;color:#3a4a5a;line-height:1.5">'
      + '    Your key is your identity. Nobody can reset it for you — that is sovereignty.<br>'
      + '    Export a recovery blob after entering, or link Google for automatic recovery.'
      + '  </div>'
      + '</div>';
    document.body.appendChild(overlay);
    wireButtons();
    checkGoogleAvailable();
    return overlay;
  }

  function msg(text, color) {
    var el = document.getElementById('df1-tg-msg');
    if (el) { el.textContent = text; el.style.color = color || '#8a7a4a'; }
  }

  function wireButtons() {
    var bForge = document.getElementById('df1-tg-forge');
    var bRecover = document.getElementById('df1-tg-recover');
    var bGoogle = document.getElementById('df1-tg-google');
    var bRestore = document.getElementById('df1-tg-restore');

    if (bForge) bForge.onclick = function () { doForge(); };
    if (bRecover) bRecover.onclick = function () {
      var area = document.getElementById('df1-tg-recover-area');
      if (area) area.style.display = area.style.display === 'none' ? 'block' : 'none';
    };
    if (bGoogle) bGoogle.onclick = function () { doGoogle(); };
    if (bRestore) {
      bRestore.type = 'button';
      bRestore.onclick = function (e) { e.preventDefault(); doRestore(); };
    }
  }

  // ── check if Google OAuth is configured ──
  function checkGoogleAvailable() {
    fetch('/api/dreamfield/gate/google').then(function (r) {
      return r.json();
    }).then(function (res) {
      if (res && res.ok && res.authUrl) {
        var btn = document.getElementById('df1-tg-google');
        var note = document.getElementById('df1-tg-google-note');
        if (btn) btn.style.display = 'block';
        if (note) note.style.display = 'block';
      }
    }).catch(function () {});
  }

  // ── PATH 1: FORGE — mint a fresh key ──
  async function doForge() {
    msg('⚒️ forging your key...', '#58e6ff');
    try {
      var me = await root.Identikey.mine();
      if (!me) { msg('forging failed — no WebCrypto', '#ff6a6a'); return; }
      msg('🔑 key minted: ' + me.short, '#8fdccd');
      var gate = root.Dreamfield1Gate;
      if (!gate) { msg('gate module not loaded', '#ff6a6a'); return; }
      var state = await gate.enter();
      if (state) {
        msg('🌱 born at ' + state.address, '#8fdccd');
        setTimeout(hide, 1500);
      } else {
        msg('gate entry failed — try again', '#ff6a6a');
      }
    } catch (e) {
      msg('error: ' + (e.message || e), '#ff6a6a');
    }
  }

  // ── PATH 2: RECOVER — restore from blob ──
  async function doRestore() {
    var ta = document.getElementById('df1-tg-blob');
    if (!ta || !ta.value.trim()) { msg('paste a recovery blob first', '#ff6a6a'); return; }
    msg('restoring identity...', '#58e6ff');
    try {
      var blob = JSON.parse(ta.value.trim());
      var result = await root.Identikey.restore(blob, { confirm: true });
      if (!result || !result.ok) {
        msg('restore failed: ' + (result && result.why || 'unknown'), '#ff6a6a');
        return;
      }
      msg('🔑 identity restored: ' + result.short, '#8fdccd');
      var gate = root.Dreamfield1Gate;
      if (gate) {
        var state = await gate.enter();
        if (state) {
          msg('welcome back — ' + state.address, '#8fdccd');
          setTimeout(hide, 1500);
        }
      }
    } catch (e) {
      msg('invalid recovery blob: ' + (e.message || e), '#ff6a6a');
    }
  }

  // ── PATH 3: GOOGLE — OAuth flow ──
  async function doGoogle() {
    msg('opening Google sign-in...', '#58e6ff');
    try {
      var res = await fetch('/api/dreamfield/gate/google').then(function (r) { return r.json(); });
      if (!res || !res.ok || !res.authUrl) {
        msg('Google sign-in not configured', '#ff6a6a');
        return;
      }
      // open popup
      var popup = window.open(res.authUrl, 'google-oauth', 'width=480,height=640,scrollbars=yes');
      if (!popup) {
        msg('popup blocked — allow popups for this site', '#ff6a6a');
        return;
      }
      // poll for redirect callback (the popup will redirect to our callback URL
      // which sends a postMessage with the key JWK)
      var pollT = setInterval(function () {
        try {
          if (popup.closed) { clearInterval(pollT); msg('Google sign-in cancelled', '#8a7a4a'); return; }
          // the callback page will postMessage the result
        } catch (e) {}
      }, 500);

      // listen for the postMessage from the callback
      window.addEventListener('message', function onGoogleMsg(ev) {
        if (ev.origin !== location.origin) return;
        if (!ev.data || ev.data.type !== 'df1-google-key') return;
        window.removeEventListener('message', onGoogleMsg);
        clearInterval(pollT);
        try { popup.close(); } catch (e) {}
        handleGoogleKey(ev.data.jwk);
      });
    } catch (e) {
      msg('Google error: ' + (e.message || e), '#ff6a6a');
    }
  }

  async function handleGoogleKey(jwk) {
    msg('🔑 Google key received, importing...', '#58e6ff');
    try {
      // the server sent a JWK pair — import it as our IdentiKey
      var blob = { v: 'identikey-recovery/v1', priv: jwk.priv, pub: jwk.pub };
      var result = await root.Identikey.restore(blob, { confirm: true });
      if (!result || !result.ok) {
        msg('import failed: ' + (result && result.why || 'unknown'), '#ff6a6a');
        return;
      }
      msg('🔑 identity: ' + result.short, '#8fdccd');
      var gate = root.Dreamfield1Gate;
      if (gate) {
        var state = await gate.enter();
        if (state) {
          msg('🌱 born at ' + state.address, '#8fdccd');
          setTimeout(hide, 1500);
        }
      }
    } catch (e) {
      msg('import error: ' + (e.message || e), '#ff6a6a');
    }
  }

  // ── public API ──
  function show() {
    build();
    overlay.style.display = 'flex';
  }

  function hide() {
    if (overlay) overlay.style.display = 'none';
  }

  function isOpen() {
    return overlay && overlay.style.display !== 'none';
  }

  // ── auto-show on first visit if no local key ──
  async function autoShow() {
    try {
      var hasKey = await root.Identikey.hasKey();
      if (!hasKey) {
        // small delay so the scene loads behind the gate
        setTimeout(show, 1200);
      } else {
        // has a key — try to enter the gate silently
        var gate = root.Dreamfield1Gate;
        if (gate && gate.promptEnter) {
          var state = await gate.promptEnter();
          if (state) {
            try {
              var el = document.getElementById('stats');
              if (el) el.innerHTML = '<b>' + esc(state.name.slice(0, 16)) + '</b> · ' + esc(state.address || '');
            } catch (e) {}
          }
        }
      }
    } catch (e) {
      console.warn('[TrustGate] auto-show error:', e);
    }
  }

  root.DF1TrustGate = {
    show: show,
    hide: hide,
    isOpen: isOpen,
    autoShow: autoShow
  };

  // auto-boot after the scene + modules are loaded
  if (document.readyState === 'complete') setTimeout(autoShow, 2000);
  else window.addEventListener('load', function () { setTimeout(autoShow, 2000); });
})(window);