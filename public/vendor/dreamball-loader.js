/*
 * dreamball-loader.js — vanilla, non-module browser loader for dreamball.wasm.
 *
 * Drop-in for plain <script> pages (no bundler). Exposes `window.DreamBall`.
 * The whole host contract is one import: env.getRandomBytes, backed by the
 * browser CSPRNG (crypto.getRandomValues).
 *
 *   <script src="/vendor/dreamball-loader.js"></script>
 *   const ball = await DreamBall.parseBall(await DreamBall.fetchBall('/vendor/sample.ball'));
 *   console.log(ball.type, ball.name);          // "ball.dreamball.avatar", "Merlin"
 *
 * parseBall() returns the fully-decoded core + signatures. Nested rich slots
 * (look/feel/act/memory/...) round-trip as `__cborTag` wrappers until the Zig
 * envelope decoder lands — pull those out and render them yourself for now.
 *
 * ball/1 / dreamball.wasm 0.1.0. See release/dreamball-wasm/PROVENANCE.md.
 */
(function (global) {
  'use strict';

  var WASM_URL = '/vendor/dreamball.wasm';
  var instancePromise = null;

  function instantiate() {
    if (!instancePromise) {
      instancePromise = (async function () {
        var resp = await fetch(WASM_URL);
        if (!resp.ok) throw new Error('dreamball: fetch ' + WASM_URL + ' -> ' + resp.status);
        var mod = await WebAssembly.compile(await resp.arrayBuffer());
        // env.getRandomBytes must see the instance's memory; the instance
        // needs env to be constructed first — bind via a mutable ref.
        var inst;
        var env = {
          getRandomBytes: function (ptr, len) {
            crypto.getRandomValues(new Uint8Array(inst.exports.memory.buffer, ptr, len));
          }
        };
        inst = await WebAssembly.instantiate(mod, { env: env });
        return inst.exports;
      })();
    }
    return instancePromise;
  }

  // Re-read memory.buffer on every access — it can detach if the module grows.
  function readText(exp, ptr, len) {
    return new TextDecoder().decode(new Uint8Array(exp.memory.buffer, ptr, len));
  }

  async function parseBallToJson(bytes) {
    var exp = await instantiate();
    exp.reset();
    var inPtr = exp.alloc(bytes.length);
    if (inPtr === 0) throw new Error('dreamball: alloc failed (input too large?)');
    new Uint8Array(exp.memory.buffer, inPtr, bytes.length).set(bytes);
    var packed = exp.parseBall(inPtr, bytes.length);
    if (packed === 0n) {
      throw new Error('dreamball: parse failed: ' +
        (readText(exp, exp.resultErrPtr(), exp.resultErrLen()) || '(no diagnostic)'));
    }
    var ptr = Number(packed >> 32n);
    var len = Number(packed & 0xffffffffn);
    return readText(exp, ptr, len);
  }

  async function parseBall(bytes) {
    return JSON.parse(await parseBallToJson(bytes));
  }

  // Optional: verify Ed25519 + ML-DSA-87 signatures in-browser.
  // -> { ok:true, hadEd25519 } | { ok:false, code, reason }
  async function verifyBall(bytes) {
    var exp = await instantiate();
    exp.reset();
    var ptr = exp.alloc(bytes.length);
    if (ptr === 0) return { ok: false, code: -1, reason: 'alloc failed (input too large?)' };
    new Uint8Array(exp.memory.buffer, ptr, bytes.length).set(bytes);
    var code = exp.verifyBall(ptr, bytes.length);
    if (code === 2) return { ok: true, hadEd25519: true, code: 2 };
    if (code === 1) return { ok: true, hadEd25519: false, code: 1 };
    return { ok: false, code: code, reason: readText(exp, exp.resultErrPtr(), exp.resultErrLen()) };
  }

  async function fetchBall(url) {
    var resp = await fetch(url);
    if (!resp.ok) throw new Error('dreamball: fetch ' + url + ' -> ' + resp.status);
    return new Uint8Array(await resp.arrayBuffer());
  }

  global.DreamBall = {
    parseBall: parseBall,
    parseBallToJson: parseBallToJson,
    verifyBall: verifyBall,
    fetchBall: fetchBall,
    get wasmUrl() { return WASM_URL; },
    set wasmUrl(u) { WASM_URL = u; instancePromise = null; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
