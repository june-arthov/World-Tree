// 🖊 forge-splatpalette.js — mounts the SplatCanvas paint palette INTO the Forge, non-invasively.
// Waits for window.__forge (the Forge's public handle), adds a splat layer to its scene, a "🖊 paint"
// toolbar toggle, and a paint mode that copies the Forge's own vertex-paint pattern (capture-phase
// pointer + OrbitControls disabled while painting, so drags don't orbit/reselect). No edits to the
// Forge module itself — this is a separate ES module the Forge just <script>-loads. THREE resolves to
// the SAME /vendor/three168 singleton the Forge uses (import-map), so SplatCanvas shares its scene.
import * as THREE from 'three';
import { SplatCanvas } from '/farmforge/lib/splatcanvas.js?v=12';

(async function () {
  let f = null;
  for (let i = 0; i < 900; i++) {                        // the Forge assigns __forge only after its intro gate + module finish
    if (window.__forge && window.__forge.scene && window.__forge.renderer && window.__forge.camera) { f = window.__forge; break; }
    await new Promise(r => setTimeout(r, 200));
  }
  if (!f) { console.warn('[splatpalette] __forge never appeared — not mounting'); return; }

  const paint = new SplatCanvas(THREE, { maxSplats: 150000 });
  f.scene.add(paint.object3d);
  // our own rAF only mutates the splat's time uniforms; the Forge's setAnimationLoop still renders the scene
  (function tick(t) { paint.update(t * 0.001); requestAnimationFrame(tick); })(performance.now());

  const cv = f.renderer.domElement;
  let on = false, painting = false, depth = 6;
  function setPaint(v) {
    on = v; try { f.controls.enabled = !on; } catch (_) {}
    if (on) { try { f.select(null); } catch (_) {} }
    if (btn) { btn.classList.toggle('active', on); btn.textContent = on ? '🖊 painting…' : '🖊 paint'; btn.style.background = on ? '#12261a' : ''; }
  }
  // capture phase → we run before the Forge's own select/orbit handlers, and stopPropagation keeps them quiet
  cv.addEventListener('pointerdown', e => { if (!on || e.button !== 0) return; painting = true;
    depth = Math.max(1, f.camera.position.distanceTo(f.controls.target));      // paint at the orbit-pivot depth
    paint.paintFromPointer(e, f.camera, depth); e.stopPropagation(); e.preventDefault(); }, true);
  cv.addEventListener('pointermove', e => { if (on && painting) { paint.paintFromPointer(e, f.camera, depth); e.stopPropagation(); } }, true);
  addEventListener('pointerup', () => { if (painting) { painting = false; paint.strokeEnd(); } });

  // a toolbar toggle (falls back to a floating button if #toolbar isn't there)
  let btn;
  const bar = document.getElementById('toolbar');
  if (bar) { bar.insertAdjacentHTML('beforeend', '<button id="btn-splatpaint" title="Paint gaussian splats onto the scene (drag). Toggle off to orbit.">🖊 paint</button>'); btn = document.getElementById('btn-splatpaint'); }
  else { btn = document.createElement('button'); btn.textContent = '🖊 paint'; btn.style.cssText = 'position:fixed;bottom:14px;left:14px;z-index:99999;padding:8px 12px;border-radius:8px;background:#0a1424;color:#a8c4ff;border:1px solid #33557799;cursor:pointer;font:11px ui-monospace,monospace'; document.body.appendChild(btn); }
  btn.onclick = () => setPaint(!on);

  // let the owner tune the palette from the console / other Forge tools
  window.__forgeSplat = { paint, setPaint, get on() { return on; }, get depth() { return depth; }, set depth(v) { depth = v; } };
  console.log('[splatpalette] 🖊 SplatCanvas mounted into the Forge — press 🖊 paint to draw on the scene');
})();
