/**
 * new-scape.mjs — the scape-template generator (frame-system upgrade; state-of-the-system cure).
 * Every NEW scene is multiplayer + VR + consistent FROM BIRTH — never another hand-rolled orphan.
 * A generated scape rides the whole spine: net.js + avatar.js (MP presence) · xrmode + controller-indicators
 * + spectralhands (VR) · scapecheck (the perception chip) · scape-shell (the one HUD) · wishwell + chime.
 *   node tools/new-scape.mjs <name> [--force]     # writes public/<name>/index.html
 *   node tools/new-scape.mjs --selftest
 * Pure scaffold(name) is node-testable (returns the HTML string).
 */
import fs from 'node:fs';
import path from 'node:path';

export function slug(name) { return String(name || 'scape').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 32) || 'scape'; }
export function title(name) { const s = slug(name); return s.charAt(0).toUpperCase() + s.slice(1); }

const TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
<title>__LABEL__ — Xibudojo</title>
<link rel="stylesheet" href="/farmforge/lib/design-tokens.css" />
<style>*{box-sizing:border-box;margin:0;}html,body{height:100%;overflow:hidden;background:#05070d;}#c{position:fixed;inset:0;display:block;touch-action:none;}</style>
</head>
<body>
<canvas id="c"></canvas>
<script src="https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js"></script>
<script src="/farmforge/lib/net.js?v=4"></script>
<script src="/farmforge/lib/avatar.js?v=2"></script>
<script src="/farmforge/lib/scapeenv.js?v=1"></script>
<script src="/farmforge/lib/xrmode.js?v=1"></script>
<script src="/farmforge/lib/spectralhands.js?v=2"></script>
<script src="/farmforge/lib/controller-indicators.js?v=1"></script>
<script src="/farmforge/lib/flymode.js?v=1"></script>
<script src="/farmforge/lib/wishwell.js?v=2"></script>
<script src="/farmforge/lib/chime.js?v=2"></script>
<script src="/farmforge/lib/scapecheck.js?v=5"></script>
<script src="/farmforge/lib/scape-shell.js?v=1"></script>
<script>
(function(){
  'use strict';
  var SCAPE='__NAME__', MYNAME=''; try{MYNAME=localStorage.getItem('ff_name')||'';}catch(e){} if(!MYNAME)MYNAME='dreamer'+Math.floor(Math.random()*900+100);
  var $=function(id){return document.getElementById(id);};
  var renderer,scene,camera,dolly,clock,shell,spectral=null,ctrlInd=null,flyMode=null,well=null;
  var ws=null,myId=null,netReady=false,peers={},peersGroup,lastSend=0,_tv=new THREE.Vector3();
  var keys={},yaw=0,pitch=0,drag=false,lx=0,ly=0;
  function toast(m){if(shell)shell.toast(m);}

  function init(){
    renderer=new THREE.WebGLRenderer({canvas:$('c'),antialias:true});
    renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.setSize(innerWidth,innerHeight);
    renderer.xr.enabled=true;renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.05;
    if(THREE.sRGBEncoding)renderer.outputEncoding=THREE.sRGBEncoding;
    scene=new THREE.Scene();scene.background=new THREE.Color(0x05070d);
    if(window.ScapeEnv)ScapeEnv.apply(THREE,renderer,scene,{});
    camera=new THREE.PerspectiveCamera(62,innerWidth/innerHeight,0.05,3000);
    dolly=new THREE.Group();dolly.position.set(0,1.6,6);dolly.add(camera);scene.add(dolly);
    clock=new THREE.Clock();peersGroup=new THREE.Group();scene.add(peersGroup);
    scene.add(new THREE.HemisphereLight(0xcfe2ff,0x1a2230,0.9));
    var dl=new THREE.DirectionalLight(0xffffff,1.2);dl.position.set(6,12,6);scene.add(dl);
    var floor=new THREE.Mesh(new THREE.CircleGeometry(20,48),new THREE.MeshStandardMaterial({color:0x14202e,roughness:0.9,metalness:0.1}));floor.rotation.x=-Math.PI/2;scene.add(floor);
    scene.add(new THREE.GridHelper(40,40,0x1a3448,0x122232));
    // the shared chrome + VR + MP + wishwell
    if(window.ScapeShell)shell=ScapeShell.mount({title:'__LABEL__',home:'/egg/'});
    setupXR();
    if(window.SpectralHands)spectral=SpectralHands.mount(THREE,{renderer:renderer,parent:dolly});
    if(window.ControllerIndicators)ctrlInd=ControllerIndicators.mount(THREE,{renderer:renderer,toast:toast});
    if(window.FlyMode)flyMode=FlyMode.mount(THREE,{renderer:renderer,camera:camera,dolly:dolly,toast:toast});
    if(window.Wishwell)well=Wishwell.mount(THREE,{scene:scene,toast:toast});
    if(window.ScapeCheck)ScapeCheck.mount({label:SCAPE,getInfo:function(){return renderer.info;},isPresenting:function(){return renderer.xr.isPresenting;},getSession:function(){return renderer.xr.getSession();},wsOpen:function(){return ws&&ws.readyState===1;},peerCount:function(){var k,n=0;for(k in peers)if(peers[k].g.visible)n++;return n;},toast:toast});
    bind();connectMP();renderer.setAnimationLoop(loop);
    addEventListener('resize',function(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  }
  function setupXR(){ if(window.XRMode){var x=XRMode.mount({renderer:renderer,scene:scene,toast:toast});x.detect&&x.detect();} }
  function bind(){
    addEventListener('keydown',function(e){keys[e.code]=true;});addEventListener('keyup',function(e){keys[e.code]=false;});
    var cv=$('c');cv.addEventListener('pointerdown',function(e){drag=true;lx=e.clientX;ly=e.clientY;});
    cv.addEventListener('pointermove',function(e){if(!drag)return;yaw-=(e.clientX-lx)*0.004;pitch=Math.max(-1.4,Math.min(1.4,pitch-(e.clientY-ly)*0.004));lx=e.clientX;ly=e.clientY;});
    cv.addEventListener('pointerup',function(){drag=false;});
  }
  function fly(dt){ if(renderer.xr.isPresenting)return; camera.rotation.set(pitch,yaw,0,'YXZ');
    var f=new THREE.Vector3();camera.getWorldDirection(f);var r=new THREE.Vector3().crossVectors(f,new THREE.Vector3(0,1,0)).normalize();var s=4*dt,mv=new THREE.Vector3();
    if(keys.KeyW)mv.add(f);if(keys.KeyS)mv.sub(f);if(keys.KeyA)mv.sub(r);if(keys.KeyD)mv.add(r);
    if(mv.lengthSq())dolly.position.addScaledVector(mv.normalize(),s); }

  // MP presence — the proven net.js + avatar.js contract
  function ensurePeer(id,name){if(peers[id])return peers[id];peers[id]=Avatar.makePeer(THREE,peersGroup,id,name);return peers[id];}
  function removePeer(id){var p=peers[id];if(!p)return;peersGroup.remove(p.g);delete peers[id];}
  function movePeer(id,p,r,an,xr){var pe=ensurePeer(id);if(p)pe.tp.set(p.x,p.y,p.z);if(r)pe.tRotY=r.y||0;pe.scene=an;pe.g.visible=(an===SCAPE);if(xr){pe.tPitch=xr.p||0;}}
  function interp(dt){for(var id in peers){if(peers[id].g.visible)Avatar.interpPeer(peers[id],dt);}}
  function connectMP(){ if(!window.Net||!window.Avatar)return; try{ws=new WebSocket((location.protocol==='https:'?'wss://':'ws://')+location.host);}catch(e){return;}
    ws.onopen=function(){ws.send(JSON.stringify(Net.buildAuth(localStorage.getItem('vps_token'))));};
    ws.onmessage=function(ev){var d;try{d=JSON.parse(ev.data);}catch(e){return;}var n=Net.parse(d);
      if(n.kind==='init'){netReady=true;ws.send(JSON.stringify(Net.buildJoin(SCAPE,MYNAME)));}
      else if(n.kind==='joined'){myId=n.self;n.players.forEach(function(p){ensurePeer(p.id,p.name);});}
      else if(n.kind==='join'){ensurePeer(n.id,n.name);toast('✦ '+(n.name||'a dreamer')+' arrived');}
      else if(n.kind==='leave'){removePeer(n.id);}
      else if(n.kind==='move'&&n.id!==myId){movePeer(n.id,n.position,n.rotation,n.animState,n.xr);}
    };
    ws.onclose=function(){netReady=false;};}
  function sendMove(dt){if(!netReady||!ws||ws.readyState!==1)return;lastSend+=dt;if(lastSend<0.06)return;lastSend=0;
    camera.getWorldPosition(_tv);
    ws.send(JSON.stringify(Net.buildMove({position:{x:_tv.x,y:_tv.y,z:_tv.z},rotation:{x:pitch,y:yaw,z:0},animState:SCAPE,xr:{p:pitch}})));}

  function loop(){var dt=clock?clock.getDelta():0.016;fly(dt);
    if(flyMode)flyMode.update(dt);if(spectral)spectral.update();if(ctrlInd)ctrlInd.update();if(well)well.update(dt);
    sendMove(dt);interp(dt);renderer.render(scene,camera);}
  init();
})();
</script>
</body>
</html>
`;

export function scaffold(name) { const s = slug(name); return TEMPLATE.replace(/__NAME__/g, s).replace(/__LABEL__/g, title(name)); }

// ── selftest ──
if (process.argv.includes('--selftest')) {
  const assert = (await import('node:assert')).default;
  assert.strictEqual(slug('My Scape!'), 'myscape');
  const html = scaffold('atrium');
  ['net.js', 'avatar.js', 'xrmode.js', 'controller-indicators.js', 'scapecheck.js', 'scape-shell.js', 'wishwell.js', "SCAPE='atrium'", 'connectMP', 'renderer.xr.enabled'].forEach((needle) => {
    assert.ok(html.includes(needle), 'template missing: ' + needle);
  });
  assert.ok(html.includes('__NAME__') === false, 'tokens fully replaced');
  console.log('new-scape self-test: OK (template carries the full MP+VR spine)');
  process.exit(0);
}

// ── CLI ──
const argv = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const force = process.argv.includes('--force');
const name = argv[0];
if (!name) { console.error('usage: node tools/new-scape.mjs <name> [--force]'); process.exit(1); }
const s = slug(name);
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dir = path.join(ROOT, 'public', s);
const file = path.join(dir, 'index.html');
if (fs.existsSync(file) && !force) { console.error('refusing: public/' + s + '/index.html exists (use --force)'); process.exit(1); }
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(file, scaffold(name));
console.log('✓ new scape → public/' + s + '/  (MP+VR from birth: net.js + avatar + xrmode + controller-indicators + scapecheck + scape-shell)');
console.log('  serve: /' + s + '/   · verify: node tools/eyecheck.mjs ' + s);
