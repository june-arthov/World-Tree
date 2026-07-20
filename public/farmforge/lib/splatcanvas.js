// 🖊 splatcanvas.js — the Dreamfield paint engine, ENCAPSULATED.
//
// A reusable anisotropic gaussian-splat paint surface you can mount on ANY Three.js scene — the
// Dreamfield Lab (r180) or the Forge (r168) — because THREE is *injected*, not imported, so it is
// version-agnostic (uses only InstancedBufferGeometry + ShaderMaterial, stable r128→r180). This is
// the "SplatCanvas palette" the Forge borrows to paint, sketch, and make spatial notes in 3D.
//
//   import { SplatCanvas } from '/farmforge/lib/splatcanvas.js';
//   const canvas = new SplatCanvas(THREE, { maxSplats: 200000 });
//   scene.add(canvas.object3d);
//   // per frame: canvas.update(performance.now()*0.001);
//   // on a stroke: canvas.paint(worldPoint, { pressure, tiltX, tiltY, angle });
//   // save: canvas.serialize()  ·  load: canvas.load(arr)
//
// Carries the full anisotropy: pen/VR PRESSURE + TILT + stroke VELOCITY elongate & orient each splat
// (hair / butterfly-body), and a 4D tau so each mark lives at a moment in time.

export class SplatCanvas {
  constructor(THREE, opts = {}) {
    this.T = THREE;
    this.max = opts.maxSplats || 200000;
    this.n = 0;
    this.brush = { tool: 'splat', size: 0.35, op: 0.8, flow: 0.6, scat: 0, stretch: 1, tau: 0.5,
      color: new THREE.Color(opts.color || '#7fd0ff'), rainbow: opts.rainbow !== false };
    this.dyn = { prSize: true, prOp: true, prScat: false, tiltStretch: true };
    this._hue = 0; this._lastAngle = 0; this._lastC = null;
    this._build();
  }

  get object3d() { return this.mesh; }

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
    ig.setAttribute('iOffset', this.aOff); ig.setAttribute('iColor', this.aCol);
    ig.setAttribute('iSA', this.aSA); ig.setAttribute('iTau', this.aTau); ig.setAttribute('iStr', this.aStr);
    this.ig = ig; ig.instanceCount = 0;
    this.smat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uTau: { value: 0.5 }, uHue: { value: 0 }, uGlow: { value: 1.1 }, uOnion: { value: 0 } },
      vertexShader: `
        attribute vec3 iOffset; attribute vec3 iColor; attribute vec2 iSA; attribute vec2 iTau; attribute vec2 iStr;
        varying vec3 vC; varying float vA; varying vec2 vUv;
        uniform float uTime; uniform float uTau; uniform float uOnion;
        void main(){
          vC=iColor; vUv=uv;
          float dt=abs(uTau-iTau.x); dt=min(dt,1.0-dt);
          float tg=exp(-(dt*dt)/max(iTau.y*iTau.y,1e-6));
          tg=mix(tg,max(tg,0.14),uOnion);
          if(tg<0.02){ gl_Position=vec4(2.0,2.0,2.0,1.0); vA=0.0; return; }
          float breathe=1.0+0.10*sin(uTime*1.6+iOffset.x*3.1);
          vA=iSA.y*tg;
          vec4 mv=modelViewMatrix*vec4(iOffset,1.0);
          vec2 q=uv-0.5;
          float ca=cos(iStr.y), sa=sin(iStr.y);
          vec2 rq=vec2(q.x*ca-q.y*sa, q.x*sa+q.y*ca); rq.x*=max(iStr.x,0.05);
          mv.xy += rq*iSA.x*breathe;
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying vec3 vC; varying float vA; varying vec2 vUv;
        uniform float uHue; uniform float uGlow;
        vec3 hs(vec3 c,float h){ float a=h*6.28318,co=cos(a),si=sin(a);
          mat3 m=mat3(.299,.587,.114,.299,.587,.114,.299,.587,.114)+co*mat3(.701,-.587,-.114,-.299,.413,-.114,-.3,-.588,.886)+si*mat3(.168,.33,-.497,-.328,.035,.292,1.25,-1.05,-.203);
          return clamp(m*c,0.0,2.0); }
        void main(){
          vec2 d=vUv-0.5; float rr=length(d)*2.0; if(rr>=1.0) discard;
          float g=exp(-6.5*rr*rr); if(g<0.008) discard;
          vec3 col=uHue>0.001?hs(vC,uHue):vC;
          float a=g*vA*uGlow;
          gl_FragColor=vec4(col*clamp(a,0.0,1.5), min(a,1.0));
        }`
    });
    this.mesh = new T.Mesh(ig, this.smat); this.mesh.frustumCulled = false;
  }

  // ---- config ----
  setTool(t) { this.brush.tool = t; return this; }
  setColor(hex) { this.brush.color.set(hex); this.brush.rainbow = false; return this; }
  setBrush(p) { Object.assign(this.brush, p); return this; }
  setTau(v) { this.brush.tau = v; this.smat.uniforms.uTau.value = v; return this; }
  setGlow(v) { this.smat.uniforms.uGlow.value = v; return this; }
  setOnion(on) { this.smat.uniforms.uOnion.value = on ? 1 : 0; return this; }

  _color() {
    if (this.brush.rainbow) { this._hue = (this._hue + 0.008) % 1; const c = new this.T.Color(); c.setHSL(this._hue, 0.7, 0.6); return c; }
    return this.brush.color.clone();
  }

  // ---- raw splat write ----
  pushSplat(x, y, z, r, g, b, size, alpha, tau, aspect, angle) {
    if (this.n >= this.max) return; const k = this.n++;
    this.aOff.array[k * 3] = x; this.aOff.array[k * 3 + 1] = y; this.aOff.array[k * 3 + 2] = z;
    this.aCol.array[k * 3] = r; this.aCol.array[k * 3 + 1] = g; this.aCol.array[k * 3 + 2] = b;
    this.aSA.array[k * 2] = size; this.aSA.array[k * 2 + 1] = alpha;
    this.aTau.array[k * 2] = tau; this.aTau.array[k * 2 + 1] = 0.06;
    this.aStr.array[k * 2] = aspect || 1; this.aStr.array[k * 2 + 1] = angle || 0;
    this.ig.instanceCount = this.n;
    this.aOff.needsUpdate = this.aCol.needsUpdate = this.aSA.needsUpdate = this.aTau.needsUpdate = this.aStr.needsUpdate = true;
  }

  // ---- paint a dab at a WORLD point, given input dynamics ----
  // input: { pressure 0..1, tiltX, tiltY (deg), angle (rad, else uses last), dabs }
  paint(point, input = {}) {
    const b = this.brush, d = this.dyn;
    let pr = (input.pressure != null && input.pressure > 0) ? input.pressure : 0.5;
    const tilt = Math.min(1, Math.hypot(input.tiltX || 0, input.tiltY || 0) / 55);
    const angle = (input.angle != null) ? input.angle : this._lastAngle; this._lastAngle = angle;
    const aspect = b.stretch * (d.tiltStretch ? (1 + tilt * 3) : 1);
    const size = b.size * (d.prSize ? (0.25 + pr) : 1);
    const alpha = b.op * (d.prOp ? (0.3 + pr * 0.7) : 1) * b.flow;
    const scat = b.scat * (d.prScat ? (0.3 + pr) : 1);
    const col = this._color();
    const dabs = input.dabs || (b.tool === 'spray' ? 4 : 1);
    for (let i = 0; i < dabs; i++) {
      const jx = (Math.random() - 0.5) * scat, jy = (Math.random() - 0.5) * scat, jz = (Math.random() - 0.5) * scat;
      this.pushSplat(point.x + jx, point.y + jy, point.z + jz, col.r, col.g, col.b,
        size * (0.7 + Math.random() * 0.3), alpha, b.tau, aspect, angle);
    }
  }

  // convenience: paint straight from a PointerEvent, raycasting to a depth along the ray.
  // host passes a THREE.Camera; depth = distance from camera. Pressure/tilt read from the event.
  paintFromPointer(e, camera, depth) {
    const T = this.T; this._ray = this._ray || new T.Raycaster(); this._ndc = this._ndc || new T.Vector2();
    this._ndc.x = (e.clientX / innerWidth) * 2 - 1; this._ndc.y = -(e.clientY / innerHeight) * 2 + 1;
    this._ray.setFromCamera(this._ndc, camera);
    const pt = this._ray.ray.at(depth != null ? depth : 8, new T.Vector3());
    let angle = this._lastAngle;
    if (this._lastC) { const vx = e.clientX - this._lastC.x, vy = -(e.clientY - this._lastC.y); if (Math.hypot(vx, vy) > 1.2) angle = Math.atan2(vy, vx); }
    this._lastC = { x: e.clientX, y: e.clientY };
    this.paint(pt, { pressure: e.pressure, tiltX: e.tiltX, tiltY: e.tiltY, angle });
    return pt;
  }

  update(timeSeconds) { this.smat.uniforms.uTime.value = timeSeconds; this.smat.uniforms.uTau.value = this.brush.tau; }
  clear() { this.n = 0; this.ig.instanceCount = 0; }

  // ---- persistence (forge-gate compatible splat rows) ----
  serialize(limit) {
    const out = []; const cap = Math.min(this.n, limit || this.n);
    for (let k = 0; k < cap; k++) {
      if (this.aSA.array[k * 2 + 1] <= 0.02) continue;
      out.push([+this.aOff.array[k * 3].toFixed(2), +this.aOff.array[k * 3 + 1].toFixed(2), +this.aOff.array[k * 3 + 2].toFixed(2),
        +this.aCol.array[k * 3].toFixed(2), +this.aCol.array[k * 3 + 1].toFixed(2), +this.aCol.array[k * 3 + 2].toFixed(2),
        +this.aSA.array[k * 2].toFixed(2), +this.aSA.array[k * 2 + 1].toFixed(2),
        +this.aTau.array[k * 2].toFixed(3), +this.aStr.array[k * 2].toFixed(2), +this.aStr.array[k * 2 + 1].toFixed(3)]);
    }
    return out;
  }
  load(rows) {
    this.clear();
    for (const s of (rows || [])) {
      if (this.n >= this.max) break;
      this.pushSplat(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8] != null ? s[8] : 0.5, s[9] != null ? s[9] : 1, s[10] != null ? s[10] : 0);
    }
  }

  dispose() { try { this.ig.dispose(); this.smat.dispose(); } catch (e) {} }
}

export default SplatCanvas;
