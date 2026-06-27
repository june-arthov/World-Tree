/* splatbrush.js — the splat-brush tool (plan 19 WX2). Paint glowing particle clusters in 3D
 * with brush PROPERTIES (size · color · density). HONEST: these are particles, a stand-in for
 * Gaussian splats — real splats (GaussianSplats3D) are NORTH/isolate-first; we don't fake them.
 * The brush interface is built now so it's ready when the real splat tier lands. MP-placed via
 * room-object-sync (kind:'splat'); the scape delegates 'splat' messages to applyRemote().
 *   SplatBrush.mount(THREE, { scene, camera, scape, toast, netSend }) ->
 *     { stamp, applyRemote(action,od), has(id), panel }
 */
(function (root) {
  'use strict';
  function clusterGeo(THREE, n, radius){
    var p = new Float32Array(n*3);
    for (var i=0;i<n;i++){ // gaussian-ish puff (sum of randoms -> bell), scaled to radius
      var x=(Math.random()+Math.random()+Math.random()-1.5), y=(Math.random()+Math.random()+Math.random()-1.5), z=(Math.random()+Math.random()+Math.random()-1.5);
      p[i*3]=x*radius; p[i*3+1]=y*radius; p[i*3+2]=z*radius;
    }
    var g=new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p,3)); return g;
  }
  function build(THREE, scene, id, od){
    var col=new THREE.Color(od.color||'#9effa0');
    var pts=new THREE.Points(clusterGeo(THREE, od.count||140, od.size||0.6),
      new THREE.PointsMaterial({color:col, size:od.psize||0.06, transparent:true, opacity:.85, depthWrite:false, blending:THREE.AdditiveBlending}));
    var pos=od.pos||[0,1.5,-3]; pts.position.set(pos[0],pos[1],pos[2]);
    pts.userData={splat:true, id:id};
    scene.add(pts); return pts;
  }

  function mount(THREE, opts){
    opts=opts||{};
    if(!THREE||typeof document==='undefined') return null;
    var scene=opts.scene, camera=opts.camera; if(!scene||!camera) return null;
    var scape=opts.scape||'scape', toast=opts.toast||function(){}, netSend=opts.netSend||function(){};
    var splats={}, count=0;
    var props={ color:'#9effa0', size:0.6, density:140 };

    var css=document.createElement('style');
    css.textContent=[
      '#wt-splat-b{position:fixed;right:14px;bottom:206px;z-index:36;cursor:pointer;background:linear-gradient(#222838,#171c28);color:#9effa0;border:2px solid #9effa0;border-radius:12px;font-size:16px;font-weight:800;padding:8px 11px;box-shadow:0 3px 0 #0c1018;}',
      '#wt-splat-b:active{transform:translateY(3px);box-shadow:0 0 0 #0c1018;}',
      '#wt-splat-p{position:fixed;right:14px;bottom:252px;z-index:37;display:none;width:min(86vw,260px);background:rgba(8,18,12,.95);border:1px solid rgba(158,255,160,.45);border-radius:13px;padding:12px;font-family:system-ui,sans-serif;color:#dfffe8;box-shadow:0 12px 40px rgba(0,0,0,.6);}',
      '#wt-splat-p.show{display:block;} #wt-splat-p h4{margin:0 0 6px;font-size:12px;color:#9effa0;}',
      '#wt-splat-p label{display:block;font-size:11px;color:#7fae8f;margin:7px 0 2px;}',
      '#wt-splat-p input[type=range]{width:100%;} #wt-splat-p input[type=color]{width:100%;height:30px;background:none;border:0;}',
      '#wt-splat-p .row{display:flex;gap:6px;margin-top:9px;} #wt-splat-p button{flex:1;border-radius:8px;padding:9px;font-size:12px;font-weight:700;cursor:pointer;border:1px solid #2a3a2e;background:#10201600;background:#102016;color:#dfffe8;}',
      '#wt-splat-p #wt-stamp{background:linear-gradient(#9effa0,#2bd04f)!important;color:#053316!important;border:none;}',
      '#wt-splat-p .note{font-size:10px;color:#6a8a72;margin-top:8px;}'
    ].join('');
    document.head.appendChild(css);

    var btn=document.createElement('div'); btn.id='wt-splat-b'; btn.textContent='🖌'; btn.title='splat brush — paint particle clusters';
    var pop=document.createElement('div'); pop.id='wt-splat-p';
    pop.innerHTML='<h4>🖌 Splat Brush</h4>'+
      '<label>color</label><input type="color" id="sp-col" value="#9effa0">'+
      '<label>size <span id="sp-sv">0.6</span></label><input type="range" id="sp-size" min="0.2" max="2" step="0.1" value="0.6">'+
      '<label>density <span id="sp-dv">140</span></label><input type="range" id="sp-den" min="30" max="400" step="10" value="140">'+
      '<div class="row"><button id="wt-stamp">✚ stamp here</button><button id="wt-splat-x">close</button></div>'+
      '<div class="note">particles · real Gaussian splats = NORTH (isolate page)</div>';
    document.body.appendChild(btn); document.body.appendChild(pop);
    btn.addEventListener('click', function(){ pop.classList.toggle('show'); });
    pop.querySelector('#wt-splat-x').onclick=function(){ pop.classList.remove('show'); };
    pop.querySelector('#sp-col').oninput=function(e){ props.color=e.target.value; };
    pop.querySelector('#sp-size').oninput=function(e){ props.size=+e.target.value; pop.querySelector('#sp-sv').textContent=e.target.value; };
    pop.querySelector('#sp-den').oninput=function(e){ props.density=+e.target.value; pop.querySelector('#sp-dv').textContent=e.target.value; };
    pop.querySelector('#wt-stamp').onclick=stamp;

    function stamp(){
      var fwd=new THREE.Vector3(); camera.getWorldDirection(fwd);
      var at=camera.getWorldPosition(new THREE.Vector3()).add(fwd.multiplyScalar(3));
      var id='sp-'+(opts.selfId&&opts.selfId()||'me')+'-'+(++count);
      var od={scape:scape, kind:'splat', id:id, pos:[at.x,at.y,at.z], color:props.color, size:props.size, count:props.density, psize:0.06};
      splats[id]=build(THREE, scene, id, od);
      netSend('add', od);
      toast('🖌 splat stamped ('+props.density+' pts)');
    }
    function applyRemote(action, od){
      if(!od||od.scape!==scape) return;
      if(action==='add' && od.kind==='splat' && !splats[od.id]){ splats[od.id]=build(THREE, scene, od.id, od); }
      else if(action==='remove' && splats[od.id]){ scene.remove(splats[od.id]); delete splats[od.id]; }
      else if(action==='update' && splats[od.id]){ var s=splats[od.id]; if(od.pos)s.position.set(od.pos[0],od.pos[1],od.pos[2]); if(od.rot)s.rotation.set(od.rot[0],od.rot[1],od.rot[2]); if(typeof od.scale==='number')s.scale.setScalar(od.scale); }
    }
    return { stamp: stamp, applyRemote: applyRemote, has: function(id){ return !!splats[id]; }, panel: pop };
  }
  var API={ mount: mount };
  if(typeof module!=='undefined'&&module.exports) module.exports=API; else root.SplatBrush=API;
})(typeof window!=='undefined'?window:globalThis);
