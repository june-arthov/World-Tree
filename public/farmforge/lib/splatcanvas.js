// 🖊 splatcanvas.js — the Dreamfield paint engine, ENCAPSULATED. A Corel-Painter-class brush studio
// on gaussian splats, mountable on ANY Three.js scene (r128→r180) because THREE is *injected*.
//
//   import { SplatCanvas } from '/farmforge/lib/splatcanvas.js';
//   const c = new SplatCanvas(THREE, { maxSplats: 200000 });
//   scene.add(c.object3d);
//   c.update(t);                                   // per frame
//   c.paintFromPointer(e, camera, depth);          // on a stroke (pen/VR pressure + tilt read from e)
//   await c.loadTip(fileOrUrl);                     // load a PNG as a brush tip → index
//
// FEATURES: pen/VR pressure + tilt + velocity dynamics · anisotropic "hair" splats · 4D tau ·
// PNG image-tip brushes (mask + image-color) · image hose/nozzle · paper grain (natural media) ·
// bristle brushes · smudge/blender · directional angular flow (follow + look-ahead) · steady-stroke.

export class SplatCanvas {
  constructor(THREE, opts = {}) {
    this.T = THREE;
    this.max = opts.maxSplats || 200000;
    this.n = 0;
    this.tipGrid = 4;                 // 4×4 = up to 16 brush tips in the atlas
    this._tipCount = 0;
    this.brush = {
      tool: 'splat', size: 0.45, op: 0.85, flow: 0.7, scat: 0, stretch: 1, tau: 0.5, spacing: 0.4,
      color: new THREE.Color(opts.color || '#7fd0ff'), rainbow: opts.rainbow !== false,
      tip: -1, stampColor: 'mask',    // -1 = gaussian; stampColor: 'mask' (tint by color) | 'image' (deposit PNG color)
      bristles: 1, spread: 0.6,       // bristle brush
      follow: 0.6, lookahead: 0.3, steady: 0,   // directional flow + stabilizer
      grain: 0, smudgeStrength: 0.5,
      rec4d: false, frames: 16, timeScale: 0.5,   // 4D record: a stroke laid across time (in-between frames)
    };
    this.dyn = { prSize: true, prOp: true, prScat: false, tiltStretch: true };
    this._hue = 0; this._lastAngle = 0; this._flowAngle = 0; this._lastC = null;
    this._anchor = null; this._lastAnchor = null; this._strokeLen = 0; this._smudgeColor = null;
    this._buildTip(); this._buildPaper(); this._build();
  }

  get object3d() { return this.mesh; }

  // ── brush-tip atlas (loaded PNGs) ──────────────────────────────────────────
  _buildTip() {
    const cell = 256, side = cell * this.tipGrid;
    const cv = document.createElement('canvas'); cv.width = cv.height = side;
    this.tipCanvas = cv; this.tipCtx = cv.getContext('2d');
    this.tipTex = new this.T.CanvasTexture(cv); this.tipTex.flipY = false;
  }
  _loadImage(src) {
    return new Promise((res, rej) => {
      const img = new Image(); img.crossOrigin = 'anonymous';
      const url = (src instanceof Blob) ? URL.createObjectURL(src) : src;
      img.onload = () => { res(img); if (src instanceof Blob) URL.revokeObjectURL(url); };
      img.onerror = rej; img.src = url;
    });
  }
  async loadTip(src) {
    const img = await this._loadImage(src);
    const g = this.tipGrid, cs = this.tipCanvas.width / g;
    if (this._tipCount >= g * g) this._tipCount = g * g - 1;       // ring: overwrite last
    const cell = this._tipCount++;
    const cx = (cell % g) * cs, cy = Math.floor(cell / g) * cs;
    this.tipCtx.clearRect(cx, cy, cs, cs);
    // contain the image in the cell, centered
    const s = Math.min(cs / img.width, cs / img.height);
    const w = img.width * s, h = img.height * s;
    this.tipCtx.drawImage(img, cx + (cs - w) / 2, cy + (cs - h) / 2, w, h);
    this.tipTex.needsUpdate = true;
    this.brush.tip = cell;
    return cell;
  }
  get tipCount() { return this._tipCount; }

  // ── paper grain (natural media tooth) ──────────────────────────────────────
  _buildPaper(src) {
    const T = this.T, N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N;
    const x = cv.getContext('2d'), im = x.createImageData(N, N);
    for (let i = 0; i < N * N; i++) { const v = 150 + Math.floor(Math.random() * 105); im.data[i*4]=im.data[i*4+1]=im.data[i*4+2]=v; im.data[i*4+3]=255; }
    x.putImageData(im, 0, 0);
    this.paperCanvas = cv;
    this.paperTex = new T.CanvasTexture(cv);
    this.paperTex.wrapS = this.paperTex.wrapT = T.RepeatWrapping;
  }
  async loadPaper(src) { const img = await this._loadImage(src); const x = this.paperCanvas.getContext('2d');
    x.drawImage(img, 0, 0, this.paperCanvas.width, this.paperCanvas.height); this.paperTex.needsUpdate = true; }

  // ── the instanced anisotropic splat mesh ───────────────────────────────────
  _build() {
    const T = this.T, MAX = this.max;
    const quad = new T.PlaneGeometry(1, 1);
    const ig = new T.InstancedBufferGeometry();
    ig.index = quad.index; ig.attributes.position = quad.attributes.position; ig.attributes.uv = quad.attributes.uv;
    this.aOff = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.aCol = new T.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    this.aSA  = new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);   // size, alpha
    this.aTau = new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);   // t0, sigma
    this.aStr = new T.InstancedBufferAttribute(new Float32Array(MAX * 2), 2);   // aspect, angle
    this.aTip = new T.InstancedBufferAttribute(new Float32Array(MAX * 1), 1);   // -1 gaussian · >=0 tip(image) · <=-2 tip(mask)
    ig.setAttribute('iOffset', this.aOff); ig.setAttribute('iColor', this.aCol);
    ig.setAttribute('iSA', this.aSA); ig.setAttribute('iTau', this.aTau); ig.setAttribute('iStr', this.aStr); ig.setAttribute('iTip', this.aTip);
    this.ig = ig; ig.instanceCount = 0;
    this.smat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 }, uTau: { value: 0.5 }, uHue: { value: 0 }, uGlow: { value: 1.3 }, uOnion: { value: 0 }, uAudio: { value: 0 },
        uMedium: { value: 0.25 }, uMetal: { value: 0 }, uIri: { value: 0 }, uStretch: { value: 0 }, uMetalView: { value: 0 },   // 4D DARKROOM
        uTipAtlas: { value: this.tipTex }, uTipGrid: { value: this.tipGrid },
        uPaper: { value: this.paperTex }, uGrain: { value: 0 }, uPaperScale: { value: 3 }, uRes: { value: new T.Vector2(1, 1) },
      },
      vertexShader: `
        attribute vec3 iOffset; attribute vec3 iColor; attribute vec2 iSA; attribute vec2 iTau; attribute vec2 iStr; attribute float iTip;
        varying vec3 vC; varying float vA; varying vec2 vUv; varying float vTip; varying float vIri;
        uniform float uTime; uniform float uTau; uniform float uOnion; uniform float uStretch; uniform float uMedium; uniform float uAudio;
        void main(){
          vC=iColor; vUv=uv; vTip=iTip;
          // iridescence: per-splat hashed 'wing' normal; phase = view angle against it
          vec3 h=fract(sin(vec3(dot(iOffset,vec3(127.1,311.7,74.7)),dot(iOffset,vec3(269.5,183.3,246.1)),dot(iOffset,vec3(113.5,271.9,124.6))))*43758.5)-0.5;
          float hl=length(h); vec3 wing=hl>0.05?h/hl:vec3(0.577);
          vec3 dCam=cameraPosition-iOffset; float dl=length(dCam);
          vIri=dl>0.001?clamp(abs(dot(dCam/dl,wing)),0.0,1.0):0.5;
          // TIME-STRETCH: tau varies across space
          float tLocal=fract(uTau+iOffset.x*uStretch*0.08+1.0);
          float dt=abs(tLocal-iTau.x); dt=min(dt,1.0-dt);
          float tg=exp(-(dt*dt)/max(iTau.y*iTau.y,1e-6));
          tg=mix(tg,max(tg,0.14),uOnion);
          if(tg<0.02){ gl_Position=vec4(2.0,2.0,2.0,1.0); vA=0.0; return; }
          float breathe=1.0+0.10*sin(uTime*1.6+iOffset.x*3.1);
          float swell=mix(0.85,2.6,uMedium);                     // MEDIUM: particulate -> oilcloud (dabs swell)
          vA=iSA.y*tg;
          vec4 mv=modelViewMatrix*vec4(iOffset,1.0);
          vec2 q=uv-0.5;
          float ca=cos(iStr.y), sa=sin(iStr.y);
          vec2 rq=vec2(q.x*ca-q.y*sa, q.x*sa+q.y*ca); rq.x*=max(iStr.x,0.05);
          mv.xy += rq*iSA.x*breathe*swell*(1.0+uAudio*0.35);    // audio-reactive: pulse to sound
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA; varying vec2 vUv; varying float vTip; varying float vIri;
        uniform float uHue; uniform float uGlow; uniform float uMedium; uniform float uMetal; uniform float uIri; uniform float uMetalView; uniform float uAudio;
        uniform sampler2D uTipAtlas; uniform float uTipGrid;
        uniform sampler2D uPaper; uniform float uGrain; uniform float uPaperScale; uniform vec2 uRes;
        vec3 hs(vec3 c,float h){ float a=h*6.28318,co=cos(a),si=sin(a);
          mat3 m=mat3(.299,.587,.114,.299,.587,.114,.299,.587,.114)+co*mat3(.701,-.587,-.114,-.299,.413,-.114,-.3,-.588,.886)+si*mat3(.168,.33,-.497,-.328,.035,.292,1.25,-1.05,-.203);
          return clamp(m*c,0.0,2.0); }
        vec4 tipSample(float idx, vec2 uv){
          float g=uTipGrid; float col=mod(idx,g); float row=floor(idx/g);
          vec2 tuv=(vec2(col,row)+clamp(uv,0.0,1.0))/g;
          return texture2D(uTipAtlas,tuv);
        }
        void main(){
          vec2 d=vUv-0.5; float rr=length(d)*2.0; float r2=rr*rr;
          float mask; vec3 col;
          if(vTip < -1.5){ vec4 t=tipSample(-vTip-2.0, vUv); mask=t.a; col=vC; }         // tip as MASK
          else if(vTip >= 0.0){ vec4 t=tipSample(vTip, vUv); mask=t.a; col=t.rgb; }       // tip as IMAGE
          else {                                                                          // procedural gaussian
            if(rr>=1.0) discard;
            float k=mix(9.0,3.0,uMedium);                                                 // MEDIUM: sharp -> soft oil
            float win=1.0-smoothstep(0.55,1.0,rr);
            mask=exp(-k*r2)*win; col=vC;
            float glint=mix(1.0, pow(vIri,6.0)*2.4, uMetalView);                          // camera-perspective: metal catches light at angles
            float rim=uMetal*smoothstep(0.18,0.30,r2)*smoothstep(0.62,0.34,r2)*glint;      // METALLIC rim (view-dependent)
            col+=rim*vec3(1.1,1.05,0.95);
          }
          if(mask<0.01) discard;
          if(uHue>0.001) col=hs(col,uHue);                                                // HUE DRIFT
          if(uIri>0.001){ vec3 film=0.5+0.5*cos(6.28318*(vIri*2.6+vec3(0.0,0.333,0.667))); col=mix(col,(col*0.4+vec3(0.12))*film*2.2,uIri); } // IRIDESCENCE
          float grain=mix(1.0, texture2D(uPaper,(gl_FragCoord.xy/uRes)*uPaperScale).r, uGrain);   // paper GRAIN
          float temper=mix(1.0,0.4,uMedium);
          float a=mask*vA*uGlow*grain*temper*(1.0+uAudio*1.1);   // audio-reactive brightness
          gl_FragColor=vec4(col*clamp(a,0.0,1.8), min(a,1.0));
        }`
    });
    this.mesh = new T.Mesh(ig, this.smat); this.mesh.frustumCulled = false;
  }

  // ── config ──────────────────────────────────────────────────────────────────
  setTool(t) { this.brush.tool = t; return this; }
  setColor(hex) { this.brush.color.set(hex); this.brush.rainbow = false; return this; }
  setBrush(p) { Object.assign(this.brush, p); return this; }
  setTau(v) { this.brush.tau = v; this.smat.uniforms.uTau.value = v; return this; }
  setGlow(v) { this.smat.uniforms.uGlow.value = v; return this; }
  setGrain(v) { this.brush.grain = v; this.smat.uniforms.uGrain.value = v; return this; }
  setOnion(on) { this.smat.uniforms.uOnion.value = on ? 1 : 0; return this; }
  setResolution(w, h) { this.smat.uniforms.uRes.value.set(w, h); return this; }
  // 🎨 4D DARKROOM
  setHue(v) { this.smat.uniforms.uHue.value = v; return this; }
  setMedium(v) { this.smat.uniforms.uMedium.value = v; return this; }       // particulate ⟷ oilcloud
  setMetal(v) { this.smat.uniforms.uMetal.value = v; return this; }
  setIri(v) { this.smat.uniforms.uIri.value = v; return this; }
  setStretch4D(v) { this.smat.uniforms.uStretch.value = v; return this; }   // time-stretch (tau across space)
  setMetalView(v) { this.smat.uniforms.uMetalView.value = v; return this; } // camera-perspective metallic
  setAudio(v) { this.smat.uniforms.uAudio.value = v; return this; }         // audio-reactive pulse (0..1)
  setBlend(mode) {                                                          // LIGHT · SCREEN · VEIL · SMOKE
    const T = this.T, m = this.smat;
    if (mode === 'screen') { m.blending = T.CustomBlending; m.blendEquation = T.AddEquation; m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcColorFactor; }
    else if (mode === 'veil') { m.blending = T.CustomBlending; m.blendEquation = T.AddEquation; m.blendSrc = T.OneFactor; m.blendDst = T.OneMinusSrcAlphaFactor; }
    else if (mode === 'smoke') { m.blending = T.MultiplyBlending; }
    else { m.blending = T.AdditiveBlending; }                               // LIGHT (default)
    m.needsUpdate = true; return this;
  }
  // ✨ densify — weave child splats between neighbouring chain-pairs (blend pos/colour/size/tau)
  densify() {
    const n = this.n, budget = Math.min(n, this.max - n); let born = 0;
    const O = this.aOff.array, C = this.aCol.array, SA = this.aSA.array, TA = this.aTau.array, ST = this.aStr.array, TP = this.aTip.array;
    for (let i = 0; i < budget; i++) {
      const a = (Math.random() * n) | 0; if (SA[a * 2 + 1] <= 0.02) continue;
      const j = Math.min(n - 1, a + 1 + ((Math.random() * 6) | 0)); if (SA[j * 2 + 1] <= 0.02) continue;
      const t = 0.3 + Math.random() * 0.4, u = 1 - t;
      this.pushSplat(
        O[a*3]*u + O[j*3]*t + (Math.random()-0.5)*0.05, O[a*3+1]*u + O[j*3+1]*t + (Math.random()-0.5)*0.05, O[a*3+2]*u + O[j*3+2]*t + (Math.random()-0.5)*0.05,
        C[a*3]*u + C[j*3]*t, C[a*3+1]*u + C[j*3+1]*t, C[a*3+2]*u + C[j*3+2]*t,
        (SA[a*2] + SA[j*2]) * 0.42, (SA[a*2+1] + SA[j*2+1]) * 0.5,
        TA[a*2]*u + TA[j*2]*t, ST[a*2], ST[a*2+1], TP[a]);
      born++; if (this.n >= this.max) break;
    }
    return born;
  }

  // 🧊 CONVERT — turn a 3D mesh into gaussian splats (the good idea from the copilot scaffold, done right:
  // AREA-WEIGHTED surface sampling + barycentric vertex colour, not sparse vertex-only).
  //   opts: { count, size, matrix (world transform), color (hex; else vertex-colour or height-hue) }
  splatifyGeometry(geo, opts = {}) {
    const T = this.T, pos = geo.attributes && geo.attributes.position; if (!pos) return 0;
    const colAttr = geo.attributes.color, uvAttr = geo.attributes.uv, idx = geo.index;
    const count = opts.count || 15000, size = opts.size || 0.05, tex = opts.tex || null, em = 1 + (opts.emissive || 0);
    const base = opts.color ? new T.Color(opts.color) : null, mat = opts.matrix || null;
    const triCount = idx ? (idx.count / 3) | 0 : (pos.count / 3) | 0;
    if (triCount < 1) return 0;
    const gi = (t, k) => idx ? idx.getX(t * 3 + k) : t * 3 + k;
    const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3(), ab = new T.Vector3(), ac = new T.Vector3(), cr = new T.Vector3();
    const cum = new Float32Array(triCount); let total = 0;
    for (let t = 0; t < triCount; t++) {
      vA.fromBufferAttribute(pos, gi(t, 0)); vB.fromBufferAttribute(pos, gi(t, 1)); vC.fromBufferAttribute(pos, gi(t, 2));
      ab.subVectors(vB, vA); ac.subVectors(vC, vA); cr.crossVectors(ab, ac);
      total += cr.length() * 0.5; cum[t] = total;
    }
    if (total <= 0) return 0;
    const p = new T.Vector3(), c = new T.Color(); let born = 0;
    for (let s = 0; s < count && this.n < this.max; s++) {
      const r = Math.random() * total; let lo = 0, hi = triCount - 1;   // pick triangle ∝ area
      while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; }
      const i0 = gi(lo, 0), i1 = gi(lo, 1), i2 = gi(lo, 2);
      vA.fromBufferAttribute(pos, i0); vB.fromBufferAttribute(pos, i1); vC.fromBufferAttribute(pos, i2);
      let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w = 1 - u - v;
      p.set(vA.x*w + vB.x*u + vC.x*v, vA.y*w + vB.y*u + vC.y*v, vA.z*w + vB.z*u + vC.z*v);
      if (mat) p.applyMatrix4(mat);
      let got = false;
      if (tex && uvAttr) {                                   // sample the TEXTURE MAP at the barycentric UV
        const bu = uvAttr.getX(i0)*w + uvAttr.getX(i1)*u + uvAttr.getX(i2)*v;
        const bv = uvAttr.getY(i0)*w + uvAttr.getY(i1)*u + uvAttr.getY(i2)*v;
        const fu = bu - Math.floor(bu), fv = bv - Math.floor(bv);
        const tx = Math.min(tex.w-1, Math.max(0, (fu*tex.w)|0)), ty = Math.min(tex.h-1, Math.max(0, ((1-fv)*tex.h)|0));
        const ti = (ty*tex.w + tx)*4; c.setRGB(tex.data[ti]/255, tex.data[ti+1]/255, tex.data[ti+2]/255); got = true;
      }
      if (!got) { if (base) c.copy(base);
        else if (colAttr) c.setRGB(colAttr.getX(i0)*w + colAttr.getX(i1)*u + colAttr.getX(i2)*v, colAttr.getY(i0)*w + colAttr.getY(i1)*u + colAttr.getY(i2)*v, colAttr.getZ(i0)*w + colAttr.getZ(i1)*u + colAttr.getZ(i2)*v);
        else c.setHSL((p.y * 0.12 + 0.55) % 1, 0.45, 0.6); }
      this.pushSplat(p.x, p.y, p.z, Math.min(1.5, c.r*em), Math.min(1.5, c.g*em), Math.min(1.5, c.b*em), size, 0.9, this.brush.tau, 1, 0, -1);
      born++;
    }
    return born;
  }

  _color() {
    if (this.brush.rainbow) { this._hue = (this._hue + 0.008) % 1; const c = new this.T.Color(); c.setHSL(this._hue, 0.7, 0.6); return c; }
    return this.brush.color.clone();
  }
  // which tip code to write for the current brush (see aTip encoding)
  _tipCode() {
    const b = this.brush;
    if (b.tool === 'hose' && this._tipCount > 0) return Math.floor(Math.random() * this._tipCount);     // random tip, image color
    if (b.tip != null && b.tip >= 0 && this._tipCount > 0) return b.stampColor === 'image' ? b.tip : -(b.tip + 2);
    return -1;
  }

  // ── raw splat write ──────────────────────────────────────────────────────────
  pushSplat(x, y, z, r, g, b, size, alpha, tau, aspect, angle, tip) {
    if (this.n >= this.max) return; const k = this.n++;
    this.aOff.array[k*3]=x; this.aOff.array[k*3+1]=y; this.aOff.array[k*3+2]=z;
    this.aCol.array[k*3]=r; this.aCol.array[k*3+1]=g; this.aCol.array[k*3+2]=b;
    this.aSA.array[k*2]=size; this.aSA.array[k*2+1]=alpha;
    this.aTau.array[k*2]=tau; this.aTau.array[k*2+1]=0.06;
    this.aStr.array[k*2]=aspect||1; this.aStr.array[k*2+1]=angle||0;
    this.aTip.array[k]=(tip==null?-1:tip);
    this.ig.instanceCount = this.n;
    this.aOff.needsUpdate=this.aCol.needsUpdate=this.aSA.needsUpdate=this.aTau.needsUpdate=this.aStr.needsUpdate=this.aTip.needsUpdate=true;
  }

  // ── smudge / blender (Photoshop-style): pick up colour and DRAG it along the stroke ──────
  _smudge(point, radius, strength) {
    const R2 = radius * radius, A = this.aOff.array, C = this.aCol.array, SA = this.aSA.array;
    const N = this.n, stride = N > 40000 ? Math.ceil(N / 40000) : 1;   // bound the scan
    let sr = 0, sg = 0, sb = 0, cnt = 0; const near = [];
    for (let k = 0; k < N; k += stride) { if (SA[k*2+1] <= 0.02) continue;
      const dx = A[k*3]-point.x, dy = A[k*3+1]-point.y, dz = A[k*3+2]-point.z; const d2 = dx*dx+dy*dy+dz*dz;
      if (d2 < R2) { sr += C[k*3]; sg += C[k*3+1]; sb += C[k*3+2]; cnt++; near.push(k); } }
    if (cnt < 1) return; const lr = sr/cnt, lg = sg/cnt, lb = sb/cnt;    // local mean under the brush
    if (this._smudgeColor == null) { this._smudgeColor = [lr, lg, lb]; return; }  // pick up on first touch
    const s = strength, car = this._smudgeColor;
    for (const k of near) { C[k*3] += (car[0]-C[k*3])*s; C[k*3+1] += (car[1]-C[k*3+1])*s; C[k*3+2] += (car[2]-C[k*3+2])*s; }  // drag carried colour forward
    car[0] += (lr-car[0])*s*0.5; car[1] += (lg-car[1])*s*0.5; car[2] += (lb-car[2])*s*0.5;   // finger picks up as it moves
    this.aCol.needsUpdate = true;
  }

  // ── paint a dab (or bristle fan / smudge) at a WORLD point ───────────────────
  paint(point, input = {}) {
    const b = this.brush, d = this.dyn, T = this.T;
    let pr = (input.pressure != null && input.pressure > 0) ? input.pressure : 0.5;
    const tilt = Math.min(1, Math.hypot(input.tiltX || 0, input.tiltY || 0) / 55);
    const angle = (input.angle != null) ? input.angle : this._lastAngle; this._lastAngle = angle;
    const aspect = b.stretch * (d.tiltStretch ? (1 + tilt * 3) : 1);
    const size = b.size * (d.prSize ? (0.25 + pr) : 1);
    const alpha = b.op * (d.prOp ? (0.3 + pr * 0.7) : 1) * b.flow;
    const scat = b.scat * (d.prScat ? (0.3 + pr) : 1);

    if (b.tool === 'smudge') { this._smudge(point, size * 2.2, b.smudgeStrength * (0.4 + pr)); return; }

    // 4D record: the dabs of a stroke march through time so scrubbing the timeline replays the stroke
    let dtau = b.tau;
    if (b.rec4d) { const raw = (this._strokeLen * (b.timeScale || 0.5)) % 1; dtau = b.frames > 1 ? Math.floor(raw * b.frames) / b.frames : raw; }
    const dabs = input.dabs || (b.tool === 'spray' || b.tool === 'hose' ? 4 : 1);
    const bristles = Math.max(1, Math.round(b.bristles));
    // perpendicular (in world XY) to the flow tangent, for bristle spread
    const px = Math.cos(angle + Math.PI / 2), py = Math.sin(angle + Math.PI / 2);
    for (let di = 0; di < dabs; di++) {
      for (let bi = 0; bi < bristles; bi++) {
        const bt = bristles > 1 ? (bi / (bristles - 1) - 0.5) : 0;
        const boff = bt * b.spread * size;
        const jx = (Math.random()-0.5)*scat, jy = (Math.random()-0.5)*scat, jz = (Math.random()-0.5)*scat;
        // hose/nozzle & bristle jitter
        const hose = b.tool === 'hose';
        const jAng = hose ? (Math.random()-0.5)*6.283 : angle + (bristles>1 ? (Math.random()-0.5)*0.3 : 0);
        const jSize = hose ? size*(0.6+Math.random()*0.8) : size*(0.7+Math.random()*0.3);
        const col = this._color(); if (bristles>1) { const hsl={h:0,s:0,l:0}; col.getHSL(hsl); col.setHSL((hsl.h+(Math.random()-0.5)*0.05+1)%1, hsl.s, Math.min(1,hsl.l*(0.85+Math.random()*0.3))); }
        this.pushSplat(point.x + px*boff + jx, point.y + py*boff + jy, point.z + jz,
          col.r, col.g, col.b, jSize, alpha, dtau, aspect, jAng, this._tipCode());
      }
    }
  }

  // ── paint straight from a PointerEvent — STEADY-STROKE anchor + DIRECTIONAL FLOW angle ──
  paintFromPointer(e, camera, depth) {
    const T = this.T; this._ray = this._ray || new T.Raycaster(); this._ndc = this._ndc || new T.Vector2();
    // steady stroke: a pulled-string anchor that trails the cursor
    if (!this._anchor) this._anchor = { x: e.clientX, y: e.clientY };
    const rope = (this.brush.steady || 0) * 90;                 // px of lag
    let ax = this._anchor.x, ay = this._anchor.y;
    const dx = e.clientX - ax, dy = e.clientY - ay, dist = Math.hypot(dx, dy);
    if (dist > rope) { const m = (dist - rope) / Math.max(dist, 1e-3); ax += dx * m; ay += dy * m; }
    this._anchor = { x: ax, y: ay };
    // world point from the anchor
    this._ndc.x = (ax / innerWidth) * 2 - 1; this._ndc.y = -(ay / innerHeight) * 2 + 1;
    this._ray.setFromCamera(this._ndc, camera);
    const pt = this._ray.ray.at(depth != null ? depth : 8, new T.Vector3());
    // directional flow: smoothed tangent (follow) + look-ahead anticipation
    let ang = this._flowAngle;
    if (this._lastAnchor) {
      const vx = ax - this._lastAnchor.x, vy = -(ay - this._lastAnchor.y);
      if (Math.hypot(vx, vy) > 0.6) {
        const raw = Math.atan2(vy, vx), fl = this.brush.follow != null ? this.brush.follow : 0.6;
        const cx = Math.cos(this._flowAngle) * (1 - fl) + Math.cos(raw) * fl;
        const cy = Math.sin(this._flowAngle) * (1 - fl) + Math.sin(raw) * fl;
        let sm = Math.atan2(cy, cx);
        let dA = sm - this._flowAngle; while (dA > Math.PI) dA -= 6.283; while (dA < -Math.PI) dA += 6.283;
        ang = sm + dA * (this.brush.lookahead || 0);           // look-ahead: extrapolate the turn
        this._flowAngle = sm;
      }
    }
    this._lastAnchor = { x: ax, y: ay };
    const input = { pressure: e.pressure, tiltX: e.tiltX, tiltY: e.tiltY, angle: ang };
    // interpolate dabs ALONG the segment (Corel spacing) so fast strokes stay continuous
    if (this._lastPaintPt && this.brush.tool !== 'smudge') {
      const from = this._lastPaintPt, dist = from.distanceTo(pt);
      const step = Math.max(0.02, this.brush.size * (this.brush.spacing || 0.4));
      const steps = Math.min(96, Math.max(1, Math.floor(dist / step)));
      for (let i = 1; i <= steps; i++) { this._strokeLen += step; this.paint(from.clone().lerp(pt, i / steps), input); }
    } else { this.paint(pt, input); }
    this._lastPaintPt = pt.clone();
    return pt;
  }
  strokeEnd() { this._anchor = null; this._lastAnchor = null; this._lastPaintPt = null; this._strokeLen = 0; this._smudgeColor = null; }   // pointerup: reset rope + stroke + smudge

  // ── straightedge: lay dabs along a straight world line from → to ──
  paintLine(from, to, input = {}) {
    const dist = from.distanceTo(to), step = Math.max(0.02, this.brush.size * (this.brush.spacing || 0.4));
    const steps = Math.min(500, Math.max(1, Math.floor(dist / step)));
    this._strokeLen = 0;
    for (let i = 0; i <= steps; i++) { this._strokeLen += step; this.paint(from.clone().lerp(to, i / steps), input); }
    this.strokeEnd();
  }

  // ── dropper / eyedropper: colour of the nearest splat to a world point (null if none in radius) ──
  sampleColorAt(point, radius = 0.5) {
    const R2 = radius * radius, A = this.aOff.array, C = this.aCol.array, SA = this.aSA.array;
    let best = -1, bd = R2;
    for (let k = 0; k < this.n; k++) { if (SA[k*2+1] <= 0.02) continue;
      const dx = A[k*3]-point.x, dy = A[k*3+1]-point.y, dz = A[k*3+2]-point.z; const d2 = dx*dx+dy*dy+dz*dz;
      if (d2 < bd) { bd = d2; best = k; } }
    return best >= 0 ? { r: C[best*3], g: C[best*3+1], b: C[best*3+2] } : null;
  }

  update(timeSeconds) { this.smat.uniforms.uTime.value = timeSeconds; this.smat.uniforms.uTau.value = this.brush.tau;
    this.smat.uniforms.uGrain.value = this.brush.grain; this.smat.uniforms.uRes.value.set(innerWidth, innerHeight); }
  clear() { this.n = 0; this.ig.instanceCount = 0; }

  // 🧊 SDF VOLUME → splats. Sample a signed-distance field (built from SDF.* primitives + booleans —
  // the Cinema4D "Volume Builder", sovereign, no OpenVDB) into gaussian splats. SDF distance → opacity
  // is a bell curve == our splat, which is exactly why this maps so cleanly (see rnd/VOLUME-SDF-VDB.md).
  //   field: (x,y,z) => signed distance   ·   opts: { res, bound, size, band, color, matrix }
  sdfToSplats(field, opts = {}) {
    const res = opts.res || 44, bound = opts.bound || 3, size = opts.size || 0.06, band = opts.band || 0.18;
    const base = opts.color ? new this.T.Color(opts.color) : null, mat = opts.matrix || null;
    const p = new this.T.Vector3(), c = new this.T.Color(), step = (bound * 2) / res; let born = 0;
    for (let ix = 0; ix < res; ix++) for (let iy = 0; iy < res; iy++) for (let iz = 0; iz < res; iz++) {
      if (this.n >= this.max) return born;
      const x = -bound + ix * step, y = -bound + iy * step, z = -bound + iz * step;
      const d = field(x, y, z); if (d > band) continue;                       // outside the volume
      p.set(x + (Math.random()-0.5)*step, y + (Math.random()-0.5)*step, z + (Math.random()-0.5)*step);
      if (mat) p.applyMatrix4(mat);
      const shell = Math.max(0, 1 - Math.abs(d) / band);                      // brightest on the surface
      if (base) c.copy(base); else c.setHSL((0.62 - (y / bound) * 0.22 + 1) % 1, 0.6, 0.55);
      this.pushSplat(p.x, p.y, p.z, c.r, c.g, c.b, size, 0.25 + 0.65 * shell, this.brush.tau, 1, 0, -1);
      born++;
    }
    return born;
  }

  // ☁🔥 CLOUD ALCHEMIST — a volumetric DENSITY field → soft splats (clouds, smoke, fire). Optional
  // temperature(x,y,z)→0..1 gives blackbody colour (fire). density(x,y,z)→0..1. See the grimoire.
  //   opts: { res, bound, size, threshold, alpha, temperature, color, matrix }
  volumeToSplats(density, opts = {}) {
    const res = opts.res || 42, bound = opts.bound || 3, size = opts.size || 0.09, thr = opts.threshold || 0.12;
    const temp = opts.temperature || null, base = opts.color ? new this.T.Color(opts.color) : null, mat = opts.matrix || null;
    const alphaK = opts.alpha != null ? opts.alpha : 0.5, step = (bound * 2) / res;
    const p = new this.T.Vector3(), c = new this.T.Color(); let born = 0;
    for (let ix = 0; ix < res; ix++) for (let iy = 0; iy < res; iy++) for (let iz = 0; iz < res; iz++) {
      if (this.n >= this.max) return born;
      const x = -bound + ix*step, y = -bound + iy*step, z = -bound + iz*step;
      const d = density(x, y, z); if (d < thr) continue;
      p.set(x + (Math.random()-0.5)*step, y + (Math.random()-0.5)*step, z + (Math.random()-0.5)*step);
      if (mat) p.applyMatrix4(mat);
      if (temp) { const tv = Math.max(0, Math.min(1, temp(x, y, z)));                 // blackbody: dark-red → orange → yellow-white
        c.setRGB(Math.min(1, tv*1.8), Math.min(1, Math.max(0, tv*1.9 - 0.5)), Math.min(1, Math.max(0, tv*2.4 - 1.4))); }
      else if (base) c.copy(base); else c.setHSL((0.58 + d*0.1) % 1, 0.15, 0.78);
      const a = Math.min(1, (d - thr) / (1 - thr)) * alphaK;
      this.pushSplat(p.x, p.y, p.z, c.r, c.g, c.b, size * (0.6 + d*0.7), a, this.brush.tau, 1, 0, -1);
      born++;
    }
    return born;
  }

  // ── persistence (row carries the tip code as field 11) ──
  serialize(limit) {
    const out = []; const cap = Math.min(this.n, limit || this.n);
    for (let k = 0; k < cap; k++) { if (this.aSA.array[k*2+1] <= 0.02) continue;
      out.push([+this.aOff.array[k*3].toFixed(2), +this.aOff.array[k*3+1].toFixed(2), +this.aOff.array[k*3+2].toFixed(2),
        +this.aCol.array[k*3].toFixed(2), +this.aCol.array[k*3+1].toFixed(2), +this.aCol.array[k*3+2].toFixed(2),
        +this.aSA.array[k*2].toFixed(2), +this.aSA.array[k*2+1].toFixed(2),
        +this.aTau.array[k*2].toFixed(3), +this.aStr.array[k*2].toFixed(2), +this.aStr.array[k*2+1].toFixed(3), +this.aTip.array[k].toFixed(0)]); }
    return out;
  }
  load(rows) { this.clear();
    for (const s of (rows || [])) { if (this.n >= this.max) break;
      this.pushSplat(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8] != null ? s[8] : 0.5, s[9] != null ? s[9] : 1, s[10] != null ? s[10] : 0, s[11] != null ? s[11] : -1); }
  }
  dispose() { try { this.ig.dispose(); this.smat.dispose(); this.tipTex.dispose(); this.paperTex.dispose(); } catch (e) {} }

  // 💾 export as a standard 3D-Gaussian-Splat .ply (binary LE) — loadable by Spark, viewers, DreamBalls.
  // Encodes colour as SH DC, alpha as inverse-sigmoid, size as log-scale, identity rotation.
  exportPLY() {
    const idx = [], SA = this.aSA.array;
    for (let k = 0; k < this.n; k++) if (SA[k*2+1] > 0.02) idx.push(k);
    return this._plyBlob(idx);
  }
  // 🎞 exportPLY4D — split a 4D-record painting (rec4d: each dab's aTau[0] is its time slot) into
  // N independent frame .plys, one per nearest tau slot. These feed Splat4D, which crossfades the
  // two bracketing frames — no splat identity is kept across frames (honest for real 4DGS exports).
  exportPLY4D(nFrames) {
    nFrames = Math.max(2, Math.round(nFrames || 16));
    const SA = this.aSA.array, TA = this.aTau.array;
    const frames = Array.from({ length: nFrames }, () => []);
    for (let k = 0; k < this.n; k++) {
      if (SA[k*2+1] <= 0.02) continue;
      const tau = Number.isFinite(TA[k*2]) ? TA[k*2] : 0;
      const slot = Math.max(0, Math.min(nFrames - 1, Math.round(tau * (nFrames - 1))));
      frames[slot].push(k);
    }
    return frames.map(idx => this._plyBlob(idx));
  }
  _plyBlob(idx) {
    const cnt = idx.length;
    // WORLDSCALE (rnd/WORLDSCALE.md): PLY has no extras, but comments are legal — declare the real
    // bounding size (canvas units = metres) so a re-import can restore true scale after auto-fit.
    let sizeM = 0; { const O2 = this.aOff.array; let mn=[1/0,1/0,1/0], mx=[-1/0,-1/0,-1/0];
      for (const k of idx) for (let a = 0; a < 3; a++) { const v = O2[k*3+a]; if (v < mn[a]) mn[a] = v; if (v > mx[a]) mx[a] = v; }
      if (isFinite(mn[0])) sizeM = +Math.max(mx[0]-mn[0], mx[1]-mn[1], mx[2]-mn[2]).toFixed(3); }
    const header = 'ply\nformat binary_little_endian 1.0\ncomment worldtree_sizeM ' + sizeM + '\nelement vertex ' + cnt +
      '\nproperty float x\nproperty float y\nproperty float z' +
      '\nproperty float f_dc_0\nproperty float f_dc_1\nproperty float f_dc_2\nproperty float opacity' +
      '\nproperty float scale_0\nproperty float scale_1\nproperty float scale_2' +
      '\nproperty float rot_0\nproperty float rot_1\nproperty float rot_2\nproperty float rot_3\nend_header\n';
    const hbuf = new TextEncoder().encode(header), stride = 14 * 4;
    const body = new ArrayBuffer(cnt * stride), dv = new DataView(body);
    const C0 = 0.28209479177, O = this.aOff.array, C = this.aCol.array, SA = this.aSA.array;
    const logit = x => { const c = Math.max(1e-4, Math.min(0.9999, x)); return Math.log(c / (1 - c)); };
    let off = 0;
    for (const k of idx) { const a = SA[k*2+1];
      const sc = Math.log(Math.max(0.01, SA[k*2]) * 0.5);
      dv.setFloat32(off, O[k*3], true); dv.setFloat32(off+4, O[k*3+1], true); dv.setFloat32(off+8, O[k*3+2], true);
      dv.setFloat32(off+12, (C[k*3]-0.5)/C0, true); dv.setFloat32(off+16, (C[k*3+1]-0.5)/C0, true); dv.setFloat32(off+20, (C[k*3+2]-0.5)/C0, true);
      dv.setFloat32(off+24, logit(a), true);
      dv.setFloat32(off+28, sc, true); dv.setFloat32(off+32, sc, true); dv.setFloat32(off+36, sc, true);
      dv.setFloat32(off+40, 1, true); dv.setFloat32(off+44, 0, true); dv.setFloat32(off+48, 0, true); dv.setFloat32(off+52, 0, true);
      off += stride;
    }
    return new Blob([hbuf, body], { type: 'application/octet-stream' });
  }
}

// 🧊 SDF — the sovereign "Volume Builder": compose signed-distance fields with C4D-style booleans, then
// feed the result to SplatCanvas.sdfToSplats(). Union=min, Subtract=max(a,-b), Intersect=max, plus a
// smooth (SDF-smooth) blend. Pure functions — no OpenVDB dependency.
export const SDF = {
  sphere: (r) => (x, y, z) => Math.hypot(x, y, z) - r,
  box: (bx, by, bz) => (x, y, z) => { const ax = Math.abs(x)-bx, ay = Math.abs(y)-by, az = Math.abs(z)-bz;
    const ox = Math.max(ax,0), oy = Math.max(ay,0), oz = Math.max(az,0);
    return Math.hypot(ox,oy,oz) + Math.min(Math.max(ax, Math.max(ay,az)), 0); },
  torus: (R, r) => (x, y, z) => { const q = Math.hypot(x, z) - R; return Math.hypot(q, y) - r; },
  translate: (f, tx, ty, tz) => (x, y, z) => f(x-tx, y-ty, z-tz),
  union: (...fs) => (x, y, z) => Math.min(...fs.map(f => f(x, y, z))),
  subtract: (a, b) => (x, y, z) => Math.max(a(x, y, z), -b(x, y, z)),
  intersect: (a, b) => (x, y, z) => Math.max(a(x, y, z), b(x, y, z)),
  smoothUnion: (a, b, k = 0.5) => (x, y, z) => { const da = a(x,y,z), db = b(x,y,z);
    const h = Math.max(0, Math.min(1, 0.5 + 0.5*(db-da)/k)); return db*(1-h) + da*h - k*h*(1-h); },
};

// ☁🔥 Field — density fields for the Cloud Alchemist: smooth 3D value noise + cloud/fire builders.
export const Field = {
  noise: (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z), xf = x-xi, yf = y-yi, zf = z-zi;
    const h = (a, b, c) => { const s = Math.sin(a*127.1 + b*311.7 + c*74.7) * 43758.5453; return s - Math.floor(s); };
    const sm = t => t*t*(3 - 2*t), lp = (a, b, t) => a + (b-a)*t, u = sm(xf), v = sm(yf), w = sm(zf);
    return lp(lp(lp(h(xi,yi,zi), h(xi+1,yi,zi), u), lp(h(xi,yi+1,zi), h(xi+1,yi+1,zi), u), v),
              lp(lp(h(xi,yi,zi+1), h(xi+1,yi,zi+1), u), lp(h(xi,yi+1,zi+1), h(xi+1,yi+1,zi+1), u), v), w);
  },
  fbm: (x, y, z, oct = 4) => { let val = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { val += a*Field.noise(x*f, y*f, z*f); f *= 2; a *= 0.5; } return val; },
  cloud: (radius = 2.2, scale = 1.1) => (x, y, z) => { const fall = Math.max(0, 1 - Math.hypot(x, y, z)/radius); return fall*fall * Field.fbm(x*scale + 10, y*scale, z*scale, 4) * 1.7; },
  fireDensity: (radius = 1.5, height = 3) => (x, y, z) => { const col = Math.max(0, 1 - Math.hypot(x, z)/radius), up = Math.max(0, 1 - (y + 1.4)/height); return col * up * (0.5 + Field.fbm(x*1.6, y*1.6 - 1, z*1.6, 4)) * 1.4; },
  fireTemp: (height = 3) => (x, y, z) => { const up = Math.max(0, 1 - (y + 1.4)/height); return Math.min(1, up*1.2 * (0.6 + Field.fbm(x*2, y*2, z*2, 3)*0.6)); },
};

export default SplatCanvas;
