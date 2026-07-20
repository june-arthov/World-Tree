/* invite.js — "bring a friend" (front-door FD3). One tap copies/shares the scape link
 * so a friend lands in the SAME room beside you (every scape joins world-tree-dojo, so
 * the same URL = the same meeting). Doubles as the fastest way to start the 🧪 verify
 * pass: invite -> friend opens -> both run the checklist. Uses Web Share on mobile,
 * clipboard elsewhere. Default-on for every multiplayer VR scape.
 *   Invite.mount({ scape, toast })
 */
(function (root) {
  'use strict';
  function mount(opts){
    opts = opts || {};
    if (typeof document === 'undefined') return null;
    var scape = opts.scape || 'scape';
    var toast = opts.toast || function(m){ try { console.log('[invite]', m); } catch(e){} };

    var css = document.createElement('style');
    css.textContent =
      '#wt-invite{position:fixed;right:62px;top:14px;z-index:46;cursor:pointer;background:linear-gradient(#ffd86a,#e0a01f);' +
      'color:#2a1d04;border:2px solid #ffe9a6;border-radius:11px;font-size:14px;font-weight:800;padding:7px 11px;box-shadow:0 3px 0 #7a5510;}' +
      '#wt-invite:active{transform:translateY(3px);box-shadow:0 0 0 #7a5510;}';
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-invite'; btn.textContent = '📨'; btn.title = 'invite a friend to this scape';
    document.body.appendChild(btn);

    var url = (typeof location !== 'undefined') ? location.href.split('#')[0] : '';
    var msg = 'Come into the ' + scape + ' with me on Dreamballz: ' + url;

    btn.addEventListener('click', function(){
      if (navigator.share){
        navigator.share({ title: 'Dreamballz · ' + scape, text: 'Come build with me in the ' + scape, url: url })
          .then(function(){ toast('📨 invite shared'); })
          .catch(function(){ /* user cancelled — fall through to copy */ copy(); });
      } else { copy(); }
    });
    function copy(){
      try { navigator.clipboard.writeText(msg).then(function(){ toast('📨 link copied — send it to a friend'); },
        function(){ prompt('copy this invite link:', url); }); }
      catch(e){ prompt('copy this invite link:', url); }
    }
    return { url: url, btn: btn };
  }
  var API = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Invite = API;
})(typeof window !== 'undefined' ? window : globalThis);
