// sovereign-core.js — camera 3: inside your own head.
//
// A fullscreen overlay that opens when you step INSIDE the head (interior mode). It is the
// sovereign core — the alternate UI that shows not the world, but the SELF:
//   firmware  — who you are (class / role / telos, the OS of the embodied mind)
//   identity  — your key (name + wt1) and your accounts (delegations asPrincipal / asAgent)
//   inventory — what you hold (dreamballs + the upgrade token)
//   folder    — your environment folder (goals / tools / quests, as a tree)
//   vault     — the sealed core (write-only: even you cannot read your own key back)
//
// Client-isolated: it renders only the name you claim (localStorage xibudojo_me or ?name=), never
// the shared secrets. The read-models are public; the VAULT is write-only. Sovereignty is not a
// permission — it is a geometry: the interior is a place only your key can enter.
(function (root) {
  'use strict';

  var UiKit = root.UiKit;
  var esc = UiKit.esc;

  // pure — build the interior HUD from a card object (node-testable)
  function renderInterior(card) {
    card = card || {};
    var glyph = card.glyph || '🔑';
    var name = card.handle || card.short || card.name || 'unnamed';
    var cls = card.class || 'ghost';
    var role = card.role || '';
    var telos = card.telos || '';
    var goals = card.goals || [];
    var tools = card.tools || [];
    var quests = card.quests || [];
    var holds = card.holds || {};
    var balls = (holds.dreamballs || []).length;
    var token = holds.upgradeToken ? 'held' : 'none';
    var d = card.delegations || {};
    var principal = d.asPrincipal || 0;
    var agent = d.asAgent || 0;

    function li(list, cls) {
      if (!list.length) return '<li class="empty">empty</li>';
      return list.map(function (x) { return '<li class="' + cls + '">' + esc(typeof x === 'string' ? x : (x && (x.title || x.name || x.id)) || '—') + '</li>'; }).join('');
    }

    return '' +
      '<div class="sc-head"><span class="sc-glyph">' + esc(glyph) + '</span>' +
      '<span class="sc-name">' + esc(name) + '</span></div>' +
      '<div class="sc-role">' + esc(cls) + (role ? ' · ' + esc(role) : '') + '</div>' +
      (telos ? '<div class="sc-telos">' + esc(telos) + '</div>' : '') +
      '<div class="sc-grid">' +
      '  <div class="sc-sec"><div class="sc-sec-h">▸ firmware</div><div class="sc-sec-b">' + esc(cls) + ' / ' + (role ? esc(role) : 'unseated') + '</div></div>' +
      '  <div class="sc-sec"><div class="sc-sec-h">▸ identity</div><div class="sc-sec-b">key <span class="mono">' + esc(card.short || card.name || '—') + '</span><br>accounts: <b>' + principal + '</b> led · <b>' + agent + '</b> serves</div></div>' +
      '  <div class="sc-sec"><div class="sc-sec-h">▸ inventory</div><div class="sc-sec-b"><b>' + balls + '</b> dreamballs · token <b>' + esc(token) + '</b></div></div>' +
      '  <div class="sc-sec"><div class="sc-sec-h">▸ folder</div><ul class="sc-tree">' + li(goals, 'goal') + li(tools, 'tool') + li(quests, 'quest') + '</ul></div>' +
      '  <div class="sc-sec vault"><div class="sc-sec-h">▸ vault</div><div class="sc-sec-b">🔒 sealed — your key is write-only. not even you can read it back.</div></div>' +
      '</div>';
  }

  var CSS =
    '.sc-veil{position:fixed;inset:0;z-index:2147483600;background:radial-gradient(900px 500px at 50% 30%,#0a0d16,#03040a 70%);display:none;color:#c8ccd0;font-family:ui-monospace,monospace;overflow-y:auto;}' +
    '.sc-veil.open{display:block;}' +
    '.sc-shell{max-width:640px;margin:0 auto;padding:26px 16px 40px;}' +
    '.sc-close{position:fixed;top:14px;right:16px;background:#141824;border:1px solid rgba(255,255,255,.1);color:#c8ccd0;border-radius:8px;padding:8px 14px;font-family:monospace;font-size:11px;cursor:pointer;}' +
    '.sc-head{display:flex;align-items:center;gap:12px;justify-content:center;margin:6px 0 4px;}' +
    '.sc-glyph{font-size:44px;}' +
    '.sc-name{color:#d4af37;font-size:20px;letter-spacing:1px;}' +
    '.sc-role{text-align:center;color:#666;font-size:11px;text-transform:uppercase;letter-spacing:1px;}' +
    '.sc-telos{text-align:center;color:#9aa0ab;font-size:11px;font-style:italic;margin-top:6px;max-width:460px;margin-left:auto;margin-right:auto;}' +
    '.sc-grid{display:grid;grid-template-columns:repeat(2,1fr);gap:8px;margin-top:20px;}' +
    '.sc-sec{background:rgba(10,13,20,.9);border:1px solid rgba(255,255,255,.07);border-radius:10px;padding:12px;}' +
    '.sc-sec-h{color:#666;font-size:9px;text-transform:uppercase;letter-spacing:1px;margin-bottom:6px;}' +
    '.sc-sec-b{font-size:11px;line-height:1.5;color:#c8ccd0;}' +
    '.sc-sec-b .mono{color:#d4af37;word-break:break-all;}' +
    '.sc-sec-b b{color:#d4af37;}' +
    '.sc-sec.vault .sc-sec-b{color:#666;font-style:italic;}' +
    '.sc-tree{list-style:none;margin:0;padding:0;font-size:10px;line-height:1.6;}' +
    '.sc-tree li{color:#9aa0ab;}' +
    '.sc-tree li.goal::before{content:"◈ ";color:#d4af37;}' +
    '.sc-tree li.tool::before{content:"⌘ ";color:#7170ff;}' +
    '.sc-tree li.quest::before{content:"→ ";color:#55bb77;}' +
    '.sc-tree li.empty{color:#555;font-style:italic;}';

  function mount(opts) {
    opts = opts || {};
    UiKit.css('sc-style', CSS);
    var veil = document.getElementById('sc-veil');
    if (!veil) {
      veil = document.createElement('div');
      veil.id = 'sc-veil';
      veil.className = 'sc-veil';
      document.body.appendChild(veil);
    }

    function open(who) {
      who = who || root.__me || null;
      if (!who) { try { who = localStorage.getItem('xibudojo_me'); } catch (e) {} }
      who = String(who || '').trim();
      if (!who) {
        veil.innerHTML = '<div class="sc-shell"><div class="sc-role" style="margin-top:30vh;">the head is empty — no name claimed</div></div>';
        veil.classList.add('open');
        return;
      }
      veil.innerHTML = '<div class="sc-shell"><div class="sc-role" style="margin-top:30vh;">opening the head…</div></div>';
      veil.classList.add('open');
      var R = root.IdentityResolve;
      if (!R || !R.resolveIdentity) {
        veil.innerHTML = '<div class="sc-shell"><div class="sc-role" style="margin-top:30vh;">the head is quiet — <b style="color:#d4af37">' + esc(who) + '</b> is not yet keyed</div></div>';
        return;
      }
      R.resolveIdentity(who).then(function (res) {
        if (res.mind) {
          veil.innerHTML = '<div class="sc-shell"><button class="sc-close" id="sc-close">✕ disengage</button>' +
            renderInterior(res.card || { name: who }) + '</div>';
          var c = veil.querySelector('#sc-close');
          if (c) c.addEventListener('click', close);
        } else {
          veil.innerHTML = '<div class="sc-shell"><div class="sc-role" style="margin-top:30vh;">the head is quiet — <b style="color:#d4af37">' + esc(who) + '</b> is not yet keyed</div></div>';
        }
      });
    }

    function close() { veil.classList.remove('open'); }
    function isOpen() { return veil.classList.contains('open'); }

    root.__me = root.__me || null;
    return { open: open, close: close, isOpen: isOpen, renderInterior: renderInterior };
  }

  root.SovereignCore = { mount: mount, renderInterior: renderInterior };
  if (typeof module !== 'undefined' && module.exports) module.exports = { mount: mount, renderInterior: renderInterior };

  // self-boot into the veil when the page is ready (matches dojo-door / dojo-nav)
  if (typeof document !== 'undefined') {
    UiKit.boot(
      function () { return !root.__sovereignCore; },
      function () { root.__sovereignCore = mount({}); }
    );
  }
})(typeof window !== 'undefined' ? window : globalThis);
