// ═══ DINGDONG LAUNCHER — Button injector for galactic topbar ═══
// Adds 🏛 DingDong button to topbar right side, launches localhost:5173
// Auto-detects if DingDong is running, shows status dot
(function() {
  'use strict';

  var DINGDONG_URL = 'https://dreamballz.com/dingdong';
  var _statusEl = null;

  function checkStatus(cb) {
    var xhr = new XMLHttpRequest();
    xhr.open('GET', DINGDONG_URL, true);
    xhr.timeout = 3000;
    xhr.onload = function() { cb(true); };
    xhr.onerror = function() { cb(false); };
    try { xhr.send(); } catch(e) { cb(false); }
  }

  function injectButton() {
    var iv = setInterval(function() {
      var rightSection = document.querySelector('#galactic-topbar .gt-right');
      if (!rightSection) return;
      if (document.getElementById('gt-dingdong-btn')) { clearInterval(iv); return; }
      clearInterval(iv);

      var btn = document.createElement('button');
      btn.id = 'gt-dingdong-btn';
      btn.innerHTML = '🏛 DingDong';
      btn.style.cssText = [
        'background:#16181d;color:#7170ff;border:1px solid rgba(113,112,255,0.2);border-radius:4px;',
        'padding:3px 10px;cursor:pointer;font-size:9px;font-family:"JetBrains Mono",monospace;',
        'transition:all 0.15s;margin-left:2px;',
      ].join('');
      btn.title = 'Launch DingDong Cabinet (' + DINGDONG_URL + ')';
      btn.onmouseenter = function() { btn.style.borderColor='#7170ff'; btn.style.boxShadow='0 0 8px rgba(113,112,255,0.2)'; };
      btn.onmouseleave = function() { checkStatus(function(online) {
        btn.style.borderColor = online ? 'rgba(63,185,80,0.4)' : 'rgba(113,112,255,0.2)';
        btn.style.boxShadow = 'none';
      });};
      btn.onclick = function() { window.open(DINGDONG_URL, '_blank'); };

      // Status dot
      _statusEl = document.createElement('span');
      _statusEl.style.cssText = 'width:6px;height:6px;border-radius:50%;display:inline-block;margin-right:4px;background:#4a505c;';
      btn.insertBefore(_statusEl, btn.firstChild);

      // Insert after the star button
      var starBtn = rightSection.querySelector('[onclick*="dropWishCoin"]');
      if (starBtn) {
        starBtn.parentNode.insertBefore(btn, starBtn.nextSibling);
      } else {
        rightSection.appendChild(btn);
      }

      // Periodic health check
      checkStatus(function(online) {
        _statusEl.style.background = online ? '#3fb950' : '#f85149';
        if (online) btn.style.borderColor = 'rgba(63,185,80,0.4)';
      });

      setInterval(function() {
        checkStatus(function(online) {
          if (_statusEl) _statusEl.style.background = online ? '#3fb950' : '#f85149';
        });
      }, 30000);

      console.log('[DingDong] Launch button injected into topbar → ' + DINGDONG_URL);
    }, 500);
  }

  setTimeout(injectButton, 4000);
})();
