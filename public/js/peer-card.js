/* peer-card.js — AV7: peer info card (bd 5pf). Click another player's avatar in a room →
 * a card with their name, pronouns, bio, links and color. Data comes from the peer's broadcast
 * avatarConfig, stashed on their group by app.js (avatarGroup.userData.avatarCfg — the 1-line
 * AV7 seam in onRemotePlayerJoin); live avatar-update respawns refresh it automatically.
 *
 * House rules: null-guards every engine global (never trusts builderScene/builderCamera truthy),
 * gated to rooms (body.room-open + .scape-ui + the index.html CSS gate), no per-frame work at all —
 * a single pointerdown/up pair, raycast only on a real (non-drag) click. Links render as text-safe
 * anchors, http(s) only. One <script> tag, no app.js coupling beyond the stashed userData.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = { _headless: true };
    return;
  }

  var card = null, downAt = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[<>&"]/g, function (c) { return { '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]; }); }

  function findPeer(cx, cy) {
    var scene = window.builderScene, cam = window.builderCamera, T = window.THREE;
    if (!scene || !cam || !T || !T.Raycaster) return null;                  // engine not up — the #1 bug guard
    var ndc = new T.Vector2((cx / innerWidth) * 2 - 1, -(cy / innerHeight) * 2 + 1);
    var ray = new T.Raycaster(); ray.setFromCamera(ndc, cam);
    var hits; try { hits = ray.intersectObjects(scene.children, true); } catch (e) { return null; }
    for (var i = 0; i < hits.length; i++) {
      var o = hits[i].object;
      while (o) { if (o.userData && o.userData.isRemoteAvatar && o.userData.playerId) return o; o = o.parent; }
    }
    return null;
  }

  function show(group, cx, cy) {
    hide();
    var cfg = group.userData.avatarCfg || {};
    var wt1 = group.userData.wt1 || null;   // PP-peer (dashboard_v3-cijd): their real IdentiKey name, if broadcast
    var name = cfg.displayName || (String(group.name || '').replace(/^RemoteAvatar_/, '')) || 'Guest';
    var color = cfg.bodyColor || '#a78bfa';
    var links = String(cfg.links || '').split(/[\s,]+/).filter(function (u) { return /^https?:\/\//i.test(u); }).slice(0, 3);
    card = document.createElement('div');
    card.id = 'peer-card'; card.className = 'scape-ui';
    card.style.cssText = 'position:fixed;z-index:62;width:230px;background:#12171fF5;border:1px solid #2b3444;border-radius:12px;padding:12px;font:12px system-ui;color:#d7dde6;box-shadow:0 10px 30px #000B;'
      + 'left:' + Math.min(cx + 14, innerWidth - 246) + 'px;top:' + Math.min(cy - 10, innerHeight - 180) + 'px';
    card.innerHTML =
      '<div style="display:flex;align-items:center;gap:9px;margin-bottom:6px">'
      + '<div style="width:30px;height:30px;border-radius:50%;background:' + esc(color) + ';box-shadow:0 0 12px ' + esc(color) + '80;flex:none"></div>'
      + '<div style="min-width:0"><div style="font-weight:700;font-size:13px;color:#fff;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(name) + '</div>'
      + (cfg.pronouns ? '<div style="font-size:10px;color:#8b949e">' + esc(cfg.pronouns) + '</div>' : '')
      + '</div>'
      + '<div id="pc-x" style="margin-left:auto;cursor:pointer;color:#6e7681;font-size:14px;padding:2px 6px">✕</div></div>'
      + (cfg.bio ? '<div style="font-size:11px;color:#adbac7;line-height:1.45;max-height:76px;overflow:auto;margin-bottom:6px">' + esc(cfg.bio) + '</div>' : '<div style="font-size:10px;color:#6e7681;margin-bottom:6px">no bio yet</div>')
      + (links.length ? '<div style="display:flex;flex-direction:column;gap:3px;margin-bottom:6px">' + links.map(function (u) { return '<a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer" style="color:#58a6ff;font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">🔗 ' + esc(u.replace(/^https?:\/\//i, '')) + '</a>'; }).join('') + '</div>' : '')
      + (wt1 ? '<button id="pc-passport" style="width:100%;background:#1b2230;border:1px solid #333e50;color:#c9d1e0;border-radius:8px;padding:6px 0;font:11px system-ui;cursor:pointer">🪪 Full Passport</button>' : '');
    document.body.appendChild(card);
    card.querySelector('#pc-x').addEventListener('click', hide);
    var ppBtn = card.querySelector('#pc-passport');
    if (ppBtn) ppBtn.addEventListener('click', function () {
      if (window.Passport && window.Passport.mount) window.Passport.mount({ toast: function (m) { if (window.showNotification) showNotification('Passport', m); } }).open(wt1);
      hide();
    });
  }

  function hide() { if (card) { try { card.remove(); } catch (e) {} card = null; } }

  window.addEventListener('pointerdown', function (e) {
    if (card && !card.contains(e.target)) hide();                          // click-away dismiss
    downAt = { x: e.clientX, y: e.clientY, t: Date.now() };
  }, true);
  window.addEventListener('pointerup', function (e) {
    if (!downAt) return;
    var moved = Math.hypot(e.clientX - downAt.x, e.clientY - downAt.y);
    var dt = Date.now() - downAt.t; downAt = null;
    if (moved > 6 || dt > 500) return;                                     // a drag/orbit, not a click
    if (!document.body.classList.contains('room-open')) return;           // rooms only
    if (e.target && e.target.closest && e.target.closest('#peer-card')) return;
    if (e.target && e.target.tagName && /^(BUTTON|INPUT|A|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    var g = findPeer(e.clientX, e.clientY);
    if (g) show(g, e.clientX, e.clientY);
  });
  // leaving the room tears the card down (room-open class flips)
  new MutationObserver(function () { if (!document.body.classList.contains('room-open')) hide(); })
    .observe(document.body, { attributes: true, attributeFilter: ['class'] });

  window.__peerCard = { show: show, hide: hide, findPeer: findPeer };
  if (typeof module !== 'undefined' && module.exports) module.exports = window.__peerCard;
})();

// self-test: node public/js/peer-card.js
if (typeof module !== 'undefined' && require.main === module) {
  var assert = require('assert');
  assert.ok(module.exports && module.exports._headless === true, 'headless load → no window work, no throw');
  console.log('peer-card self-test: 1/1 OK');
}
