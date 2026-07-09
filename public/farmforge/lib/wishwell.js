/* wishwell.js — THE WISHING WELL (plan 39): where wishes are MADE and sorted, Alethia's other half.
 * The tree displays wishes; the WELL makes + browses them. A stone well with glowing water stands by
 * the path in every scape (findable in environments) + a 🌠 button; the UI is a FOLDER SYSTEM =
 * BOOP's 7 realms (`/api/wishlist?group=realm` buckets every wish the moment it's spoken):
 *   open a realm folder → its quest-line + wishes (heat-sorted) → ⭐ raise (vote) · 🌿 answer
 *   (PUT done + helper = a BLESSING) · ✍ wish into this realm.
 * Rewards for qualities that help: every answer records its helper — the Book of Kind Hands
 * (`GET /api/wishlist/helpers`) shows the blessed, and each blessing rides the Golden Thread.
 *
 *   var well = Wishwell.mount(THREE, { scene, position, name, toast, onAnswer });
 *   well.openUI() · well.update(dt) · well.object · well.dispose()
 *
 * Pure helpers realmRows / handRows / wishLine are node-testable: `node wishwell.js`.
 */
(function (root) {
  'use strict';

  // buckets {key:{name,glyph,quest,wishes[]}} -> ordered rows, fullest first (never null-crash)
  function realmRows(buckets){ var out=[]; for (var k in (buckets||{})){ var b=buckets[k]||{}; out.push({ key:k, name:b.name||k, glyph:b.glyph||'✨', quest:b.quest||'', count:(b.wishes||[]).length }); } out.sort(function(a,b){ return b.count-a.count; }); return out; }
  function handRows(hands){ return (hands||[]).slice(0,7).map(function(h,i){ return { rank:i+1, name:String(h.name||'?').slice(0,24), blessings:+h.blessings||0 }; }); }
  // 💧 X10: one memory RING of the tree — a granted wish + what it became + the oracle's seal
  function ringLine(r){ r=r||{}; return { wish:String(r.text||'').slice(0,160), memory:r.memory?String(r.memory).slice(0,160):null, seal:r.seal?String(r.seal).slice(0,140):null, helper:r.helper?String(r.helper).slice(0,24):null }; }
  function wishLine(w){ var t=String((w&&(w.title||w.text))||'a wish').replace(/\s+/g,' ').trim(); return t.length>70?t.slice(0,69)+'…':t; }
  // DE2 — the wish-wall (pure geometry of the cylinder texture)
  var REALM_HUES = { cartograph:'#6fd8ff', wayfare:'#ffb36a', fellowship:'#ff8fb0', forge:'#ffd86a', dreamfield:'#c08bff', sifu:'#9effa0', foundation:'#8fb0c8' };
  var REACTIONS = ['😍','✨','🔥'];
  function realmHue(k){ return REALM_HUES[k] || '#bfe6ff'; }
  function hashFrac(s){ s=String(s||''); var h=0; for (var i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))>>>0; } return (h%1000)/1000; }   // stable 0..1 from an id
  // vertical drift: fresh wishes near the rim (top), aging sinks, answered rests by the water (bottom)
  function yFrac(status, ageDays){ if (status==='done'||status==='granted') return 0.88; var a=+ageDays; if(!(a>=0)) a=0; return Math.min(0.8, 0.12 + a*0.045); }

  function mount(THREE, opts){
    opts = opts || {};
    THREE = THREE || root.THREE;
    var scene = opts.scene, myName = opts.name || 'a dreamer';
    var toast = opts.toast || function(){};
    var onAnswer = opts.onAnswer || function(){};
    if (typeof document === 'undefined' || !THREE || !scene) return null;

    // ── the well by the path (findable in the environment) ──
    var object = new THREE.Group(); object.name = 'wishwell';
    var pos = opts.position || [4.2, 0, -4.2];
    object.position.set(pos[0], pos[1], pos[2]);
    var stone = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.62, 0.5, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0x3a4656, roughness: 0.9, side: THREE.DoubleSide }));
    stone.position.y = 0.25; object.add(stone);
    var rim = new THREE.Mesh(new THREE.TorusGeometry(0.58, 0.055, 8, 14), new THREE.MeshStandardMaterial({ color: 0x4a5a6e, roughness: 0.8 }));
    rim.rotation.x = Math.PI/2; rim.position.y = 0.52; object.add(rim);
    var water = new THREE.Mesh(new THREE.CircleGeometry(0.5, 20), new THREE.MeshBasicMaterial({ color: 0x36e6ff, transparent: true, opacity: 0.55 }));
    water.rotation.x = -Math.PI/2; water.position.y = 0.42; object.add(water);
    var glow = new THREE.PointLight(0x6fd8ff, 0.6, 3); glow.position.y = 0.8; object.add(glow);
    var spark = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), new THREE.MeshBasicMaterial({ color: 0xbdefff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending }));
    spark.position.y = 0.6; object.add(spark);
    // DE2 — THE WISH-WALL: the tribe's wishes wrap a slow-turning cylinder above the water like a
    // living channels page. Realm = tile hue · heat = glow · fresh near the rim, ripe sinks low.
    var wcv = document.createElement('canvas'); wcv.width = 1024; wcv.height = 384;
    var wtex = new THREE.CanvasTexture(wcv); wtex.wrapS = THREE.RepeatWrapping;
    var wall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.05, 1.35, 24, 1, true),
      new THREE.MeshBasicMaterial({ map: wtex, transparent: true, opacity: 0.92, side: THREE.DoubleSide, depthWrite: false }));
    wall.position.y = 1.5; object.add(wall);
    function wallDraw(wishes){
      var x = wcv.getContext('2d'); x.clearRect(0,0,1024,384);
      x.fillStyle = 'rgba(5,14,22,.42)'; x.fillRect(0,0,1024,384);
      var now = Date.now();
      (wishes||[]).slice(0,36).forEach(function(w){
        var fx = hashFrac(w.id), age = w.time ? (now-new Date(w.time).getTime())/864e5 : 0;
        var tx = fx*1024, ty = yFrac(w.status, age)*340 + 14;
        var hue = realmHue(w.realm), heat = Math.min(1, (+w.heat||0)/10 + (+w.votes||0)*0.06 + 0.25);
        var label = wishLine(w).slice(0, 26);
        x.font = '15px system-ui,sans-serif'; var tw = Math.min(300, x.measureText(label).width + 22);
        x.globalAlpha = 0.25 + heat*0.5; x.fillStyle = hue;
        x.beginPath(); x.roundRect ? x.roundRect(tx-4, ty-13, tw, 24, 9) : x.fillRect(tx-4, ty-13, tw, 24); x.fill();
        x.globalAlpha = 0.95; x.fillStyle = '#08131c'; x.fillText(label, tx+6, ty+5);
        if (tx+tw > 1024){ x.globalAlpha = 0.25 + heat*0.5; x.fillStyle = hue;                       // wrap the seam
          x.beginPath(); x.roundRect ? x.roundRect(tx-1024-4, ty-13, tw, 24, 9) : x.fillRect(tx-1024-4, ty-13, tw, 24); x.fill();
          x.globalAlpha = 0.95; x.fillStyle = '#08131c'; x.fillText(label, tx-1024+6, ty+5); }
        x.globalAlpha = 1;
      });
      wtex.needsUpdate = true;
    }
    var _wallAcc = 55;   // first refresh ~5s after mount
    function wallRefresh(){ fetch('/api/wishlist').then(function(r){ return r.json(); }).then(function(j){ wallDraw((j&&j.wishes)||[]); }).catch(function(){}); }
    object.userData = { wishwell: true, id: 'wishwell' };
    scene.add(object);
    var _t = 0;
    function update(dt){ _t += (dt||0.016); water.material.opacity = 0.45 + 0.15*Math.sin(_t*1.4); spark.position.y = 0.6 + ((_t*0.35)%0.9); spark.material.opacity = 0.9 - ((_t*0.35)%0.9);
      wall.rotation.y += (dt||0.016)*0.06;                                   // the wall slowly turns
      _wallAcc += (dt||0.016); if (_wallAcc >= 60){ _wallAcc = 0; wallRefresh(); } }   // gentle 60s refresh

    // ── the folder UI (rounded, watery) ──
    var css = document.createElement('style');
    css.textContent = [
      '#wt-well-b{position:fixed;left:14px;top:96px;z-index:46;cursor:pointer;width:40px;height:40px;display:flex;align-items:center;justify-content:center;',
        'background:linear-gradient(160deg,#0d2c3a,#081420);border:2px solid #6fd8ff;border-radius:50%;font-size:19px;box-shadow:0 0 16px rgba(111,216,255,.35),0 3px 0 #0b3346;}',
      '#wt-well-b:active{transform:translateY(2px);}',
      '#wt-well{position:fixed;left:14px;top:144px;z-index:46;display:none;width:min(90vw,330px);max-height:56vh;overflow:auto;',
        'background:linear-gradient(180deg,rgba(8,22,32,.97),rgba(5,12,20,.97));border:1px solid rgba(111,216,255,.5);border-radius:16px;padding:12px;',
        'font-family:system-ui,sans-serif;color:#d8f0ff;box-shadow:0 18px 54px rgba(0,0,0,.7),0 0 26px rgba(111,216,255,.1) inset;}',
      '#wt-well.show{display:block;}',
      '#wt-well h4{margin:0 0 8px;font-size:11px;letter-spacing:2px;color:#6fd8ff;display:flex;justify-content:space-between;align-items:center;}',
      '#wt-well h4 .x{cursor:pointer;color:#4a7a94;font-size:14px;}',
      '#wt-well .folder{display:flex;align-items:center;gap:9px;padding:9px 8px;border-radius:11px;cursor:pointer;border:1px solid rgba(111,216,255,.14);margin-bottom:5px;background:rgba(10,26,38,.6);}',
      '#wt-well .folder:hover{border-color:#6fd8ff;}',
      '#wt-well .folder .g{font-size:18px;}',
      '#wt-well .folder .nm{flex:1;font-size:13px;font-weight:700;}',
      '#wt-well .folder .q{display:block;font-size:10px;color:#7fa8c0;font-weight:400;margin-top:1px;}',
      '#wt-well .folder .n{font-family:ui-monospace,Menlo,monospace;font-size:11px;color:#6fd8ff;}',
      '#wt-well .wish{padding:8px 7px;border-bottom:1px solid rgba(111,216,255,.1);font-size:12.5px;line-height:1.45;}',
      '#wt-well .wish .acts{display:flex;gap:6px;margin-top:5px;}',
      '#wt-well .wish .acts button{cursor:pointer;flex:none;border:1px solid #1e4256;background:#0c2432;color:#9fe6ff;border-radius:8px;padding:4px 9px;font-size:11px;}',
      '#wt-well .wish .acts button:active{transform:translateY(1px);}',
      '#wt-well .bar{display:flex;gap:6px;margin-top:8px;}',
      '#wt-well .bar button{flex:1;cursor:pointer;border:1px solid #1e4256;background:#0e2a3a;color:#bfeaff;border-radius:10px;padding:9px;font-size:12px;font-weight:700;}',
      '#wt-well .hand{display:flex;gap:8px;align-items:center;padding:6px 8px;font-size:12.5px;border-bottom:1px solid rgba(255,216,106,.12);}',
      '#wt-well .hand .r{font-family:ui-monospace,Menlo,monospace;color:#ffd86a;font-size:11px;}',
      '#wt-well .hand .b{margin-left:auto;color:#ffd86a;font-size:11px;}',
      '#wt-well .empty{padding:12px;text-align:center;color:#5a86a0;font-size:12px;font-style:italic;}'
    ].join('');
    document.head.appendChild(css);
    var btn = document.createElement('div'); btn.id='wt-well-b'; btn.textContent='🌠'; btn.title='the Wishing Well — make a wish, open the realm folders';
    var panel = document.createElement('div'); panel.id='wt-well';
    document.body.appendChild(btn); document.body.appendChild(panel);
    btn.addEventListener('click', function(){ if (panel.classList.contains('show')) panel.classList.remove('show'); else openUI(); });

    function header(title){ return '<h4>'+title+' <span class="x">✕</span></h4>'; }
    function wireX(){ var x=panel.querySelector('.x'); if (x) x.onclick=function(){ panel.classList.remove('show'); }; }
    function esc(s){ return String(s==null?'':s).replace(/[<>&]/g,''); }

    // folders view — the realms, fullest first
    function openUI(){
      panel.innerHTML = header('🌠 THE WISHING WELL') + '<div class="empty">drawing water…</div>'; panel.classList.add('show'); wireX();
      fetch('/api/wishlist?group=realm').then(function(r){ return r.json(); }).then(function(j){
        var rows = realmRows(j && j.buckets);
        var h = header('🌠 THE WISHING WELL');
        rows.forEach(function(r){ h += '<div class="folder" data-k="'+r.key+'"><span class="g">'+r.glyph+'</span><span class="nm">'+esc(r.name)+'<span class="q">'+esc(r.quest)+'</span></span><span class="n">'+r.count+'</span></div>'; });
        h += '<div class="bar"><button data-a="wish">✍ make a wish</button><button data-a="rings">💧 rings</button><button data-a="hands">🙏 kind hands</button></div>';
        panel.innerHTML = h; wireX();
        Array.prototype.forEach.call(panel.querySelectorAll('.folder'), function(el){ el.onclick=function(){ openFolder(el.dataset.k, j.buckets[el.dataset.k]); }; });
        panel.querySelector('[data-a="wish"]').onclick=function(){ makeWish(null); };
        panel.querySelector('[data-a="rings"]').onclick=openRings;
        panel.querySelector('[data-a="hands"]').onclick=openHands;
        // the tree LIVES: its level crowns the folders (rings = granted wishes, kept forever)
        fetch('/api/wishlist/well').then(function(r){ return r.json(); }).then(function(d){
          if (!d || !d.level) return; var L=d.level;
          var chip=document.createElement('div'); chip.style.cssText='text-align:center;padding:4px 0 8px;font-size:12px;color:#9effa0;';
          chip.innerHTML='<span style="font-size:20px">'+L.glyph+'</span> <b>'+esc(L.name).toUpperCase()+'</b> · '+L.rings+' rings · '+d.wisdom+' wise · 💧'+d.waters+(L.next?' · '+(L.next[0]-L.rings)+' to '+L.next[2]:'');
          var h4=panel.querySelector('h4'); if (h4) h4.after(chip);
        }).catch(function(){});
      }).catch(function(){ panel.innerHTML = header('🌠 THE WISHING WELL') + '<div class="empty">the water is still — try again.</div>'; wireX(); });
    }

    // one realm folder — its quest-line + wishes with the buttons
    function openFolder(key, b){
      b = b || { wishes: [] };
      var h = header((b.glyph||'✨')+' '+esc(b.name||key).toUpperCase());
      h += '<div class="empty" style="padding:4px 6px 10px;text-align:left">quest: '+esc(b.quest||'—')+'</div>';
      var ws = (b.wishes||[]).slice(0, 12);
      if (!ws.length) h += '<div class="empty">no wishes here yet — an open adventure.</div>';
      ws.forEach(function(w,i){
        var rx=''; if (w.reactions){ for (var rk in w.reactions){ rx += ' '+rk+String(w.reactions[rk]); } }
        h += '<div class="wish" data-i="'+i+'">'+esc(wishLine(w))+' <span style="color:#5a86a0;font-size:10px">♥'+(w.votes||0)+esc(rx)+'</span><div class="acts"><button data-a="raise">⭐</button>'+REACTIONS.map(function(e){ return '<button data-a="react" data-e="'+e+'">'+e+'</button>'; }).join('')+'<button data-a="answer">🌿 answer</button></div></div>'; });
      h += '<div class="bar"><button data-a="wish">✍ wish into this realm</button><button data-a="back">← folders</button></div>';
      panel.innerHTML = h; wireX();
      Array.prototype.forEach.call(panel.querySelectorAll('.wish'), function(el){
        var w = ws[+el.dataset.i];
        el.querySelector('[data-a="raise"]').onclick=function(){ fetch('/api/wishlist/'+encodeURIComponent(w.id)+'/vote',{method:'POST'}).then(function(){ toast('⭐ raised — the tribe hears it'); }); };
        Array.prototype.forEach.call(el.querySelectorAll('[data-a="react"]'), function(rb){
          rb.onclick=function(){ var e=rb.dataset.e;
            fetch('/api/wishlist/'+encodeURIComponent(w.id)+'/vote',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:e})})
              .then(function(){ toast(e+' — your warmth lands on the wall'); if (root.Loomfeed) root.Loomfeed.note(e, myName+' reacted '+e+' to "'+wishLine(w).slice(0,28)+'"'); if (root.Chime) root.Chime.ping(); }); };
        });
        el.querySelector('[data-a="answer"]').onclick=function(){ answer(w); };
      });
      panel.querySelector('[data-a="wish"]').onclick=function(){ makeWish(key); };
      panel.querySelector('[data-a="back"]').onclick=openUI;
    }

    function makeWish(realmKey){
      var t = prompt('🌠 speak your wish into the well' + (realmKey ? ' ('+realmKey+')' : '') + ':'); if (!t || !t.trim()) return;
      fetch('/api/wishlist', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text: t.trim(), agent: myName, source: 'wishwell', tags: realmKey ? [realmKey] : [], context: { origin: 'wishwell', by: myName, scape: opts.scape || '', route: (typeof location!=='undefined'?location.pathname:''), ui: 'well' } }) })
        .then(function(r){ return r.json(); }).then(function(j){
          var realm = (j && j.wish && j.wish.realm) || realmKey || 'the tree';
          toast('🌠 your wish falls into the water — it lands in ' + realm);
          if (root.Loomfeed) root.Loomfeed.note('🌠', myName + ' made a wish: "' + t.trim().slice(0, 40) + '"');
          if (root.Chime) root.Chime.ping();
        }).catch(function(){ toast('the well is quiet — try again'); });
    }

    function answer(w){
      var mem = prompt('🌿 you answered this wish — what did it BECOME? (one line for the tree\'s memory; blank is ok)') || '';
      fetch('/api/wishlist/'+encodeURIComponent(w.id), { method:'PUT', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ status:'done', helper: myName, memory: mem.trim().slice(0,400) }) })
        .then(function(r){ return r.json(); }).then(function(){
          toast('🌿 answered — a blessing is written in the Book of Kind Hands');
          if (root.Loomfeed) root.Loomfeed.note('🙏', myName + ' answered "' + wishLine(w).slice(0, 36) + '" — a blessing');
          if (root.Chime) root.Chime.summon(); try { onAnswer(w); } catch(e){}
          openUI();
        }).catch(function(){ toast('the answer did not reach the water'); });
    }

    // 💧 THE MEMORY RINGS — every granted wish, forever; what it became; the oracle's seal.
    function openRings(){
      panel.innerHTML = header('💧 THE MEMORY RINGS') + '<div class="empty">reading the rings…</div>'; wireX();
      fetch('/api/wishlist/well').then(function(r){ return r.json(); }).then(function(d){
        var L=(d&&d.level)||{glyph:'🌰',name:'Seed',rings:0};
        var h = header('💧 THE MEMORY RINGS');
        h += '<div style="text-align:center;padding:2px 0 10px;"><span style="font-size:30px">'+L.glyph+'</span><div style="font-weight:900;letter-spacing:.08em;color:#9effa0">'+esc(L.name).toUpperCase()+'</div><div style="font-size:11px;color:#7fa8c0">'+L.rings+' rings · '+(d.wisdom||0)+' carry wisdom · watered '+(d.waters||0)+' times · '+(d.living||0)+' living</div></div>';
        var rings=(d&&d.rings)||[];
        if (!rings.length) h += '<div class="empty">no rings yet — answer a wish and the tree remembers.</div>';
        rings.slice(0,14).forEach(function(r0){ var r=ringLine(r0);
          h += '<div class="wish" style="border-left:3px solid rgba(158,255,160,.4)">'+esc(r.wish)+
            (r.memory?'<div style="color:#ffe9a8;font-size:11.5px;margin-top:3px">↳ became: '+esc(r.memory)+'</div>':'')+
            (r.seal?'<div style="color:#c9b3ff;font-size:11px;font-style:italic;margin-top:2px">✶ '+esc(r.seal)+'</div>':'')+
            (r.helper?'<div style="color:#7fa8c0;font-size:10.5px;margin-top:2px">🙏 '+esc(r.helper)+'</div>':'')+'</div>'; });
        h += '<div class="bar"><button data-a="sing">🔔 hear the tree sing</button><button data-a="back">← folders</button></div>';
        panel.innerHTML = h; wireX(); panel.querySelector('[data-a="back"]').onclick=openUI;
        panel.querySelector('[data-a="sing"]').onclick=function(){
          if (root.Treebells){ root.Treebells.sing(d); toast('🔔 the tree sings — '+L.rings+' rings into eternity'); if (root.Loomfeed) root.Loomfeed.note('🔔', myName+' rang the world-tree bells'); }
          else toast('the bells are still growing');
        };
      }).catch(function(){ panel.innerHTML = header('💧 THE MEMORY RINGS') + '<div class="empty">the water is still — try again.</div>'; wireX(); });
    }

    // the Book of Kind Hands — rewards for qualities that help, visible
    function openHands(){
      panel.innerHTML = header('🙏 THE BOOK OF KIND HANDS') + '<div class="empty">opening the book…</div>'; wireX();
      fetch('/api/wishlist/helpers').then(function(r){ return r.json(); }).then(function(j){
        var rows = handRows(j && j.hands);
        var h = header('🙏 THE BOOK OF KIND HANDS');
        if (!rows.length) h += '<div class="empty">no blessings yet — answer a wish and be written in.</div>';
        rows.forEach(function(r){ h += '<div class="hand"><span class="r">#'+r.rank+'</span> '+esc(r.name)+' <span class="b">🙏 ×'+r.blessings+'</span></div>'; });
        h += '<div class="bar"><button data-a="back">← folders</button></div>';
        panel.innerHTML = h; wireX(); panel.querySelector('[data-a="back"]').onclick=openUI;
      }).catch(function(){ panel.innerHTML = header('🙏 KIND HANDS') + '<div class="empty">the book is closed — try again.</div>'; wireX(); });
    }

    function dispose(){ try { scene.remove(object); } catch(e){} if (panel.parentNode) panel.parentNode.removeChild(panel); if (btn.parentNode) btn.parentNode.removeChild(btn); if (css.parentNode) css.parentNode.removeChild(css); }
    return { openUI: openUI, openRings: openRings, update: update, object: object, btn: btn, el: panel, dispose: dispose };
  }

  var API = { mount: mount, realmRows: realmRows, handRows: handRows, wishLine: wishLine, ringLine: ringLine, realmHue: realmHue, hashFrac: hashFrac, yFrac: yFrac, REACTIONS: REACTIONS };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.Wishwell = API;

  // ── self-test (node): `node wishwell.js` ──
  if (typeof module !== 'undefined' && require.main === module){
    var assert = require('assert');
    var rows = realmRows({ forge:{name:'Forge',glyph:'🎨',quest:'sharpen',wishes:[1,2,3]}, sifu:{name:'Sifu',glyph:'🐕',quest:'tend',wishes:[1]} });
    assert.strictEqual(rows.length, 2); assert.strictEqual(rows[0].key, 'forge');       // fullest first
    assert.strictEqual(rows[1].count, 1);
    assert.deepStrictEqual(realmRows(null), []);                                         // no buckets -> []
    assert.strictEqual(realmRows({ x:{} })[0].glyph, '✨');                              // defaults
    var hands = handRows([{name:'Mark',blessings:5},{name:'Juna',blessings:3}]);
    assert.strictEqual(hands[0].rank, 1); assert.strictEqual(hands[0].name, 'Mark');
    assert.deepStrictEqual(handRows(null), []);
    assert.strictEqual(wishLine({title:'a little wish'}), 'a little wish');
    assert.strictEqual(wishLine({text:new Array(100).join('w')}).length, 70);            // trimmed
    assert.strictEqual(wishLine(null), 'a wish');
    assert.strictEqual(mount({}), null);                                                 // headless -> null
    // DE2/DE3 — wall geometry + reactions
    assert.strictEqual(realmHue('forge'), '#ffd86a');
    assert.strictEqual(realmHue('nope'), '#bfe6ff');                                     // unknown -> default
    var f1 = hashFrac('wish-123'); assert.ok(f1 >= 0 && f1 < 1);
    assert.strictEqual(hashFrac('wish-123'), f1);                                        // stable
    assert.strictEqual(yFrac('done', 0), 0.88);                                          // answered rests by the water
    // 💧 X10 — memory rings
    var rg = ringLine({ text:'a map', memory:'the map exists now', seal:'✶ so it was written', helper:'Fable' });
    assert.strictEqual(rg.wish, 'a map'); assert.strictEqual(rg.helper, 'Fable');
    assert.ok(ringLine({}).wish === '' && ringLine(null).memory === null);               // safe on empty
    assert.strictEqual(ringLine({ text:new Array(300).join('x') }).wish.length, 160);    // trimmed
    assert.ok(yFrac('pending', 0) < yFrac('pending', 10));                               // aging sinks
    assert.strictEqual(yFrac('pending', 999), 0.8);                                      // clamped above the water
    assert.strictEqual(REACTIONS.length, 3);
    console.log('wishwell self-test: 20/20 OK');
  }
})(typeof window !== 'undefined' ? window : globalThis);
