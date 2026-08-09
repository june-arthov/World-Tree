'use strict';
/* card-button.js — 🪪 one floating "Card" button for any scape. The passport (PP1/PP2) + IdentiKey
 * account live behind /my-skroll and soundgarden; this rolls the same affordance into every other
 * scape with a SINGLE script tag. It self-mounts, lazy-loads its two deps (identikey + passport)
 * only when first pressed, and opens the owner's dojo hero card. No per-scape CSS, no toolbar
 * dispatch to hook into — just add the tag. Sits bottom-right, stacked above the VR button.
 *
 *   <script src="/farmforge/lib/card-button.js?v=1"></script>
 */
(function (root) {
  if (root.__cardButton) return;            // idempotent — never mount twice
  root.__cardButton = true;

  function need(src, glob) {
    return new Promise(function (res) {
      if (root[glob]) return res();
      var s = document.createElement('script');
      s.src = src; s.onload = res; s.onerror = res;   // resolve either way; the click handler guards on the global
      document.head.appendChild(s);
    });
  }

  // a tiny corner toast if the scape didn't give us one
  function toast(m) {
    var t = document.getElementById('__cardToast');
    if (!t) {
      t = document.createElement('div'); t.id = '__cardToast';
      t.style.cssText = 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);z-index:20;background:rgba(20,14,30,.92);color:#ffe9c7;border:2px solid rgba(255,210,63,.4);border-radius:12px;padding:9px 15px;font:700 13px system-ui;max-width:88vw;text-align:center;opacity:0;transition:.3s;pointer-events:none;';
      document.body.appendChild(t);
    }
    t.textContent = m; t.style.opacity = '1';
    clearTimeout(t._x); t._x = setTimeout(function () { t.style.opacity = '0'; }, 3200);
  }

  function open() {
    toast('🪪 opening your dojo scroll…');
    need('/farmforge/lib/identikey.js?v=2', 'Identikey')
      .then(function () { return need('/farmforge/lib/passport.js?v=3', 'Passport'); })
      .then(function () {
        if (!root.Passport) { toast('🪪 card unavailable'); return; }
        (root.__pp || (root.__pp = root.Passport.mount({ toast: toast }))).openMine();
      });
  }

  function mount() {
    if (document.getElementById('__cardBtn')) return;
    var b = document.createElement('button');
    b.id = '__cardBtn'; b.textContent = '🪪 Card'; b.title = 'your dojo hero card — belt, powers, deeds';
    b.style.cssText = 'position:fixed;right:14px;bottom:66px;z-index:9;cursor:pointer;background:linear-gradient(#ffd23f,#ff9a2e);color:#3a2600;border:3px solid #ffe9b0;border-radius:14px;font:900 14px system-ui;padding:9px 14px;box-shadow:0 4px 0 #b8791f;';
    b.addEventListener('click', open);
    document.body.appendChild(b);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  root.CardButton = { open: open };
})(typeof window !== 'undefined' ? window : this);
