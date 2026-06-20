// ═══ TETRAHEXEL SIF — Dreamfield Engine v0.1 ═══
// Complex upload with options · Orbit camera · Stats panel
// Diamond lattice · Gaussian splat field · Image/Video/Audio projection

let GRID=12,CELL=0.6,DEPTH=2,SAMPLE_RES=256;
let nodes=[],pointCloud=null,mediaType='none',videoFile=null,videoDur=0;
let scene,camera,renderer,controls,tau=0;
let fpsFrames=0,fpsLast=0,fps=0;

// ═══ LATTICE ═══
function generateLattice(g,c){
  GRID=g||GRID;CELL=c||CELL;nodes=[];
  const fcc=[[0,0,0],[0.5,0.5,0],[0.5,0,0.5],[0,0.5,0.5]];
  const center=GRID*CELL/2;let id=0;
  for(let ix=0;ix<GRID;ix++)for(let iy=0;iy<GRID;iy++)for(let iz=0;iz<GRID;iz++){
    for(const b of fcc)nodes.push(mkN(id++,(ix+b[0])*CELL-center,(iy+b[1])*CELL-center,(iz+b[2])*CELL-center));
    for(const b of fcc)nodes.push(mkN(id++,(ix+b[0]+0.25)*CELL-center,(iy+b[1]+0.25)*CELL-center,(iz+b[2]+0.25)*CELL-center));
  }
  updateStats();status(`Lattice: ${nodes.length} nodes · ${GRID}³`);
}

function mkN(id,x,y,z){return{id,pos:[x,y,z],emissive:[0,0,0,0],awareness:0,scale:[0.05,0.05,0.05],phase:Math.random()};}
function clearField(){nodes.forEach(n=>{n.emissive=[0,0,0,0];n.awareness=0;n.scale=[0.05,0.05,0.05];});updateDisplay();updateStats();}
function findNear(cx,cy,cz,r){return nodes.filter(n=>{const d=Math.sqrt((n.pos[0]-cx)**2+(n.pos[1]-cy)**2+(n.pos[2]-cz)**2);return d<=r;});}

// ═══ MEDIA PROJECTION ═══
function projectImage(imgData,ty=0,spread=0.5){
  const w=imgData.width,h=imgData.height,d=imgData.data;const hg=GRID*CELL/2;
  nodes.forEach(n=>{const ix=Math.floor(((n.pos[0]+hg)/(GRID*CELL))*w);const iz=Math.floor(((n.pos[2]+hg)/(GRID*CELL))*h);if(ix<0||ix>=w||iz<0||iz>=h)return;const pi=(iz*w+ix)*4;const r=d[pi]/255,g=d[pi+1]/255,b=d[pi+2]/255,a=d[pi+3]/255;const yd=Math.abs(n.pos[1]-ty);const p=Math.max(0,1-yd/spread);if(p>0){n.emissive=[r,g,b,a*p];n.awareness=p*0.8;n.scale=[0.05,0.05+p*0.1,0.05];}});
}

function launchDepth(intensity){nodes.forEach(n=>{if(n.awareness>0.1){const br=(n.emissive[0]+n.emissive[1]+n.emissive[2])/3;n.pos[1]+=br*intensity;}n.pos[1]-=intensity*0.1;});}

// ═══ DISPLAY ═══
function updateDisplay(){
  const active=nodes.filter(n=>n.awareness>0.001);
  if(!active.length){if(pointCloud){scene.remove(pointCloud);pointCloud=null;}return;}
  const geo=new THREE.BufferGeometry();const p=new Float32Array(active.length*3);const c=new Float32Array(active.length*3);
  active.forEach((n,i)=>{p[i*3]=n.pos[0];p[i*3+1]=n.pos[1];p[i*3+2]=n.pos[2];c[i*3]=n.emissive[0];c[i*3+1]=n.emissive[1];c[i*3+2]=n.emissive[2];});
  geo.setAttribute('position',new THREE.BufferAttribute(p,3));geo.setAttribute('color',new THREE.BufferAttribute(c,3));
  if(pointCloud)scene.remove(pointCloud);
  pointCloud=new THREE.Points(geo,new THREE.PointsMaterial({size:0.12,vertexColors:true,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:0.88}));
  scene.add(pointCloud);
}

// ═══ MEDIA HANDLERS ═══
async function handleFile(file){
  clearField();mediaType='none';const t=file.type;
  try{
    if(t.startsWith('image/')){
      status('Sampling image...');
      const d=await sampleImage(file,SAMPLE_RES);projectImage(d);launchDepth(DEPTH);
      mediaType='image';showPreview(file);
      status('Image projected · '+d.width+'×'+d.height);updateStats(d.width,d.height);
    }else if(t.startsWith('video/')){
      status('Extracting first frame...');videoFile=file;
      const d=await sampleVideo(file,0,SAMPLE_RES);projectImage(d);launchDepth(DEPTH);
      videoDur=await getDuration(file);mediaType='video';showPreview(file);
      status('Video loaded · '+videoDur.toFixed(1)+'s · scroll Tau');updateStats(d.width,d.height);
    }else if(t.startsWith('audio/')){
      status('FFT analyzing...');
      await sampleAudio(file);mediaType='audio';
      status('Audio spiral mapped');updateStats(0,0);
    }
    updateDisplay();
  }catch(e){console.error(e);status('Error — try another format');}
}

async function sampleImage(file,res){return new Promise((ok,err)=>{const img=new Image();img.onload=()=>{const c=document.createElement('canvas');const s=Math.min(res/img.width,res/img.height,1);c.width=Math.floor(img.width*s);c.height=Math.floor(img.height*s);c.getContext('2d').drawImage(img,0,0,c.width,c.height);ok(c.getContext('2d').getImageData(0,0,c.width,c.height));URL.revokeObjectURL(img.src);};img.onerror=err;img.src=URL.createObjectURL(file);});}
async function sampleVideo(file,t,res){return new Promise((ok,err)=>{const v=document.createElement('video');v.src=URL.createObjectURL(file);v.onloadeddata=()=>{v.currentTime=t;};v.onseeked=()=>{const c=document.createElement('canvas');const s=Math.min(res/v.videoWidth,res/v.videoHeight,1);c.width=Math.floor(v.videoWidth*s);c.height=Math.floor(v.videoHeight*s);c.getContext('2d').drawImage(v,0,0,c.width,c.height);ok(c.getContext('2d').getImageData(0,0,c.width,c.height));URL.revokeObjectURL(v.src);};v.onerror=err;v.load();});}
function getDuration(file){return new Promise(ok=>{const v=document.createElement('video');v.src=URL.createObjectURL(file);v.onloadedmetadata=()=>{ok(v.duration);URL.revokeObjectURL(v.src);};});}
async function sampleAudio(file){const ctx=new(window.AudioContext||window.webkitAudioContext)();const buf=await file.arrayBuffer();const audio=await ctx.decodeAudioData(buf);const fft=2048;const bins=Math.min(128,fft/2);const freqs=new Float32Array(fft/2);const offline=new OfflineAudioContext(audio.numberOfChannels,audio.length,audio.sampleRate);const src=offline.createBufferSource();src.buffer=audio;const ana=offline.createAnalyser();ana.fftSize=fft;src.connect(ana);ana.connect(offline.destination);src.start(0);await offline.startRendering();ana.getFloatFrequencyData(freqs);for(let i=0;i<bins;i++){const v=Math.max(0,Math.min(1,(freqs[i]+100)/100));const ang=(i/bins)*Math.PI*8,rad=1+(i/bins)*6;const x=Math.cos(ang)*rad,z=Math.sin(ang)*rad,y=v*3;const near=findNear(x,y,z,0.8);near.forEach(n=>{const d=Math.sqrt((n.pos[0]-x)**2+(n.pos[1]-y)**2+(n.pos[2]-z)**2);const inf=Math.max(0,1-d/0.8);const hue=i/bins;const rgb=hsl2rgb(hue,0.8,0.5+v*0.5);n.emissive=[rgb[0],rgb[1],rgb[2],inf*0.9];n.awareness=Math.max(n.awareness,inf*0.7);n.scale=[0.05,0.05+inf*0.2,0.05];});}ctx.close();}
function hsl2rgb(h,s,l){const a=s*Math.min(l,1-l);const f=n=>{const k=(n+h*12)%12;return l-a*Math.max(-1,Math.min(k-3,Math.min(9-k,1)));};return[f(0),f(8),f(4)];}

// ═══ UI HELPERS ═══
function status(msg){const el=document.getElementById('status-text');if(el)el.textContent=msg;}
function showPreview(file){const thumb=document.getElementById('preview-thumb');if(!thumb)return;const url=URL.createObjectURL(file);if(file.type.startsWith('image/'))thumb.innerHTML='<img src="'+url+'">';else if(file.type.startsWith('video/')){const v=document.createElement('video');v.src=url;v.muted=true;v.loop=true;v.autoplay=true;v.playsInline=true;v.style.cssText='width:100%;height:100%;object-fit:cover';thumb.innerHTML='';thumb.appendChild(v);}else{thumb.innerHTML='🎵 Audio loaded';}}
function updateStats(w,h){
  const active=nodes.filter(n=>n.awareness>0.001).length;
  setVal('stat-nodes',active);setVal('stat-type',mediaType);setVal('stat-res',w?w+'×'+h:'—');setVal('stat-tau',tau.toFixed(2));
  const bar=document.getElementById('stat-bar-nodes');if(bar)bar.style.width=Math.min(100,(active/nodes.length*100))+'%';
  document.getElementById('stat-fps')&&(document.getElementById('stat-fps').textContent=fps);
}
function setVal(id,v){const el=document.getElementById(id);if(el)el.textContent=v;}

// ═══ INIT ═══
function init(){
  scene=new THREE.Scene();scene.background=new THREE.Color(0x08090a);scene.fog=new THREE.Fog(0x08090a,5,30);
  camera=new THREE.PerspectiveCamera(65,window.innerWidth/window.innerHeight,0.01,50);camera.position.set(0,3,10);
  renderer=new THREE.WebGLRenderer({antialias:true,alpha:true});renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));renderer.setSize(window.innerWidth,window.innerHeight);document.body.appendChild(renderer.domElement);
  controls=new THREE.OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.dampingFactor=0.08;controls.target.set(0,0,0);controls.update();

  generateLattice(12,0.6);
  
  // File input
  document.getElementById('file-input').addEventListener('change',e=>{const f=e.target.files[0];if(f)handleFile(f);});
  const dz=document.getElementById('drop-zone');
  dz.addEventListener('dragover',e=>{e.preventDefault();dz.classList.add('drag-over');});
  dz.addEventListener('dragleave',()=>dz.classList.remove('drag-over'));
  dz.addEventListener('drop',async e=>{e.preventDefault();dz.classList.remove('drag-over');const f=e.dataTransfer.files[0];if(f)await handleFile(f);});
  dz.addEventListener('click',()=>document.getElementById('file-input').click());

  // Settings
  document.getElementById('lattice-size').addEventListener('change',function(){clearField();generateLattice(parseInt(this.value),CELL);updateDisplay();});
  document.getElementById('cell-size').addEventListener('change',function(){clearField();CELL=parseFloat(this.value);generateLattice(GRID,CELL);updateDisplay();});
  document.getElementById('depth-slider').addEventListener('input',function(){DEPTH=parseFloat(this.value);});
  document.getElementById('res-slider').addEventListener('input',function(){SAMPLE_RES=parseInt(this.value);setVal('res-val',SAMPLE_RES);});
  document.getElementById('btn-clear').addEventListener('click',()=>{clearField();mediaType='none';videoFile=null;document.getElementById('preview-thumb').innerHTML='No media loaded';status('Field cleared');});
  document.getElementById('btn-reset-cam').addEventListener('click',()=>{camera.position.set(0,3,10);controls.target.set(0,0,0);controls.update();});

  // Camera controls
  document.getElementById('fov-slider').addEventListener('input',function(){camera.fov=parseInt(this.value);camera.updateProjectionMatrix();document.getElementById('fov-val').textContent=this.value+'°';});
  document.getElementById('dist-slider').addEventListener('input',function(){controls.target.set(0,0,0);const d=parseFloat(this.value);camera.position.normalize().multiplyScalar(d);});
  document.getElementById('damp-slider').addEventListener('input',function(){controls.dampingFactor=parseFloat(this.value);});

  // Tau slider
  const tauSlider=document.getElementById('tau-slider');
  tauSlider.addEventListener('input',async()=>{tau=parseFloat(tauSlider.value);document.getElementById('tau-value').textContent=tau.toFixed(2);
    if(mediaType==='video'&&videoFile){try{clearField();const d=await sampleVideo(videoFile,tau*videoDur,SAMPLE_RES);projectImage(d);launchDepth(DEPTH);updateDisplay();status('Tau '+tau.toFixed(2)+' → '+(tau*videoDur).toFixed(1)+'s');updateStats(d.width,d.height);}catch(e){}}
  });

  window.addEventListener('resize',()=>{renderer.setSize(window.innerWidth,window.innerHeight);camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();});
  window.addEventListener('wheel',e=>{tau+=(e.deltaY>0?0.01:-0.01);tau=Math.max(0,Math.min(1,tau));tauSlider.value=tau;document.getElementById('tau-value').textContent=tau.toFixed(2);tauSlider.dispatchEvent(new Event('input'));},{passive:true});

  // Panel dragging
  document.querySelectorAll('.sif-panel-header').forEach(h=>{h.addEventListener('mousedown',e=>{const panel=h.parentElement;const ox=e.clientX-panel.offsetLeft,oy=e.clientY-panel.offsetTop;
    function mv(ev){panel.style.left=(ev.clientX-ox)+'px';panel.style.top=(ev.clientY-oy)+'px';panel.style.right='auto';}
    function up(){document.removeEventListener('mousemove',mv);document.removeEventListener('mouseup',up);}
    document.addEventListener('mousemove',mv);document.addEventListener('mouseup',up);});});

  animate();status('Ready — drop media');
}

// ═══ RENDER LOOP ═══
function animate(){
  requestAnimationFrame(animate);controls.update();
  const t=performance.now()*0.001;
  nodes.forEach(n=>{if(n.awareness>0.1)n.emissive[3]=Math.min(1,n.awareness*(1+Math.sin(t*3+n.phase*Math.PI*2)*0.08));});
  renderer.render(scene,camera);
  fpsFrames++;if(t-fpsLast>=1){fps=fpsFrames;fpsFrames=0;fpsLast=t;}
  if(fpsFrames%30===0)updateStats();
}

window.addEventListener('DOMContentLoaded',init);
