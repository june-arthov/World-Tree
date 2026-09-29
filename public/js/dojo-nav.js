// dojo-nav.js — the shared top nav for every dojo pane. One source of truth, injected into any
// page that includes it, so journey / myscape / card / fleet / feed / dojo read as ONE experience.
// Include with: <script src="/js/dojo-nav.js" defer></script> in the <head>.
(function () {
  'use strict';
  var NAV = [
    { href: '/dojo/',    g: '🌳', l: 'dojo' },
    { href: '/dreamfield1/', g: '🌐', l: 'field' },
    { href: '/forge/',   g: '⚒', l: 'forge' },
    { href: '/journey/', g: '🚪', l: 'journey' },
    { href: '/myscape/', g: '🕯', l: 'myscape' },
    { href: '/card/',    g: '🪪', l: 'card' },
    { href: '/fleet/',   g: '🛰', l: 'fleet' },
    { href: '/wish/',    g: '🌱', l: 'wish' },
    { href: '/feed/',    g: '🌌', l: 'feed' },
    { href: '/council/', g: '✶', l: 'council' },
  ];
  function active(href) {
    var p = location.pathname;
    if (href === '/dojo/') return p === '/dojo/' || p === '/';
    return p.indexOf(href) === 0;
  }
  var bar = document.createElement('nav');
  bar.setAttribute('aria-label', 'dojo');
  bar.style.cssText = 'position:sticky;top:0;z-index:99990;display:flex;gap:6px;overflow-x:auto;padding:8px 10px;'
    + 'background:rgba(5,7,12,0.94);backdrop-filter:blur(12px);border-bottom:1px solid rgba(255,255,255,0.06);'
    + '-webkit-overflow-scrolling:touch;';
  NAV.forEach(function (n) {
    var a = document.createElement('a');
    a.href = n.href;
    a.textContent = n.g + ' ' + n.l;
    var on = active(n.href);
    a.style.cssText = 'flex-shrink:0;padding:6px 11px;border-radius:16px;font-size:10px;font-family:monospace;text-decoration:none;white-space:nowrap;'
      + (on
        ? 'background:rgba(212,175,55,0.15);color:#d4af37;border:1px solid rgba(212,175,55,0.3);'
        : 'color:#8a8a8a;border:1px solid rgba(255,255,255,0.08);');
    bar.appendChild(a);
  });
  if (document.body) document.body.insertBefore(bar, document.body.firstChild);
  else document.addEventListener('DOMContentLoaded', function () { document.body.insertBefore(bar, document.body.firstChild); });
})();
