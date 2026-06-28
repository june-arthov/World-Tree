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
  { ignores: ['node_modules/**', 'web/**', '_attic/**', '.attic/**', '_backups/**', 'public/vendor/**', 'public/lib/**', 'public/farmforge/lib/vendor/**', '**/*.min.js'] },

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
];
