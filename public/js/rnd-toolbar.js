// ═══ R&D TOOLBAR — Refresh · Logout · always visible ═══
(function() {
  'use strict';

  function build() {
    if (document.getElementById('rnd-toolbar')) return;
    
    var bar = document.createElement('div');
    bar.id = 'rnd-toolbar';
    bar.style.cssText = 
      'position:fixed;top:10px;right:10px;display:flex !important;gap:4px;z-index:99999;font-family:monospace;';

    // REFRESH button
    var refreshBtn = document.createElement('button');
    refreshBtn.textContent = '🔄 Reload';
    refreshBtn.style.cssText = 
      'background:rgba(85,187,119,0.15);border:1px solid rgba(85,187,119,0.3);color:#55bb77;' +
      'border-radius:6px;padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;';
    refreshBtn.onclick = function() { location.reload(); };
    refreshBtn.title = 'Refresh page (Ctrl+Shift+R for hard refresh)';

    // LOGOUT button
    var logoutBtn = document.createElement('button');
    logoutBtn.textContent = '🔒 Logout';
    logoutBtn.style.cssText = 
      'background:rgba(204,85,85,0.1);border:1px solid rgba(204,85,85,0.2);color:#cc5555;' +
      'border-radius:6px;padding:4px 10px;cursor:pointer;font-size:9px;font-family:monospace;';
    logoutBtn.onclick = function() {
      localStorage.removeItem('vps_token');
      if (typeof handleLogout === 'function') { handleLogout(); }
      else { location.href = 'https://xibudojo.com/#login'; location.reload(); }
    };

    bar.appendChild(refreshBtn);
    bar.appendChild(logoutBtn);
    document.body.appendChild(bar); setTimeout(function(){ bar.style.setProperty("display","flex","important"); }, 500);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build);
  else build();
})();
