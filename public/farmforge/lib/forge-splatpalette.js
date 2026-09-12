// 🖊 forge-splatpalette.js — mounts the SplatCanvas paint palette INTO the Forge, non-invasively, with a
// full UI (tools · brush · 4D darkroom · tips), hover tooltips, and Tilt-Brush-style VR controller paint.
// Hooks the Forge only through its public window.__forge handle + the shared /vendor/three168 THREE.
import * as THREE from 'three';
import { SplatCanvas } from '/farmforge/lib/splatcanvas.js?v=12';

(async function () {
  let f = null;
  for (let i = 0; i < 900; i++) {
    if (window.__forge && window.__forge.scene && window.__forge.renderer && window.__forge.camera) { f = window.__forge; break; }
    await new Promise(r => setTimeout(r, 200));
  }
  if (!f) { console.warn('[splatpalette] __forge never appeared — not mounting'); return; }

  const paint = new SplatCanvas(THREE, { maxSplats: 150000 });
  f.scene.add(paint.object3d);
  const cv = f.renderer.domElement;
  let on = false, painting = false, depth = 6;

  // ── desktop paint (capture phase → beats the Forge's select/orbit; stopPropagation keeps them quiet) ──
  cv.addEventListener('pointerdown', e => { if (!on || e.button !== 0) return; painting = true;
    depth = Math.max(1, f.camera.position.distanceTo(f.controls.target));
    paint.paintFromPointer(e, f.camera, depth); e.stopPropagation(); e.preventDefault(); }, true);
  cv.addEventListener('pointermove', e => { if (on && painting) { paint.paintFromPointer(e, f.camera, depth); e.stopPropagation(); } }, true);
  addEventListener('pointerup', () => { if (painting) { painting = false; paint.strokeEnd(); } });

  // ── Tilt-Brush-style VR: the trigger paints at the controller tip; analog trigger = pressure ──
  const vrCtrls = [], _o = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion();
  try { for (const i of [0, 1]) { const c = f.renderer.xr.getController(i); f.scene.add(c); vrCtrls.push(c);
    c.addEventListener('connected', ev => c.userData.gp = ev.data && ev.data.gamepad);
    c.addEventListener('selectstart', () => c.userData.paint = true);
    c.addEventListener('selectend', () => { c.userData.paint = false; paint.strokeEnd(); }); } } catch (_) {}
  function vrPaint() { for (const c of vrCtrls) { if (!c.userData.paint) continue;
    const gp = c.userData.gp, pr = (gp && gp.buttons && gp.buttons[0]) ? Math.max(0.05, gp.buttons[0].value) : 1;
    c.updateMatrixWorld(); _o.setFromMatrixPosition(c.matrixWorld); _q.setFromRotationMatrix(c.matrixWorld); _d.set(0, 0, -1).applyQuaternion(_q);
    paint.paint(_o.clone().add(_d.multiplyScalar(0.05)), { pressure: pr, angle: 0 }); } }

  // ── two-handed grab-to-scale the splat artwork (Gravity Sketch): both grips → scale by distance ratio ──
  let _twoHand = null; const _pA = new THREE.Vector3(), _pB = new THREE.Vector3();
  function twoHandScale() { if (vrCtrls.length < 2) return;
    const grip = c => { const g = c.userData.gp; return g && g.buttons && g.buttons[1] && g.buttons[1].pressed; };
    if (grip(vrCtrls[0]) && grip(vrCtrls[1])) {
      vrCtrls[0].updateMatrixWorld(); vrCtrls[1].updateMatrixWorld();
      _pA.setFromMatrixPosition(vrCtrls[0].matrixWorld); _pB.setFromMatrixPosition(vrCtrls[1].matrixWorld);
      const dist = _pA.distanceTo(_pB);
      if (!_twoHand) _twoHand = { dist, scale: paint.object3d.scale.x || 1 };
      else paint.object3d.scale.setScalar(Math.max(0.05, Math.min(20, _twoHand.scale * (dist / Math.max(1e-3, _twoHand.dist)))));
    } else _twoHand = null;
  }

  // ── our own rAF: time uniforms + VR paint + two-handed scale (Forge's setAnimationLoop renders) ──
  (function tick(t) { paint.update(t * 0.001); if (f.renderer.xr.isPresenting) { vrPaint(); twoHandScale(); } requestAnimationFrame(tick); })(performance.now());

  // ── UI: styles + palette panel ──
  const css = document.createElement('style'); css.textContent = `
    #sp-pal{position:fixed;left:14px;bottom:64px;z-index:99998;width:196px;max-height:76vh;overflow:auto;display:none;
      background:rgba(6,10,20,.92);backdrop-filter:blur(9px);border:1px solid rgba(90,130,190,.28);border-radius:12px;padding:10px 12px;
      font:11px ui-monospace,Menlo,Consolas,monospace;color:#a8c4ff;box-shadow:0 8px 30px rgba(0,0,0,.5)}
    #sp-pal h4{font-size:9.5px;letter-spacing:.14em;color:#8fb4ff;margin:6px 0 5px;text-transform:uppercase;font-weight:600}
    #sp-pal .r{display:flex;gap:4px;flex-wrap:wrap;margin-bottom:3px}
    #sp-pal label{display:block;font-size:9px;opacity:.72;margin:4px 0 1px}
    #sp-pal input[type=range]{width:100%;accent-color:#7fb0ff;height:12px}
    #sp-pal button{flex:1 0 auto;background:rgba(10,18,34,.9);border:1px solid #33557755;border-radius:7px;color:#a8c4ff;padding:5px 7px;cursor:pointer;font:9px ui-monospace,monospace}
    #sp-pal button:hover{border-color:#8fb4ff} #sp-pal button.on{border-color:#7ee787;color:#aef3c9;background:#12261a}
    #sp-sw{width:20px;height:20px;border-radius:6px;border:1px solid #fff5;cursor:pointer;background:#7fd0ff;flex:none}
    #sp-tt{position:fixed;z-index:99999;pointer-events:none;display:none;background:rgba(10,16,28,.97);border:1px solid #33557799;border-radius:6px;padding:5px 9px;font:9.5px ui-monospace,monospace;color:#bcd6f0;max-width:210px;line-height:1.35}
    #sp-pal .hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}
    #sp-pal .hdr b{color:#8fb4ff;letter-spacing:.1em} #sp-pal .x{cursor:pointer;opacity:.6}`;
  document.head.appendChild(css);

  const pal = document.createElement('div'); pal.id = 'sp-pal'; pal.innerHTML = `
    <div class="hdr"><b>🖊 Splat Palette</b><span class="x" id="sp-close">▾</span></div>
    <div class="r">
      <button data-tool="splat" class="on" data-tip="Splat — soft gaussian dabs">☁</button>
      <button data-tool="hose" data-tip="Image hose — spray loaded PNG tips">🌿</button>
      <button data-tool="spray" data-tip="Spray — scattered dab clouds">✷</button>
      <button data-tool="smudge" data-tip="Smudge — drag colour (Photoshop-style)">👆</button></div>
    <div class="r" style="align-items:center;gap:6px"><div id="sp-sw" data-tip="Pick a paint colour"></div><button id="sp-rain" class="on" data-tip="Auto-cycle hue">🌈 hue</button></div>
    <label>SIZE <span id="sp-vsize"></span></label><input id="sp-size" type="range" min="0.02" max="2" step="0.01" value="0.45">
    <label>OPACITY <span id="sp-vop"></span></label><input id="sp-op" type="range" min="0.05" max="1" step="0.01" value="0.85">
    <label>SCATTER <span id="sp-vscat"></span></label><input id="sp-scat" type="range" min="0" max="1.5" step="0.01" value="0">
    <label>STRETCH — hair <span id="sp-vstr"></span></label><input id="sp-str" type="range" min="1" max="6" step="0.05" value="1">
    <label>DEPTH — paint distance <span id="sp-vdepth"></span></label><input id="sp-depth" type="range" min="0.5" max="20" step="0.1" value="6">
    <h4>🎨 4D Darkroom</h4>
    <label>GLOW <span id="sp-vglow"></span></label><input id="sp-glow" type="range" min="0.2" max="3" step="0.01" value="1.3">
    <label>HUE DRIFT <span id="sp-vhue"></span></label><input id="sp-hue" type="range" min="0" max="1" step="0.001" value="0">
    <label>MEDIUM — particulate⟷oil <span id="sp-vmed"></span></label><input id="sp-med" type="range" min="0" max="1" step="0.01" value="0.25">
    <label>🦋 IRIDESCENCE <span id="sp-viri"></span></label><input id="sp-iri" type="range" min="0" max="1" step="0.01" value="0">
    <div class="r" style="margin-top:4px"><button id="sp-blend" data-tip="Blend mode: LIGHT/SCREEN/VEIL/SMOKE">◐ LIGHT</button><button id="sp-tip" data-tip="Load a PNG as a brush tip">📥 tip</button></div>
    <div class="r" style="margin-top:4px"><button id="sp-clear" data-tip="Clear all painted splats">🌑 clear</button></div>
    <h4>⚡ Generate from media</h4>
    <div class="r" style="margin-top:4px"><button id="sp-img2splat" data-tip="Turn a photo into a walkable 3D gaussian splat (server)">🎞 image → splat</button><button id="sp-model2splat" data-tip="Turn a 3D model (.glb/.obj) into splats — in your browser">🧊 3D → splat</button></div>
    <h4>🎞 4D Record — paint across time</h4>
    <div class="r" style="margin-top:4px"><button id="sp-rec4d" data-tip="Record each stroke across a tau timeline, then export as a scrub-able 4D splat sequence">⏺ rec 4D</button><button id="sp-export4d" data-tip="Export the 4D painting as a placed splat sequence (scrub τ, seals as a dreamball)">📦 export 4D</button></div>
    <div style="opacity:.45;margin-top:5px;font-size:8.5px">VR: hold the trigger to paint · press harder = bigger</div>`;
  document.body.appendChild(pal);
  const $ = id => document.getElementById(id);

  // tooltips
  const tt = document.createElement('div'); tt.id = 'sp-tt'; document.body.appendChild(tt);
  function wireTips(root) { root.querySelectorAll('[data-tip]').forEach(el => {
    el.addEventListener('mouseenter', () => { tt.textContent = el.dataset.tip; tt.style.display = 'block'; });
    el.addEventListener('mousemove', e => { tt.style.left = Math.min(e.clientX + 14, innerWidth - 220) + 'px'; tt.style.top = (e.clientY + 16) + 'px'; });
    el.addEventListener('mouseleave', () => { tt.style.display = 'none'; }); }); }

  // wiring
  const bind = (id, out, fn) => { const el = $(id), o = $(out); const set = () => { const v = parseFloat(el.value); if (o) o.textContent = v.toFixed(2); fn(v); }; el.addEventListener('input', set); set(); };
  bind('sp-size', 'sp-vsize', v => paint.brush.size = v); bind('sp-op', 'sp-vop', v => paint.brush.op = v);
  bind('sp-scat', 'sp-vscat', v => paint.brush.scat = v); bind('sp-str', 'sp-vstr', v => paint.brush.stretch = v);
  bind('sp-depth', 'sp-vdepth', v => depth = v); bind('sp-glow', 'sp-vglow', v => paint.setGlow(v));
  bind('sp-hue', 'sp-vhue', v => paint.setHue(v)); bind('sp-med', 'sp-vmed', v => paint.setMedium(v)); bind('sp-iri', 'sp-viri', v => paint.setIri(v));
  pal.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { pal.querySelectorAll('[data-tool]').forEach(x => x.classList.remove('on')); b.classList.add('on'); paint.setTool(b.dataset.tool); });
  $('sp-sw').onclick = () => { const i = document.createElement('input'); i.type = 'color'; i.value = '#7fd0ff'; i.oninput = e => { paint.setColor(e.target.value); $('sp-sw').style.background = e.target.value; $('sp-rain').classList.remove('on'); }; i.click(); };
  $('sp-rain').onclick = () => { paint.brush.rainbow = !paint.brush.rainbow; $('sp-rain').classList.toggle('on', paint.brush.rainbow); };
  const BL = ['light', 'screen', 'veil', 'smoke']; let bi = 0;
  $('sp-blend').onclick = () => { bi = (bi + 1) % 4; paint.setBlend(BL[bi]); $('sp-blend').textContent = '◐ ' + BL[bi].toUpperCase(); };
  $('sp-tip').onclick = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async e => { const fl = e.target.files[0]; if (fl) { try { await paint.loadTip(fl); paint.brush.stampColor = 'mask'; } catch (_) {} } }; i.click(); };
  $('sp-clear').onclick = () => paint.clear();
  let rec4d = false;
  $('sp-rec4d').onclick = () => { rec4d = !rec4d; paint.brush.rec4d = rec4d; paint.brush.frames = 16; $('sp-rec4d').classList.toggle('on', rec4d); $('sp-rec4d').textContent = rec4d ? '⏺ rec ON' : '⏺ rec 4D'; };
  $('sp-export4d').onclick = () => { if (window.__paint4DExport) window.__paint4DExport(); };   // forge main module owns upload+place
  $('sp-img2splat').onclick = () => { setPaint(false); if (window.imageToSplat) window.imageToSplat(); };
  $('sp-model2splat').onclick = () => { setPaint(false); if (window.modelToSplat) window.modelToSplat(); };
  $('sp-close').onclick = () => setPaint(false);
  wireTips(pal);

  // toolbar toggle
  let btn;
  const bar = document.getElementById('toolbar');
  if (bar) { bar.insertAdjacentHTML('beforeend', '<button id="btn-splatpaint" title="Splat paint palette — draw gaussian splats on the scene (works in VR)">🖊 paint</button>'); btn = document.getElementById('btn-splatpaint'); }
  else { btn = document.createElement('button'); btn.textContent = '🖊 paint'; btn.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:99999;padding:8px 12px;border-radius:8px;background:#0a1424;color:#a8c4ff;border:1px solid #33557799;cursor:pointer;font:11px ui-monospace,monospace'; document.body.appendChild(btn); }
  function setPaint(v) { on = v; try { f.controls.enabled = !on; } catch (_) {} if (on) { try { f.select(null); } catch (_) {} }
    pal.style.display = on ? 'block' : 'none';
    btn.classList.toggle('active', on); btn.textContent = on ? '🖊 painting…' : '🖊 paint'; btn.style.background = on ? '#12261a' : ''; }
  btn.onclick = () => setPaint(!on);

  window.__forgeSplat = { paint, setPaint, get on() { return on; } };
  console.log('[splatpalette] 🖊 SplatCanvas palette mounted into the Forge (UI + tooltips + VR)');
})();
