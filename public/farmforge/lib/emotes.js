/* emotes.js — shared emoji reactions (the fun). Tap an emoji and it bursts above your avatar
 * for EVERYONE — a floating emoji that rises + fades, with confetti for the big ones + a chime.
 * Reuses the server's proven player-emote verb (broadcastToRoom). Pure joy, multiplayer.
 *   Emotes.mount(THREE, { scene, getCamPos, send, toast }) -> { recv(pos, emoteId), bar }
 *     send(emoteId) broadcasts; the scape calls recv(peerPos, emoteId) on inbound emotes.
 */
(function (root) {
  'use strict';
  var SET = [
    { id:'wave',  e:'👋' }, { id:'tada',  e:'🎉' }, { id:'heart', e:'❤️' },
    { id:'laugh', e:'😂' }, { id:'fire',  e:'🔥' }, { id:'spark', e:'✨' },
    { id:'mind',  e:'🤯' }, { id:'salute',e:'🫡' }
  ];
  var EMAP = {}; SET.forEach(function(s){ EMAP[s.id] = s.e; });

  function emojiSprite(THREE, emoji){
    var cv = document.createElement('canvas'); cv.width = 128; cv.height = 128; var x = cv.getContext('2d');
    x.font = '96px system-ui'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(emoji, 64, 70);
    return new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthTest: false }));
  }

  function mount(THREE, opts){
    opts = opts || {};
    if (!THREE || typeof document === 'undefined') return null;
    var scene = opts.scene; if (!scene) return null;
    var getCamPos = opts.getCamPos || function(){ return new THREE.Vector3(0,1.5,0); };
    var send = opts.send || function(){}, toast = opts.toast || function(){};
    var floaters = [], confetti = [];

    var css = document.createElement('style');
    css.textContent = [
      '#wt-emo-b{position:fixed;left:14px;bottom:188px;z-index:36;cursor:pointer;background:linear-gradient(#222838,#171c28);color:#ffd86a;border:2px solid #ffd86a;border-radius:14px;font-size:18px;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#wt-emo-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#wt-emo{position:fixed;left:14px;bottom:238px;z-index:37;display:none;flex-wrap:wrap;gap:6px;width:min(70vw,236px);background:rgba(10,14,24,.92);border:1px solid rgba(255,216,106,.4);border-radius:13px;padding:9px;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#wt-emo.show{display:flex;}',
      '#wt-emo button{font-size:24px;line-height:1;cursor:pointer;background:#0e1018;border:1px solid #2a3142;border-radius:10px;padding:7px 9px;}',
      '#wt-emo button:active{transform:scale(.9);background:#1b2230;}'
    ].join('');
    document.head.appendChild(css);

    var btn = document.createElement('div'); btn.id = 'wt-emo-b'; btn.textContent = '😄'; btn.title = 'react — everyone sees it';
    var bar = document.createElement('div'); bar.id = 'wt-emo';
    bar.innerHTML = SET.map(function(s){ return '<button data-e="' + s.id + '">' + s.e + '</button>'; }).join('');
    document.body.appendChild(btn); document.body.appendChild(bar);
    btn.addEventListener('click', function(){ bar.classList.toggle('show'); });
    bar.addEventListener('click', function(ev){ var b = ev.target.closest('button'); if (!b) return; fire(b.dataset.e); });

    function fire(id){
      send(id);                                   // broadcast to the room (player-emote)
      spawn(getCamPos().clone().add(new THREE.Vector3(0, 0.4, 0)), id);   // show mine
      if (root.Chime) root.Chime.ping();
      bar.classList.remove('show');
    }
    function recv(pos, id){ if (pos) spawn(pos.clone().add(new THREE.Vector3(0, 0.6, 0)), id); }

    function spawn(pos, id){
      var emoji = EMAP[id] || '✨';
      var s = emojiSprite(THREE, emoji); s.position.copy(pos); s.scale.set(.5,.5,1); scene.add(s);
      floaters.push({ s: s, life: 1.8 });
      if (id === 'tada' || id === 'fire' || id === 'spark') burst(pos, id === 'fire' ? 0xff7a3a : (id === 'spark' ? 0x9effa0 : 0xffd86a));
    }
    function burst(pos, color){
      var n = 60, g = new THREE.BufferGeometry(), p = new Float32Array(n*3), vel = [];
      for (var i=0;i<n;i++){ p[i*3]=pos.x; p[i*3+1]=pos.y; p[i*3+2]=pos.z;
        vel.push(new THREE.Vector3((Math.random()-.5)*3,(Math.random()*3),(Math.random()-.5)*3)); }
      g.setAttribute('position', new THREE.BufferAttribute(p,3));
      var pts = new THREE.Points(g, new THREE.PointsMaterial({ color: color, size: .08, transparent: true, opacity: .95, depthWrite: false }));
      scene.add(pts); confetti.push({ pts: pts, vel: vel, life: 1.4 });
    }

    // self-driven anim (host loop renders)
    var last = (typeof performance!=='undefined'&&performance.now)?performance.now():0;
    function tick(now){
      var dt = Math.min(.05,(now-last)/1000); last = now;
      for (var i=floaters.length-1;i>=0;i--){ var f=floaters[i]; f.life-=dt; f.s.position.y+=dt*0.8; f.s.material.opacity=Math.max(0,f.life/1.8); if(f.life<=0){ scene.remove(f.s); floaters.splice(i,1); } }
      for (var c=confetti.length-1;c>=0;c--){ var cf=confetti[c]; cf.life-=dt; var pa=cf.pts.geometry.attributes.position;
        for (var k=0;k<cf.vel.length;k++){ cf.vel[k].y-=dt*5; pa.array[k*3]+=cf.vel[k].x*dt; pa.array[k*3+1]+=cf.vel[k].y*dt; pa.array[k*3+2]+=cf.vel[k].z*dt; }
        pa.needsUpdate=true; cf.pts.material.opacity=Math.max(0,cf.life/1.4); if(cf.life<=0){ scene.remove(cf.pts); confetti.splice(c,1); } }
      if (typeof requestAnimationFrame!=='undefined') requestAnimationFrame(tick);
    }
    if (typeof requestAnimationFrame!=='undefined') requestAnimationFrame(tick);

    return { recv: recv, fire: fire, bar: bar };
  }
  var API = { mount: mount, SET: SET };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Emotes = API;
})(typeof window !== 'undefined' ? window : globalThis);
