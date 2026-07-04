/* glbperf.mjs — measured perf scorecard for a GLB, via headless chromium (puppeteer-core).
 * Loads the GLB in Three r128, renders ~2s, reads renderer.info (hardware-independent: draw calls,
 * triangles, geometries, textures, programs). FPS is SwiftShader-relative (software GL), noted as such.
 *   node tools/glbperf.mjs <glb-url>
 */
import puppeteer from 'puppeteer-core';
const CHROME = process.env.CHROME || '/usr/bin/chromium';
const GLB = process.argv[2] || 'https://xibudojo.com/scenes/bleevr_push.glb';

const browser = await puppeteer.launch({
  executablePath: CHROME, headless: 'new',
  args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage',
    '--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl'],
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 720 });
  page.on('pageerror', e => console.error('pageerror:', String(e).slice(0, 200)));
  await page.goto('about:blank');
  await page.addScriptTag({ url: 'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js' });
  await page.addScriptTag({ url: 'https://xibudojo.com/farmforge/lib/vendor/GLTFLoader.js' });

  const perf = await page.evaluate(async (GLB) => {
    const cv = document.createElement('canvas'); document.body.appendChild(cv);
    const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true });
    R.setPixelRatio(Math.min(window.devicePixelRatio, 2)); R.setSize(1280, 720);
    R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
    R.outputEncoding = THREE.sRGBEncoding; R.toneMapping = THREE.ACESFilmicToneMapping;
    const S = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(60, 1280 / 720, 0.05, 2000);
    S.add(new THREE.HemisphereLight(0xffffff, 0x445566, 1.0));
    const dl = new THREE.DirectionalLight(0xffffff, 2.0); dl.castShadow = true; S.add(dl);
    return await new Promise((resolve) => {
      const done = (o) => resolve(o);
      const to = setTimeout(() => done({ error: 'load-timeout-25s' }), 25000);
      new THREE.GLTFLoader().load(GLB, (gltf) => {
        clearTimeout(to);
        S.add(gltf.scene);
        const box = new THREE.Box3().setFromObject(gltf.scene);
        const c = box.getCenter(new THREE.Vector3()), sz = box.getSize(new THREE.Vector3());
        const d = Math.max(sz.x, sz.y, sz.z) || 5;
        cam.position.set(c.x + d, c.y + d * 0.6, c.z + d); cam.lookAt(c);
        dl.position.set(c.x + d, c.y + d * 2, c.z + d);
        // warm up one frame so programs compile, then measure ~2s
        R.render(S, cam);
        let frames = 0; const t0 = performance.now();
        (function loop() {
          R.render(S, cam); frames++;
          if (performance.now() - t0 < 2000) requestAnimationFrame(loop);
          else {
            const i = R.info;
            done({
              calls: i.render.calls, triangles: i.render.triangles, points: i.render.points, lines: i.render.lines,
              geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length,
              swFps: Math.round(frames / ((performance.now() - t0) / 1000)), frames,
            });
          }
        })();
      }, undefined, (err) => { clearTimeout(to); done({ error: 'gltf-load-failed: ' + String(err && err.message || err).slice(0, 150) }); });
    });
  }, GLB);

  console.log(JSON.stringify(perf, null, 2));
} finally { await browser.close(); }
