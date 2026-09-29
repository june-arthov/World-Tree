/* logdepth.js — Phase 2: the logarithmic depth buffer. One frustum can hold the planet (R=100)
   and a real-size head (3.1e-6 units) at once without z-fighting or near-plane clipping. This is
   the enabler the scale-domain transition (Phase 3) builds on — see rnd/SCALE-SYSTEMS-RND.md.

   two parts:
     1. enable renderer.logarithmicDepthBuffer (three.js r128 ships the logdepthbuf chunks).
     2. inject the logdepthbuf chunks into every CUSTOM ShaderMaterial. Built-in materials get them
        automatically from the ShaderLib; custom ones do not, so we patch the constructor once and
        every custom shader inherits the remap. Idempotent: guarded, and the #ifdef gates make the
        injected chunk a no-op when the flag is off.

   injection rules (learned the hard way):
     * the `#include` must sit at the start of its own line (three.js resolveIncludes matches
       `^[ \t]*#include +<chunk>`), so every insert is bracketed by newlines;
     * the vertex remap goes at the END of main (before the final closing brace), NOT after the
       first gl_Position — some shaders do `if (…) { gl_Position = …; return; }` on one line and
       the chunk's trailing `#endif` would collide with the next statement;
     * the fragment depth write goes right after `void main() {`, with a trailing newline so the
       chunk's `#endif` (which has no trailing newline) doesn't collide with the first statement.
*/
(function () {
  'use strict';
  var T = window.THREE;
  if (!T) return;

  var ren = window.__ren;
  if (ren && ren.logarithmicDepthBuffer !== true) ren.logarithmicDepthBuffer = true;

  function injectVertex(src) {
    src = String(src);
    if (src.indexOf('logdepthbuf_pars_vertex') !== -1) return src;
    src = src.replace(/(void[ \t]+main[ \t]*\s*\(\s*\))/, '\n#include <logdepthbuf_pars_vertex>\n$1');
    var lastBrace = src.lastIndexOf('}');
    if (lastBrace !== -1) {
      src = src.slice(0, lastBrace) + '\n#include <logdepthbuf_vertex>\n' + src.slice(lastBrace);
    }
    return src;
  }

  function injectFragment(src) {
    src = String(src);
    if (src.indexOf('logdepthbuf_pars_fragment') !== -1) return src;
    src = src.replace(/(void[ \t]+main[ \t]*\s*\(\s*\))/, '\n#include <logdepthbuf_pars_fragment>\n$1');
    src = src.replace(/(void[ \t]+main[ \t]*\s*\(\s*\)\s*\{)/, '$1\n#include <logdepthbuf_fragment>\n');
    return src;
  }

  var SM = T.ShaderMaterial;
  if (SM && !SM.__logdepthPatched) {
    function Patched(params) {
      params = params || {};
      if (params.vertexShader) params.vertexShader = injectVertex(params.vertexShader);
      if (params.fragmentShader) params.fragmentShader = injectFragment(params.fragmentShader);
      return new SM(params);
    }
    Patched.prototype = SM.prototype;
    Patched.prototype.constructor = SM;
    Patched.__logdepthPatched = true;
    T.ShaderMaterial = Patched;
  }

  window.__logDepth = { injectVertex: injectVertex, injectFragment: injectFragment, enabled: !!(ren && ren.logarithmicDepthBuffer) };
})();
