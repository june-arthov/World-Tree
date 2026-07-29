#!/usr/bin/env node
/* caveman-stats.mjs — REAL token usage + savings for the current session.
 *
 * Mechanism verified against upstream github.com/JuliusBrussee/caveman
 * (src/hooks/caveman-stats.js, src/hooks/caveman-statusline.sh) on 2026-07-17, so our state files
 * are byte-compatible with theirs and either statusline renders either implementation's numbers:
 *
 *   $CLAUDE_CONFIG_DIR/.caveman-active              — mode flag word (off|lite|full|ultra|…)
 *   $CLAUDE_CONFIG_DIR/.caveman-statusline-suffix    — pre-rendered savings string ("⛏  12.3k")
 *   $CLAUDE_CONFIG_DIR/.caveman-history.jsonl        — lifetime rows {ts,session,output_tokens,est_saved_tokens}
 *   $CLAUDE_CONFIG_DIR/projects/<slug>/<sessionId>.jsonl — the Claude Code transcript we read
 *
 * HONESTY RULES (upstream's, kept — they are the point):
 *   • Tokens are READ, never estimated: entry.message.usage.output_tokens from the transcript.
 *   • Only `full` has benchmark data (COMPRESSION.full = 0.65, mean over 10 tasks). lite / ultra /
 *     wenyan earn NO estimate — we print "no benchmark estimate" rather than invent a ratio.
 *   • Savings are OUTPUT tokens only. Input/cache usage is unchanged by caveman; never claim it.
 *   • If the mode for a span is unknown, those tokens are EXCLUDED, never guessed.
 *
 * Usage:
 *   node tools/caveman-stats.mjs                 # newest session in this project
 *   node tools/caveman-stats.mjs --session-file <path.jsonl>
 *   node tools/caveman-stats.mjs --no-write      # report only; don't touch state files
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

// ── verified constants (upstream values, quoted) ──────────────────────────────────────────────
const COMPRESSION = { full: 0.65 };          // ONLY measured mode (upstream: 10 tasks, sonnet-4)
const MODEL_OUTPUT_PRICE_PER_M = [           // most-specific prefix first; USD per 1M output tokens
  ['claude-opus-4-0', 75.00],
  ['claude-opus-4-1', 75.00],
  ['claude-opus-4-2025', 75.00],
  ['claude-opus-4', 25.00],
  ['claude-opus-5', 25.00],                  // our current tier (same list shape, our addition)
  ['claude-fable-5', 25.00],
  ['claude-sonnet-5', 15.00],
  ['claude-sonnet-4', 15.00],
  ['claude-haiku-4', 5.00],
  ['claude-3-5-sonnet', 15.00],
  ['claude-3-5-haiku', 4.00],
  ['claude-3-opus', 75.00],
];
const VALID_MODES = ['off', 'lite', 'full', 'ultra', 'wenyan-lite', 'wenyan', 'wenyan-full', 'wenyan-ultra'];

function priceForModel(model) {
  if (!model) return null;
  for (const [prefix, price] of MODEL_OUTPUT_PRICE_PER_M) if (model.startsWith(prefix)) return price;
  return null;
}
function configDir() { return process.env.CLAUDE_CONFIG_DIR || path.join(os.homedir(), '.claude'); }
function humanizeTokens(n) {
  if (n >= 1e6) return (n / 1e6).toFixed(1) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(1) + 'k';
  return String(n);
}
function formatUsd(a) { return a >= 0.01 ? `$${a.toFixed(3)}` : `$${a.toFixed(4)}`; }

// ── newest transcript under $CLAUDE_CONFIG_DIR/projects (recursive, mtime-ranked) ──
function newestSession(dir) {
  const projects = path.join(dir, 'projects');
  let best = null;
  const stack = [projects];
  while (stack.length) {
    const p = stack.pop();
    let st; try { st = fs.statSync(p); } catch { continue; }
    if (st.isDirectory()) { try { for (const c of fs.readdirSync(p)) stack.push(path.join(p, c)); } catch {} }
    else if (p.endsWith('.jsonl') && (!best || st.mtimeMs > best.mtime)) best = { file: p, mtime: st.mtimeMs };
  }
  return best && best.file;
}

// ── read the transcript: sum REAL usage; capture the model actually used ──
function parseSession(file) {
  const out = { outputTokens: 0, cacheReadTokens: 0, inputTokens: 0, turns: 0, model: null };
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return out; }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    const usage = e && e.message && e.message.usage;
    if (!usage) continue;
    out.outputTokens += usage.output_tokens || 0;
    out.inputTokens += usage.input_tokens || 0;
    out.cacheReadTokens += usage.cache_read_input_tokens || 0;
    out.turns++;
    if (e.message.model) out.model = e.message.model;
  }
  return out;
}

function readMode(dir) {
  const f = path.join(dir, '.caveman-active');
  try {
    if (fs.lstatSync(f).isSymbolicLink()) return null;               // symlink → refuse (upstream hardening)
    const raw = fs.readFileSync(f, 'utf8').slice(0, 64).trim().toLowerCase().replace(/[^a-z0-9-]/g, '');
    return VALID_MODES.includes(raw) ? raw : null;
  } catch { return null; }
}
// write a state file only when it is not a symlink (a local attacker could otherwise clobber a target)
function safeWrite(file, contents) {
  try { if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink()) return false; } catch { return false; }
  try { fs.writeFileSync(file, contents, { mode: 0o600 }); return true; } catch { return false; }
}
function aggregateHistory(file) {
  let outputTokens = 0, estSavedTokens = 0, rows = 0;
  let text; try { text = fs.readFileSync(file, 'utf8'); } catch { return { outputTokens, estSavedTokens, rows }; }
  for (const line of text.split('\n')) {
    if (!line.trim()) continue;
    let e; try { e = JSON.parse(line); } catch { continue; }
    outputTokens += e.output_tokens || 0;
    estSavedTokens += e.est_saved_tokens || 0;
    rows++;
  }
  return { outputTokens, estSavedTokens, rows };
}

// ── main ──
const args = process.argv.slice(2);
const noWrite = args.includes('--no-write');
const sfIdx = args.indexOf('--session-file');
const dir = configDir();
const sessionFile = sfIdx >= 0 ? args[sfIdx + 1] : newestSession(dir);

if (!sessionFile || !fs.existsSync(sessionFile)) {
  console.log('caveman-stats: no session transcript found under ' + path.join(dir, 'projects'));
  process.exit(0);
}
const s = parseSession(sessionFile);
const mode = readMode(dir) || 'full';            // CLAUDE.md law: this repo runs caveman full by default
const ratio = COMPRESSION[mode];
const price = priceForModel(s.model);
const sessionId = path.basename(sessionFile, '.jsonl');

let estSavedTokens = 0, estSavedUsd = 0;
if (ratio != null && s.outputTokens > 0) {
  estSavedTokens = Math.round(s.outputTokens / (1 - ratio)) - s.outputTokens;   // upstream formula, verbatim
  if (price) estSavedUsd = (estSavedTokens / 1e6) * price;
}

// Attribution basis. Upstream keeps a .caveman-mode-log.jsonl of transitions and attributes each
// message's tokens to the mode live at that moment; spans with no known mode are EXCLUDED, never
// guessed. We do not write that log yet, so the only honest label for a whole-session figure is
// "assumed-uniform" — say so out loud rather than presenting it as measured attribution.
const modeLogPath = path.join(dir, '.caveman-mode-log.jsonl');
const hasModeLog = fs.existsSync(modeLogPath);

const hist = aggregateHistory(path.join(dir, '.caveman-history.jsonl'));
const lifeTokens = hist.estSavedTokens + estSavedTokens;

const L = [];
L.push('⛏  CAVEMAN STATS — session ' + sessionId.slice(0, 8));
L.push('mode:                  ' + mode + (ratio == null ? '  (no benchmark data for this level)' : ''));
L.push('model:                  ' + (s.model || 'unknown'));
L.push('turns:                  ' + s.turns.toLocaleString());
L.push('output tokens (real):   ' + s.outputTokens.toLocaleString());
L.push('input tokens (real):    ' + s.inputTokens.toLocaleString() + '   cache read: ' + s.cacheReadTokens.toLocaleString());
if (ratio != null) {
  L.push('verbose equivalent:     ' + Math.round(s.outputTokens / (1 - ratio)).toLocaleString() + '   (at ' + Math.round(ratio * 100) + '% measured reduction)');
  L.push('est. tokens saved:      ' + estSavedTokens.toLocaleString());
  if (estSavedUsd > 0) L.push('est. saved (USD):       ~' + formatUsd(estSavedUsd) + '   (output pricing for ' + s.model + ')');
} else {
  L.push('est. tokens saved:      no benchmark estimate for mode "' + mode + '" — not guessed');
}
if (hist.rows) L.push('lifetime saved:         ' + lifeTokens.toLocaleString() + ' tokens over ' + (hist.rows + 1) + ' sessions');
L.push('');
L.push('basis: ' + (hasModeLog
  ? 'per-message attribution from .caveman-mode-log.jsonl'
  : 'ASSUMED-UNIFORM — no .caveman-mode-log.jsonl, so every token is credited to "' + mode + '".'
    + '\n       If part of the session was NOT in caveman, the saved figure is overstated.'));
L.push('Savings are OUTPUT tokens only — input/cache usage is unchanged by caveman.');
L.push('Ratio from upstream benchmarks/ (mean per-task, 10 tasks); only `full` is measured.');
console.log(L.join('\n'));

if (!noWrite) {
  // append this session's row (replace any prior row for the same session id)
  const histPath = path.join(dir, '.caveman-history.jsonl');
  let keep = [];
  try {
    keep = fs.readFileSync(histPath, 'utf8').split('\n').filter(l => {
      if (!l.trim()) return false;
      try { return JSON.parse(l).session !== sessionId; } catch { return false; }
    });
  } catch {}
  keep.push(JSON.stringify({ ts: new Date().toISOString(), session: sessionId, mode, model: s.model, output_tokens: s.outputTokens, est_saved_tokens: estSavedTokens }));
  safeWrite(histPath, keep.join('\n') + '\n');
  // pre-render the statusline suffix so the badge never shells out to node per keystroke
  const total = aggregateHistory(histPath).estSavedTokens;
  safeWrite(path.join(dir, '.caveman-statusline-suffix'), total > 0 ? '⛏  ' + humanizeTokens(total) : '');
}
