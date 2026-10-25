// Quality-gate ESLint config (flat). Intentionally lean: catch real breakage,
// not style. Two zones — server/** is strict (no-undef ON, Node globals);
// public/** is the documented 160-file sprawl, so only hard errors fire there.
const globals = require('globals');

// Engine globals exposed on window across public/js modules (see CLAUDE.md).
const engineGlobals = {
  THREE: 'readonly',
  builderScene: 'writable', builderCamera: 'writable', builderRenderer: 'writable',
  Supabase: 'readonly', supabase: 'readonly', io: 'readonly',
};

const hardErrors = {
  'no-dupe-keys': 'error',
  'no-dupe-args': 'error',
  'no-unreachable': 'error',
  'no-unsafe-negation': 'error',
  'no-cond-assign': ['error', 'always'],
  'no-constant-condition': ['error', { checkLoops: false }],
  'no-dupe-class-members': 'error',
  'no-func-assign': 'error',
  'no-import-assign': 'error',
  'no-obj-calls': 'error',
  'use-isnan': 'error',
};

// Browser-only globals that the `globals` package counts as valid Node globals
// (they exist on Node 21+) but DO NOT exist on this box's Node 20 runtime.
// Using them in server code is the exact bug that broke voice/WS (handler.js
// referenced WebSocket.OPEN -> ReferenceError on every voice message).
const serverForbiddenGlobals = [
  { name: 'WebSocket', message: 'Not available on this Node 20 runtime. Use the `ws` package export, or compare readyState === 1 (OPEN).' },
  { name: 'document', message: 'Browser-only — server code has no DOM.' },
  { name: 'window', message: 'Browser-only — use globalThis in server code.' },
  { name: 'localStorage', message: 'Browser-only — not available server-side.' },
  { name: 'navigator', message: 'Browser-only — not available server-side.' },
  { name: 'alert', message: 'Browser-only — not available server-side.' },
];

module.exports = [
  { ignores: ['node_modules/**', 'web/**', '_attic/**', '.attic/**', '_backups/**', 'public/vendor/**', 'public/lib/**', 'public/editor/**', 'public/lib/vendor/**', '**/*.min.js'] },

  // server/** + entrypoints — strict: undefined references are real bugs here.
  {
    files: ['server/**/*.js', 'server.js', 'test/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'commonjs',
      globals: { ...globals.node },
    },
    rules: {
      ...hardErrors,
      'no-undef': 'error',
      'no-restricted-globals': ['error', ...serverForbiddenGlobals],
    },
  },

  // test/**/*.mjs — ESM unit tests (e.g. tsl-preview, scene-manifest).
  {
    files: ['test/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      ...hardErrors,
      'no-undef': 'error',
    },
  },

  // public/** — browser, sprawling cross-module globals. Hard errors only;
  // no-undef OFF (cross-file window globals would flood). node --check still
  // gates syntax in the pre-commit hook.
  {
    files: ['public/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.worker, ...engineGlobals },
    },
    rules: { ...hardErrors },
  },

  // public/**/*.worker.js + *.module.js — browser ESM (module workers / ES-module scripts use
  // top-level import/export, which sourceType:'script' rejects). Same hard-errors-only strictness.
  {
    files: ['public/**/*.worker.js', 'public/**/*.module.js', 'public/lib/splatcanvas.js', 'public/lib/forge-splatpalette.js', 'public/forge/lib/shader-graph/*.js', 'public/assets/ingest.js', 'public/assets/provenance.js', 'public/assets/split.js', 'public/assets/studio.js'],   // splatcanvas/splatpalette + shader-graph = ES module (import/export), predates the *.module.js convention; the four public/assets/*.js are the store/vault browser ES modules (loaded via <script type="module">)
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.browser, ...globals.worker, ...engineGlobals },
    },
    rules: { ...hardErrors },
  },

  // mcp/** — our own Node ESM MCP servers (import/export, not require). Same strictness as
  // server/**: no-undef ON, real bugs here are real bugs.
  // no-cond-assign relaxed to default (except-parens): `while ((i = buf.indexOf(x)) >= 0)` is the
  // established, deliberate stdin/buffer-parsing idiom in this file — 'always' (server/**'s setting)
  // would flag it as if it were the accidental =/=== mistake the rule exists to catch.
  {
    files: ['mcp/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: {
      ...hardErrors,
      'no-cond-assign': 'error',
      'no-undef': 'error',
    },
  },

  // tools/** — Node ESM CLIs/headless-browser drivers. Hard errors only, no-undef OFF: several
  // (eyecheck/facecheck/objectcheck/...) embed `page.evaluate(() => { ...document... })` callback
  // bodies that run in the BROWSER, not Node — eslint can't see that context split, so no-undef
  // would flag legitimate `document`/`window` use as if it were real Node code. Same reasoning as
  // public/**'s no-undef-off, just for the opposite direction (Node file, browser-context snippets).
  {
    files: ['tools/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: { ...globals.node },
    },
    rules: { ...hardErrors, 'no-cond-assign': 'error' },
  },
];
