// ═══ ROOM HUD BAR v3 — Chat · Users · Leave (wired to RoomChat v3) ═══
(function() {
  'use strict';
  var _bar = null, _active = false, _playerListOpen = false, _leaveMenuOpen = false;

  function init() {
    if (document.getElementById('room-hud-bar')) return;
    _bar = document.createElement('div');
    _bar.id = 'room-hud-bar';
    _bar.style.cssText = 'position:fixed;top:10px;left:50%;transform:translateX(-50%);display:none;gap:4px;z-index:99990;font-family:monospace;pointer-events:auto;';

    var btns = [
      { id: 'hud-chat-btn', text: '💬 Chat', hov: 'rgba(113,112,255,0.4)', col: '#7170ff', fn: chat },
      { id: 'hud-users-btn', text: '👥 <span id="hud-player-count">Users</span>', hov: 'rgba(85,187,119,0.4)', col: '#55bb77', fn: players },
      { id: 'hud-leave-btn', text: '🚪 Leave', hov: 'rgba(204,85,85,0.4)', col: '#cc5555', fn: leaveMenu }
    ];
    btns.forEach(function(b) {
      var btn = document.createElement('button');
      btn.id = b.id; btn.innerHTML = b.text;
      btn.style.cssText = 'background:rgba(8,9,10,0.9);border:1px solid rgba(255,255,255,0.08);color:#ccc;border-radius:8px;padding:6px 14px;cursor:pointer;font-size:10px;font-family:monospace;';
      btn.onmouseenter = function(){btn.style.borderColor=b.hov;btn.style.color=b.col;};
      btn.onmouseleave = function(){btn.style.borderColor='rgba(255,255,255,0.08)';btn.style.color='#ccc';};
      btn.onclick = b.fn;
      _bar.appendChild(btn);
    });
    document.body.appendChild(_bar);
    setInterval(updateCount, 2000);
  }

  function chat() { if (window.RoomChat) window.RoomChat.toggle(); }

  function players() {
    var ex = document.getElementById('hud-player-list-panel');
    if (ex) { ex.remove(); _playerListOpen = false; return; }
    closeLM();
    var p = document.createElement('div');
    p.id = 'hud-player-list-panel';
    p.style.cssText = 'position:fixed;top:50px;left:50%;transform:translateX(-50%);background:rgba(8,9,10,0.97);border:1px solid rgba(85,187,119,0.3);border-radius:10px;padding:12px;z-index:99992;font-family:monospace;min-width:240px;max-height:380px;overflow-y:auto;box-shadow:0 4px 24px rgba(0,0,0,0.6);';
    var h = '<div style="color:#55bb77;font-size:12px;font-weight:600;margin-bottom:10px;">👥 Room</div>';
    h += '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.04);"><span style="width:8px;height:8px;background:#55bb77;border-radius:50%;"></span><span style="color:#f7f8f8;font-size:10px;">You <span style="color:#555;font-size:8px;">(host)</span></span></div>';
    var found = false;
    if (typeof builderScene !== 'undefined' && builderScene) {
      builderScene.traverse(function(o) {
        if (o.userData && o.userData.isPlayer && o.userData.remotePlayerId) {
          found = true;
          h += '<div style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid rgba(255,255,255,0.04);"><span style="width:8px;height:8px;background:#7170ff;border-radius:50%;"></span><span style="color:#ccc;font-size:10px;">' + (o.userData.playerName || o.userData.remotePlayerId || 'Player') + '</span></div>';
        }
      });
    }
    if (!found) h += '<div style="color:#555;text-align:center;padding:12px;font-size:9px;">No other players yet.<br>Share room link to invite.</div>';
    h += '<div style="color:#d4af37;font-size:10px;font-weight:600;margin:10px 0 6px;border-top:1px solid rgba(255,255,255,0.04);padding-top:8px;">🤖 AI Bots</div>';
    ['🐝 Percy','⚙️ Dr XR','🔥 Alethia','🚪 Gatekeeper','🔨 Forgemaster','👁️ Watcher','🏃 Wanderer'].forEach(function(b){h+='<div style="color:#888;font-size:9px;padding:2px 0 2px 8px;">'+b+' <span style="color:#55bb77;font-size:7px;">●</span></div>';});
    p.innerHTML = h; document.body.appendChild(p); _playerListOpen = true;
    setTimeout(function(){document.addEventListener('click',function cE(e){if(!p.contains(e.target)&&e.target.id!=='hud-users-btn'){p.remove();_playerListOpen=false;document.removeEventListener('click',cE);}});},100);
  }

  function leaveMenu() {
    var ex = document.getElementById('hud-leave-menu');
    if (ex) { ex.remove(); _leaveMenuOpen = false; return; }
    var pl = document.getElementById('hud-player-list-panel'); if (pl) pl.remove();
    var m = document.createElement('div');
    m.id = 'hud-leave-menu';
    m.style.cssText = 'position:fixed;top:50px;left:50%;transform:translateX(-50%);background:rgba(8,9,10,0.97);border:1px solid rgba(204,85,85,0.3);border-radius:10px;padding:12px;z-index:99992;font-family:monospace;min-width:200px;box-shadow:0 4px 24px rgba(0,0,0,0.6);';
    m.innerHTML = '<div style="color:#cc5555;font-size:12px;font-weight:600;margin-bottom:10px;">🚪 Leave</div><div style="display:flex;flex-direction:column;gap:6px;"><button id="lv-dash" style="text-align:left;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:6px;padding:8px 12px;cursor:pointer;font-size:10px;font-family:monospace;">🏠 Dashboard</button><button id="lv-rooms" style="text-align:left;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.06);color:#ccc;border-radius:6px;padding:8px 12px;cursor:pointer;font-size:10px;font-family:monospace;">🗺️ Browse Rooms</button><div style="border-top:1px solid rgba(255,255,255,0.04);padding-top:6px;"></div><button id="lv-out" style="text-align:left;background:rgba(204,85,85,0.05);border:1px solid rgba(204,85,85,0.1);color:#cc5555;border-radius:6px;padding:8px 12px;cursor:pointer;font-size:10px;font-family:monospace;">🔒 Logout</button></div>';
    document.body.appendChild(m);
    document.getElementById('lv-dash').onclick = function(){goTo('dashboard');};
    document.getElementById('lv-rooms').onclick = function(){goTo('rooms');};
    document.getElementById('lv-out').onclick = function(){goTo('login');};
    _leaveMenuOpen = true;
    setTimeout(function(){document.addEventListener('click',function cM(e){if(!m.contains(e.target)&&e.target.id!=='hud-leave-btn'){m.remove();_leaveMenuOpen=false;document.removeEventListener('click',cM);}});},100);
  }

  function closeLM() { var m = document.getElementById('hud-leave-menu'); if (m) m.remove(); _leaveMenuOpen = false; }

  function goTo(view) {
    closeLM();
    try { if (typeof leaveRoom==='function') leaveRoom(); } catch(e) {}
    if (view==='login') { try { localStorage.removeItem('vps_token'); } catch(e){} }
    if (typeof router!=='undefined'&&router.navigate) router.navigate(view);
    else window.location.hash='#'+view;
    if (_bar) _bar.style.display='none'; _active = false;
  }

  function updateCount() {
    if (!_active) return;
    var c = 1;
    if (typeof builderScene!=='undefined' && builderScene&&builderScene) {
      builderScene.traverse(function(o){if(o.userData&&o.userData.isPlayer&&o.userData.remotePlayerId)c++;});
    }
    var el = document.getElementById('hud-player-count');
    if (el) el.textContent = c + ' User' + (c!==1?'s':'');
  }

  setInterval(function(){
    var inRoom = typeof currentRoomSlug !== 'undefined' && currentRoomSlug;
    if (inRoom && !_active && _bar) { _bar.style.display='flex'; _active=true; }
    else if (!inRoom && _active && _bar) { _bar.style.display='none'; _active=false; }
    if (_active) updateCount();
  }, 1000);

  if (document.readyState==='loading') document.addEventListener('DOMContentLoaded', init);
  else init();
  console.log('[HUD v3] Ready');
})();
