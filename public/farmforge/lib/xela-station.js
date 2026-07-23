/* xela-station.js — the ⟨ 🧭 STATION ⟩ HUDL control panel for the XELA ship.
 * Mounts when window.__xela is present; gives crew + children direct controls for
 * mood lights, thrust, webcam screens, collision, and station experiments.
 */
(function (root) {
  'use strict';
  if (typeof document === 'undefined' || typeof window === 'undefined') {
    root.XelaStation = { mount: function () { return null; } };
    if (typeof module !== 'undefined' && module.exports) module.exports = root.XelaStation;
    return;
  }
  var _panel = null, _ret = 0;

  function btn(label, title, onclick) {
    var b = document.createElement('button');
    b.textContent = label; b.title = title || label;
    b.style.cssText = 'background:rgba(0,255,255,.06);border:1px solid rgba(0,255,255,.28);color:#00ffff;border-radius:5px;font-family:inherit;cursor:pointer;font-size:.5rem;padding:6px 4px;letter-spacing:.1em';
    b.onclick = onclick;
    return b;
  }
  function row(label, el) {
    var d = document.createElement('div');
    d.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;font-size:.48rem;color:#8b949e;margin-top:6px';
    var s = document.createElement('span'); s.textContent = label;
    d.appendChild(s); d.appendChild(el); return d;
  }

  // ── procedural satellite radar — spatial data lane (to be replaced by live TLE feed) ──
  var _sats = null;
  function startRadar(canvas){
    if(_sats) return;
    _sats = [];
    for(var i=0;i<28;i++) _sats.push({ r: 20 + Math.random()*55, a: Math.random()*Math.PI*2, s: 0.002 + Math.random()*0.006, col: ['#ffd700','#aa44ff','#00e5ff','#4488ff','#ff8800'][i%5] });
    var ctx = canvas.getContext('2d');
    function draw(){
      if(!canvas.isConnected) return;
      var W = canvas.width, H = canvas.height, cx = W/2, cy = H/2;
      ctx.clearRect(0,0,W,H);
      ctx.strokeStyle = 'rgba(0,255,255,.12)'; ctx.beginPath(); ctx.arc(cx,cy,W/2-3,0,Math.PI*2); ctx.stroke();
      ctx.strokeStyle = 'rgba(0,255,255,.08)'; ctx.beginPath(); ctx.arc(cx,cy,W/4,0,Math.PI*2); ctx.stroke();
      ctx.fillStyle = '#2a6cff'; ctx.beginPath(); ctx.arc(cx,cy,3,0,Math.PI*2); ctx.fill();
      var now = performance.now();
      _sats.forEach(function(s){
        s.a += s.s;
        var x = cx + Math.cos(s.a)*s.r, y = cy + Math.sin(s.a)*s.r;
        ctx.fillStyle = s.col; ctx.beginPath(); ctx.arc(x,y,1.6,0,Math.PI*2); ctx.fill();
      });
      requestAnimationFrame(draw);
    }
    draw();
  }

  function buildPanel() {
    if (_panel) return _panel;
    var p = document.createElement('div');
    p.id = 'xela-station'; p.className = 'hudl-panel forge-tech';
    p.style.cssText = 'position:fixed;left:12px;top:330px;z-index:62;width:190px;background:rgba(12,6,30,.34);backdrop-filter:blur(17px) saturate(1.6);-webkit-backdrop-filter:blur(17px) saturate(1.6);border:1px solid rgba(120,230,255,.32);border-radius:12px;box-shadow:0 6px 34px rgba(0,0,0,.42),0 0 20px rgba(0,255,255,.06),inset 0 1px 0 rgba(255,255,255,.09);padding:10px 12px;color:#f0f0ff;font-size:11px;pointer-events:auto';
    p.innerHTML = '<div style="font-family:Orbitron,sans-serif;font-size:.55rem;letter-spacing:.2em;color:#00ffff;text-transform:uppercase;text-shadow:0 0 6px rgba(0,255,255,.4);margin-bottom:7px;cursor:move">⟨ 🧭 STATION ⟩</div>';

    var moodGrid = document.createElement('div');
    moodGrid.style.cssText = 'display:grid;grid-template-columns:1fr 1fr;gap:5px;margin-bottom:8px';
    moodGrid.appendChild(btn('CALM', 'calm mood', function(){ if(root.__xela) root.__xela.lights.mood('calm', 0x00ffff, 1.2); }));
    moodGrid.appendChild(btn('ALERT', 'alert mood', function(){ if(root.__xela) root.__xela.lights.mood('alert', 0xff2200, 1.8); }));
    moodGrid.appendChild(btn('WARP', 'warp mood', function(){ if(root.__xela) root.__xela.lights.mood('warp', 0xb400ff, 1.5); }));
    moodGrid.appendChild(btn('DREAM', 'dream mood', function(){ if(root.__xela) root.__xela.lights.mood('dream', 0xff2d78, 1.4); }));
    p.appendChild(moodGrid);

    var thrust = document.createElement('input'); thrust.type = 'range'; thrust.min = 0; thrust.max = 100; thrust.value = 0;
    thrust.style.cssText = 'width:98px;accent-color:#ff6b00';
    thrust.oninput = function(){ if(root.__xela) root.__xela.boosters.thrust(thrust.value / 100); };
    p.appendChild(row('THRUST', thrust));

    var cam = btn('📷 WEBCAM → MAIN SCREEN', 'bind the main screen to your webcam', function(){
      if(root.__xela) root.__xela.screens.webcam('LARG_MAIN_SCREEN');
    });
    cam.style.width = '100%'; cam.style.marginTop = '8px';
    p.appendChild(cam);

    var coll = btn('🛡 TOGGLE COLLISION', 'show / hide the collision hull', function(){
      if(root.__xela) root.__xela.collision.toggle(!root.__xela.parts().collision.visible);
    });
    coll.style.width = '100%'; coll.style.marginTop = '5px';
    p.appendChild(coll);

    var cap = btn('🌐 CAPTURE 360 (soon)', 'omnidirectional HDRI render camera — experiments', function(){
      try{ if(root.HUDL && HUDL.toast) HUDL.toast('🌐 360 capture lane reserved', '#00ffff'); else if(root.toast) root.toast('🌐 360 capture lane reserved'); }catch(e){}
    });
    cap.style.width = '100%'; cap.style.marginTop = '5px';
    p.appendChild(cap);

    var voice = btn('🎙 VOICE', 'toggle spatial voice (crew + copilots)', function(){
      try{ if(root.__voice && root.__voice.toggle) root.__voice.toggle(); }catch(e){}
    });
    voice.style.width = '100%'; voice.style.marginTop = '5px';
    p.appendChild(voice);

    var save = btn('🔮 SAVE DREAMBALL', 'seal this ship as a dreamball', function(){
      try{ if(root.saveBall) root.saveBall(); }catch(e){}
    });
    save.style.width = '100%'; save.style.marginTop = '5px';
    p.appendChild(save);

    var radar = document.createElement('canvas');
    radar.width = 160; radar.height = 160;
    radar.style.cssText = 'width:100%;height:120px;background:rgba(0,0,0,.4);border-radius:8px;margin-top:8px';
    p.appendChild(radar);
    startRadar(radar);

    document.body.appendChild(p);
    _panel = p;
    return p;
  }

  function mount() {
    if (root.__xelaStation) return root.__xelaStation;
    if (!root.__xela) { if (_ret++ < 120) return setTimeout(mount, 500) && null; return null; }
    buildPanel();
    var api = { teardown: function () { try { _panel.remove(); _panel = null; } catch (e) {} root.__xelaStation = null; } };
    root.__xelaStation = api;
    console.log('[XelaStation] mounted');
    return api;
  }

  root.XelaStation = { mount: mount };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.XelaStation;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 600); });
  else setTimeout(mount, 600);
})(typeof window !== 'undefined' ? window : this);
