// Tetrahexel Playground v0.0.1 — "First Trembling"
// Diamond lattice with Gaussian splats. Image/Video/Audio → 4D light field.
// DEPENDS: Three.js CDN + OrbitControls

const GRID = 12, CELL = 0.6;
let nodes = [], pointCloud = null, currentMedia = 'none', videoFile = null, videoDur = 0;
let scene, camera, renderer, controls, tau = 0;
let dropZone, statusEl, tauSlider;

// ═══ DIAMOND LATTICE GENERATOR ═══
function generateLattice() {
  nodes = [];
  const fcc = [[0,0,0],[0.5,0.5,0],[0.5,0,0.5],[0,0.5,0.5]];
  const center = GRID * CELL / 2;
  let id = 0;
  for (let ix = 0; ix < GRID; ix++) {
    for (let iy = 0; iy < GRID; iy++) {
      for (let iz = 0; iz < GRID; iz++) {
        for (const b of fcc) {
          nodes.push(makeNode(id++, (ix+b[0])*CELL-center, (iy+b[1])*CELL-center, (iz+b[2])*CELL-center));
        }
        for (const b of fcc) {
          nodes.push(makeNode(id++, (ix+b[0]+0.25)*CELL-center, (iy+b[1]+0.25)*CELL-center, (iz+b[2]+0.25)*CELL-center));
        }
      }
    }
  }
  console.log('[Tetrahexel] ' + nodes.length + ' nodes generated');
}

function makeNode(id, x, y, z) {
  return { id, pos:[x,y,z], emissive:[0,0,0,0], receptive:0, conductive:0, phase:Math.random(), scale:[0.05,0.05,0.05], rot:[0,0,0,1], awareness:0 };
}

function findInRadius(cx, cy, cz, r) {
  return nodes.filter(n => { const d=Math.sqrt((n.pos[0]-cx)**2+(n.pos[1]-cy)**2+(n.pos[2]-cz)**2); return d <= r; });
}

function clearField() { nodes.forEach(n => { n.emissive=[0,0,0,0]; n.receptive=0; n.conductive=0; n.awareness=0; n.scale=[0.05,0.05,0.05]; }); }

function projectImage(imgData, targetY=0, spread=0.5) {
  const w=imgData.width, h=imgData.height, d=imgData.data;
  const halfGrid = GRID * CELL / 2;
  nodes.forEach(n => {
    const ix = Math.floor(((n.pos[0]+halfGrid)/(GRID*CELL))*w);
    const iz = Math.floor(((n.pos[2]+halfGrid)/(GRID*CELL))*h);
    if(ix<0||ix>=w||iz<0||iz>=h) return;
    const pi = (iz*w+ix)*4;
    const r=d[pi]/255, g=d[pi+1]/255, b=d[pi+2]/255, a=d[pi+3]/255;
    const yd = Math.abs(n.pos[1]-targetY);
    const p = Math.max(0, 1-yd/spread);
    if(p>0) { n.emissive=[r,g,b,a*p]; n.awareness=p*0.8; n.scale=[0.05,0.05+p*0.1,0.05]; }
  });
}

// ═══ THREE.JS DISPLAY ═══
function updateDisplay() {
  const active = nodes.filter(n => n.awareness > 0.001);
  if (active.length === 0) { if(pointCloud){scene.remove(pointCloud);pointCloud=null;} return; }
  const geo = new THREE.BufferGeometry();
  const pos = new Float32Array(active.length*3);
  const col = new Float32Array(active.length*3);
  active.forEach((n,i)=>{ pos[i*3]=n.pos[0];pos[i*3+1]=n.pos[1];pos[i*3+2]=n.pos[2]; col[i*3]=n.emissive[0];col[i*3+1]=n.emissive[1];col[i*3+2]=n.emissive[2]; });
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3));
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));
  if(pointCloud) scene.remove(pointCloud);
  pointCloud = new THREE.Points(geo, new THREE.PointsMaterial({size:0.15,vertexColors:true,blending:THREE.AdditiveBlending,depthWrite:false,transparent:true,opacity:0.85}));
  scene.add(pointCloud);
}

// ═══ MEDIA HANDLERS ═══
async function handleFile(file) {
  clearField(); updateDisplay(); const t = file.type;
  try {
    if(t.startsWith('image/')) { statusEl.textContent='Processing image...'; const d=await sampleImage(file); projectImage(d); launchDepth(); currentMedia='image'; statusEl.textContent='Image projected ✦'; }
    else if(t.startsWith('video/')) { statusEl.textContent='Processing video...'; videoFile=file; const d=await sampleVideo(file,0); projectImage(d); launchDepth(); videoDur=await getDuration(file); currentMedia='video'; statusEl.textContent='Video '+videoDur.toFixed(1)+'s — scroll Tau ✦'; }
    else if(t.startsWith('audio/')) { statusEl.textContent='Analyzing audio...'; await sampleAudio(file); currentMedia='audio'; statusEl.textContent='Audio spiral ✦'; }
    updateDisplay();
  } catch(e) { console.error(e); statusEl.textContent='Error — try another file'; }
}

function launchDepth() {
  nodes.forEach(n => { if(n.awareness>0.1){const br=(n.emissive[0]+n.emissive[1]+n.emissive[2])/3; n.pos[1]+=br*2;} });
}

function sampleImage(file) {
  return new Promise((ok,err) => {
    const img=new Image(); img.onload=()=>{
      const c=document.createElement('canvas'); const s=Math.min(256/img.width,256/img.height,1);
      c.width=Math.floor(img.width*s);c.height=Math.floor(img.height*s);
      c.getContext('2d').drawImage(img,0,0,c.width,c.height); ok(c.getContext('2d').getImageData(0,0,c.width,c.height));
      URL.revokeObjectURL(img.src);
    }; img.onerror=err; img.src=URL.createObjectURL(file);
  });
}

function sampleVideo(file, t) {
  return new Promise((ok,err) => {
    const v=document.createElement('video'); v.src=URL.createObjectURL(file);
    v.onloadeddata=()=>{v.currentTime=t;};
    v.onseeked=()=>{const c=document.createElement('canvas');const s=Math.min(256/v.videoWidth,256/v.videoHeight,1);c.width=Math.floor(v.videoWidth*s);c.height=Math.floor(v.videoHeight*s);c.getContext('2d').drawImage(v,0,0,c.width,c.height);ok(c.getContext('2d').getImageData(0,0,c.width,c.height));URL.revokeObjectURL(v.src);};
    v.onerror=err; v.load();
  });
}

function getDuration(file) { return new Promise(ok => { const v=document.createElement('video');v.src=URL.createObjectURL(file);v.onloadedmetadata=()=>{ok(v.duration);URL.revokeObjectURL(v.src);}; }); }

async function sampleAudio(file) {
  const ctx=new(window.AudioContext||window.webkitAudioContext)();
  const buf=await file.arrayBuffer(); const audio=await ctx.decodeAudioData(buf);
  const data=audio.getChannelData(0); const fft=2048; const bins=Math.min(128,fft/2);
  const freqs=new Float32Array(fft/2);
  const offline=new OfflineAudioContext(audio.numberOfChannels,audio.length,audio.sampleRate);
  const src=offline.createBufferSource(); src.buffer=audio;
  const ana=offline.createAnalyser(); ana.fftSize=fft; src.connect(ana); ana.connect(offline.destination); src.start(0);
  await offline.startRendering(); ana.getFloatFrequencyData(freqs);
  for(let i=0;i<bins;i++){
    const v=Math.max(0,Math.min(1,(freqs[i]+100)/100));
    const ang=(i/bins)*Math.PI*8, rad=1+(i/bins)*6;
    const x=Math.cos(ang)*rad, z=Math.sin(ang)*rad, y=v*3;
    const near=findInRadius(x,y,z,0.8);
    near.forEach(n=>{const d=Math.sqrt((n.pos[0]-x)**2+(n.pos[1]-y)**2+(n.pos[2]-z)**2);const inf=Math.max(0,1-d/0.8);const hue=i/bins;const rgb=hsl2rgb(hue,0.8,0.5+v*0.5);n.emissive=[rgb[0],rgb[1],rgb[2],inf*0.9];n.awareness=Math.max(n.awareness,inf*0.7);n.scale=[0.05,0.05+inf*0.2,0.05];});
  }
  ctx.close();
}

function hsl2rgb(h,s,l){const a=s*Math.min(l,1-l);const f=n=>{const k=(n+h*12)%12;return l-a*Math.max(-1,Math.min(k-3,Math.min(9-k,1)));};return[f(0),f(8),f(4)];}

// ═══ INIT ═══
function init() {
  scene = new THREE.Scene(); scene.background = new THREE.Color(0x000011); scene.fog = new THREE.Fog(0x000011, 5, 30);
  camera = new THREE.PerspectiveCamera(65, 1, 0.01, 50); camera.position.set(0, 3, 10); camera.lookAt(0,0,0);
  renderer = new THREE.WebGLRenderer({antialias:true,alpha:true}); renderer.setPixelRatio(Math.min(window.devicePixelRatio,2)); renderer.setSize(window.innerWidth,window.innerHeight); document.body.appendChild(renderer.domElement);
  controls = new THREE.OrbitControls(camera, renderer.domElement); controls.enableDamping=true; controls.dampingFactor=0.08; controls.target.set(0,0,0);

  generateLattice();
  dropZone = document.getElementById('drop-zone');
  statusEl = document.getElementById('status');
  tauSlider = document.getElementById('tau-slider');

  dropZone.addEventListener('dragover',e=>{e.preventDefault();dropZone.classList.add('drag-over');});
  dropZone.addEventListener('dragleave',()=>dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop',async e=>{e.preventDefault();dropZone.classList.remove('drag-over');const f=e.dataTransfer.files[0];if(f)await handleFile(f);});

  tauSlider.addEventListener('input', async () => {
    tau = parseFloat(tauSlider.value);
    if(currentMedia==='video'&&videoFile){
      const t=tau*videoDur;
      try{clearField();const d=await sampleVideo(videoFile,t);projectImage(d);launchDepth();updateDisplay();statusEl.textContent='Tau '+tau.toFixed(2)+' → '+t.toFixed(1)+'s ✦';}catch(e){}
    }
  });

  window.addEventListener('resize',()=>{renderer.setSize(window.innerWidth,window.innerHeight);camera.aspect=window.innerWidth/window.innerHeight;camera.updateProjectionMatrix();});
  statusEl.textContent = 'Drop media onto the field ✦';
  animate();
}

function animate() {
  requestAnimationFrame(animate);
  controls.update();
  const t=performance.now()*0.001;
  nodes.forEach(n=>{if(n.awareness>0.1){n.emissive[3]=Math.min(1,n.awareness*(1+Math.sin(t*3+n.phase*Math.PI*2)*0.1));}});
  renderer.render(scene, camera);
}

window.addEventListener('DOMContentLoaded', init);
