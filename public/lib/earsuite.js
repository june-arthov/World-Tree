/* earsuite.js — 🎧 ONE mount for the ENTIRE new audio stack (plan 63/64/65 encapsulation,
 * 2026-07-08). Before this, every scape hand-wired audionode + vizwave + recorder + echohunt +
 * the Ear UI with six copy-pasted mount blocks — the sprawl disease. Now:
 *
 *   var suite = EarSuite.mount(THREE, { scape, scene(), send, listener(), voice(), name, toast,
 *                                       onSpawn(id,mesh),   // co-action registration (grabbables)
 *                                       roomPreset });
 *   suite.onObject(n)  -> true if it consumed an audionode/audiozone/vizwave sync
 *   suite.update()     -> per-frame (panners, walls, hunt)
 *   suite.toggleEar()  -> the one 👂 button (lazy-mounts the mixer UI)
 *   suite.anodes / suite.recorder / suite.echohunt / suite.vizwave() -> handles
 *   suite.demo()       -> seed the LOCAL exploration garden (below)
 *   suite.audioHash()  -> CA12 consistency hash
 *
 * THE DEMO GARDEN (local-only law): demo() applies deterministic seeds through onObject WITHOUT
 * broadcasting — nothing enters the kinded store (CA5 drops updates on untracked ids), so the
 * garden resets clean on reload. But the ids are the SAME for every visitor, so grabbing a demo
 * stone still streams live over the ownership fast lane — dreamers see each other play, and the
 * world stays unpolluted. Exploration with zero residue.
 *
 * Pure helper demoSeeds(scape) is node-testable: `node earsuite.js`.
 */
(function (root) {
  'use strict';

  // pure: the exploration seeds — deterministic ids so all visitors share the live layer
  function demoSeeds(scape) {
    scape = scape || 'scape';
    return [
      { kind: 'audiozone', id: scape + '-demo-hall', position: { x: 0, y: 0, z: 0 }, radius: 7, preset: 'hall', priority: 0 },
      { kind: 'audiozone', id: scape + '-demo-cave', position: { x: -10, y: 0, z: -8 }, radius: 5, preset: 'cave', priority: 1 },
      { kind: 'audionode', id: scape + '-demo-stone', url: '/dropzone/test-tone.wav', position: { x: 8, y: 0.7, z: -6 }, loop: true, volume: 0.25, refDistance: 2 },
      { kind: 'vizwave', id: scape + '-demo-wall', position: { x: 0, y: 0, z: -11 }, rotY: 0 },
    ];
  }

  var API = { demoSeeds: demoSeeds };
  if (typeof document === 'undefined') {
    if (typeof module !== 'undefined' && module.exports) module.exports = API;
    if (typeof module !== 'undefined' && require.main === module) {
      var assert = require('assert');
      var s = demoSeeds('roundtable');
      assert.strictEqual(s.length, 4);
      assert.deepStrictEqual(s.map(function (o) { return o.kind; }), ['audiozone', 'audiozone', 'audionode', 'vizwave']);
      assert.strictEqual(s[2].id, 'roundtable-demo-stone');                     // deterministic ids
      assert.deepStrictEqual(demoSeeds('roundtable'), demoSeeds('roundtable')); // pure
      assert.strictEqual(demoSeeds()[0].id, 'scape-demo-hall');                 // default scape
      console.log('earsuite self-test: 5/5 OK');
    }
    return;
  }

  function mount(THREE, opts) {
    opts = opts || {};
    var scape = opts.scape || 'scape';
    var toast = opts.toast || function () {};
    var send = opts.send || function () {};
    var listener = opts.listener || function () { return null; };
    var sceneOf = (typeof opts.scene === 'function') ? opts.scene : function () { return opts.scene; };
    var voiceOf = opts.voice || function () { return null; };
    var onSpawn = opts.onSpawn || function () {};

    var anodes = null, recorder = null, echohunt = null, vizw = null, ear = null;
    if (root.Audionode && root.Audiobus) {
      anodes = root.Audionode.mount(THREE, { scene: sceneOf, onSpawn: onSpawn, scape: scape, roomPreset: opts.roomPreset || 'hall', toast: toast, send: send, listener: listener });
    }
    if (root.Recorder) recorder = root.Recorder.mount({ toast: toast, name: opts.name || 'a dreamer', voice: voiceOf, send: send });
    if (root.Echohunt && root.Audiobus) echohunt = root.Echohunt.mount({ toast: toast, listener: listener });
    function ensureVizw() {   // lazy: the scene exists only after ENTER builds the world
      if (!vizw && root.Vizwave && root.Audiobus && sceneOf()) {
        vizw = root.Vizwave.mount(THREE, { scene: sceneOf(), scape: scape, toast: toast, onSpawn: onSpawn, send: send, listener: listener });
      }
      return vizw;
    }
    function toggleEar() {
      if (!ear && root.Ear) {
        ear = root.Ear.mount({ toast: toast, audionode: anodes, vizwave: { place: function () { var v = ensureVizw(); return v && v.place(); } },
          recorder: function () { return recorder; }, voice: voiceOf, echohunt: function () { return echohunt; } });
      }
      if (ear) ear.toggle();
      return !!ear;
    }
    function onObject(n) {
      if (anodes && anodes.onObject(n)) return true;
      var od = n && n.objectData;
      if (od && od.kind === 'vizwave' && ensureVizw()) { vizw.onObject(n); return true; }
      return false;
    }
    function update() {
      if (anodes) anodes.update();
      if (echohunt) echohunt.update();
      if (vizw) vizw.update();
    }
    var demoOn = false;
    function demo() {   // seed the LOCAL exploration garden — applied, never broadcast
      if (demoOn || !sceneOf()) return false;
      demoOn = true;
      var seeds = demoSeeds(scape);
      for (var i = 0; i < seeds.length; i++) onObject({ action: 'add', objectData: Object.assign({ scape: scape }, seeds[i]) });
      toast('🎧 the audio garden is live — grab a glowing stone, walk the reverb zones, sing to the wall');
      return true;
    }
    return {
      anodes: anodes, recorder: recorder, echohunt: echohunt,
      vizwave: ensureVizw, ear: function () { return ear; },
      onObject: onObject, update: update, toggleEar: toggleEar, demo: demo,
      audioHash: function () { return anodes ? anodes.audioHash() : null; },
    };
  }

  API.mount = mount;
  root.EarSuite = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : globalThis);
