// agent-runtime.js — S2: resolve + execute runtime, the single inference entry
// point (sprint-001, ADRs D1 + D3).
//
//   resolve(agentId)            -> validated, normalized config (via S1 loader)
//   execute(agentId, input, ctx) -> { text, fallback, agentId } from the model
//
// Prompt composition is a FIXED, boundary-preserving order (D3):
//   system( personality.system + feel + act )  ->  envPrompt (env overlay)
//   ->  runtime context (per-agent history, oldest-first truncated to a token cap)
//   ->  user input (kept in the user turn, NEVER merged into the system layer)
//
// History is kept per (agentId, session) so agents hold multi-turn conversations.
// This module does no IO at import time (load.test.js requires it freely).
// NOTE: the reliability/fallback wrapper (never crash the WS handler) is S3 (D4);
// here execute() throws on inference failure so S3 can wrap it cleanly.

const Anthropic = require("@anthropic-ai/sdk");
const { loadAgentConfig } = require("./agent-config");

const DEFAULT_CONTEXT_TOKENS = 3000;
const DEFAULT_MAX_TOKENS = 500;
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_FALLBACK = "…";

// ── Anthropic client (lazy, injectable for tests) ───────────────────────────
let _client = null;
function getClient() {
  if (_client) return _client;
  const key = process.env.ANTHROPIC_API_KEY;
  if (key && key.length > 10) {
    _client = new Anthropic({ apiKey: key });
  }
  return _client;
}
// Test/ops seam: inject a stub client, or null to reset to lazy real-client.
function setClient(client) {
  _client = client;
}

// ── DeepSeek (the live brain) — "surpass Fable" routing ────────────────────
// The Anthropic key has no credits, so the OpenAI-compatible DeepSeek endpoint
// is now the primary inference path; Anthropic remains the fallback (and the
// hermetic test path via setClient). Per-agent overrides: LLM_KEY_<AGENT> /
// LLM_MODEL_<AGENT> / LLM_BASE_URL_<AGENT> win over the shared LLM_* — the same
// contract agent-brain.js and brain.js already trust.
function deepSeekConfigured() {
  return !!(process.env.LLM_BASE_URL && process.env.LLM_KEY);
}

async function askDeepSeek(agentId, systemText, messages, maxTokens) {
  const A = String(agentId || "").toUpperCase().replace(/[^A-Z0-9_]/g, "");
  const base = (process.env["LLM_BASE_URL_" + A] || process.env.LLM_BASE_URL || "").replace(/\/$/, "");
  const key = process.env["LLM_KEY_" + A] || process.env.LLM_KEY || "";
  const model = process.env["LLM_MODEL_" + A] || process.env.LLM_MODEL || "deepseek-chat";
  if (!base || !key) throw new Error("no DeepSeek endpoint");
  const r = await fetch(base + "/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: "Bearer " + key },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      messages: [{ role: "system", content: systemText }].concat(messages),
    }),
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
  });
  if (!r.ok) throw new Error("DeepSeek " + r.status);
  const j = await r.json();
  const text = String((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || "").trim();
  if (!text) throw new Error("DeepSeek empty reply");
  const u = j.usage || {};
  return {
    text,
    usage: {
      inputTokens: u.prompt_tokens || 0,
      outputTokens: u.completion_tokens || 0,
      totalTokens: u.total_tokens || 0,
    },
  };
}

// ── Per-(agent, session) conversation history ───────────────────────────────
const _history = new Map(); // "agentId::session" -> [{role, content}, ...]
function historyKey(agentId, session) {
  return `${agentId}::${session || "default"}`;
}
function getHistory(agentId, session) {
  return _history.get(historyKey(agentId, session)) || [];
}
function appendTurn(agentId, session, userText, assistantText) {
  const key = historyKey(agentId, session);
  const h = _history.get(key) || [];
  h.push({ role: "user", content: userText });
  h.push({ role: "assistant", content: assistantText });
  _history.set(key, h);
}
function clearHistory(agentId, session) {
  if (agentId === undefined) {
    _history.clear();
    return;
  }
  if (session === undefined) {
    for (const k of [..._history.keys()]) {
      if (k.startsWith(`${agentId}::`)) _history.delete(k);
    }
    return;
  }
  _history.delete(historyKey(agentId, session));
}

// ── Token budgeting (cheap heuristic — ~4 chars/token) ──────────────────────
function estimateTokens(s) {
  return Math.ceil(((s == null ? "" : String(s)).length) / 4);
}
function messagesTokens(systemText, messages) {
  let t = estimateTokens(systemText);
  for (const m of messages) {
    t += estimateTokens(typeof m.content === "string" ? m.content : JSON.stringify(m.content));
  }
  return t;
}

// ── Composition (D3) ────────────────────────────────────────────────────────
// System layer: personality first, then the environment overlay. The env
// overlay may be supplied at call time (ctx.envPrompt — e.g. the room's prompt,
// or Merlin's live project-structure) and falls back to the config's envPrompt.
// ctx.roomContext is environment-derived runtime context and is safe in the
// system layer; user input is the only thing that must stay out of it.
function composeSystem(cfg, ctx = {}) {
  const p = cfg.personality || {};
  const env = ctx.envPrompt !== undefined ? ctx.envPrompt : cfg.envPrompt;
  const parts = [p.system, p.feel, p.act, env, ctx.roomContext];
  return parts.filter((s) => typeof s === "string" && s.trim()).join("\n\n");
}

// Build the messages array: prior history (oldest-first truncated to fit the
// token cap) followed by the current user turn. The user turn is always kept;
// only history is dropped. A leading assistant turn (left by truncation) is
// also dropped so the transcript always starts with a user turn.
function composeMessages(history, input, systemText, cap) {
  const userTurn = { role: "user", content: input };
  let h = history.slice();
  while (h.length && messagesTokens(systemText, [...h, userTurn]) > cap) {
    h.shift();
  }
  while (h.length && h[0].role !== "user") {
    h.shift();
  }
  return [...h, userTurn];
}

function contextCap(cfg) {
  const m = cfg.memory || {};
  const p = cfg.prefs || {};
  return numOr(m.maxContextTokens, numOr(p.maxContextTokens, DEFAULT_CONTEXT_TOKENS));
}

function numOr(v, dflt) {
  return typeof v === "number" && isFinite(v) && v > 0 ? v : dflt;
}

function buildParams(cfg, systemText, messages) {
  const prefs = cfg.prefs || {};
  const params = {
    model: cfg.model,
    max_tokens: numOr(prefs.maxTokens, DEFAULT_MAX_TOKENS),
    system: systemText,
    messages,
  };
  // Carry forward Merlin's snappy-NPC tuning when configured (D1 behavior parity).
  if (prefs.thinking === "disabled" || prefs.thinking === false) {
    params.thinking = { type: "disabled" };
  }
  if (typeof prefs.effort === "string" && prefs.effort) {
    params.output_config = { effort: prefs.effort };
  }
  return params;
}

function extractText(msg) {
  if (msg && Array.isArray(msg.content)) {
    const block = msg.content.find((b) => b && b.type === "text" && typeof b.text === "string");
    if (block) return block.text;
    if (msg.content[0] && typeof msg.content[0].text === "string") return msg.content[0].text;
  }
  return "";
}

// Token usage from the API response when present, else estimated (S5).
function extractUsage(msg, systemText, messages, text) {
  const u = msg && msg.usage;
  const input = u && typeof u.input_tokens === "number"
    ? u.input_tokens : messagesTokens(systemText, messages);
  const output = u && typeof u.output_tokens === "number"
    ? u.output_tokens : estimateTokens(text);
  return { inputTokens: input, outputTokens: output, totalTokens: input + output };
}

// ── Observability & cost floor (S5, ADR D4) ─────────────────────────────────
// A per-day token/call counter and a configurable ceiling. When the ceiling is
// exceeded every agent trips to fallback (full cost system deferred). Each
// inference emits a structured log line. Ceilings default to 0 (unlimited)
// unless AGENT_DAILY_TOKEN_CEILING / AGENT_DAILY_CALL_CEILING are set.
const _usage = { day: null, tokens: 0, calls: 0 };
let _tokenCeiling = numEnv("AGENT_DAILY_TOKEN_CEILING");
let _callCeiling = numEnv("AGENT_DAILY_CALL_CEILING");
let _logger = (line) => console.log("[agent-runtime]", JSON.stringify(line));

function numEnv(name) {
  const n = parseInt(process.env[name], 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
function utcDay() {
  return new Date().toISOString().slice(0, 10);
}
function rollDay() {
  const d = utcDay();
  if (_usage.day !== d) {
    _usage.day = d;
    _usage.tokens = 0;
    _usage.calls = 0;
  }
}
function ceilingTripped() {
  rollDay();
  if (_tokenCeiling > 0 && _usage.tokens >= _tokenCeiling) return true;
  if (_callCeiling > 0 && _usage.calls >= _callCeiling) return true;
  return false;
}
function recordUsage(tokens) {
  rollDay();
  _usage.calls += 1;
  _usage.tokens += tokens > 0 ? tokens : 0;
}
function setCeiling(opts = {}) {
  if (opts.tokens !== undefined) _tokenCeiling = opts.tokens > 0 ? opts.tokens : 0;
  if (opts.calls !== undefined) _callCeiling = opts.calls > 0 ? opts.calls : 0;
}
function resetUsage() {
  _usage.day = utcDay();
  _usage.tokens = 0;
  _usage.calls = 0;
}
function getUsage() {
  rollDay();
  return { day: _usage.day, tokens: _usage.tokens, calls: _usage.calls };
}
function setLogger(fn) {
  if (typeof fn === "function") _logger = fn;
}
function logInference(line) {
  try {
    _logger(line);
  } catch (e) {
    /* logging must never break inference */
  }
}

// ── Public API ──────────────────────────────────────────────────────────────
function resolve(agentId, opts = {}) {
  return loadAgentConfig(agentId, opts);
}

// The single inference entry point. ctx fields (all optional):
//   session/user/username — conversation partition key
//   envPrompt             — environment overlay (overrides config.envPrompt)
//   roomContext           — extra environment-derived runtime context
//   dir                   — config dir override (testing)
//   record                — when false, do not persist this turn to history
async function execute(agentId, input, ctx = {}) {
  const cfg = resolve(agentId, { dir: ctx.dir });
  const session = ctx.session || ctx.user || ctx.username || "default";

  const systemText = composeSystem(cfg, ctx);
  const history = getHistory(agentId, session);
  const messages = composeMessages(history, input, systemText, contextCap(cfg));

  let text, usage;
  // DeepSeek (the live brain) first when configured; Anthropic is the fallback.
  if (deepSeekConfigured()) {
    try {
      const out = await askDeepSeek(agentId, systemText, messages, numOr((cfg.prefs || {}).maxTokens, DEFAULT_MAX_TOKENS));
      text = out.text;
      usage = out.usage;
    } catch (e) {
      console.error("[agent-runtime] deepseek failed, falling back to anthropic:", e.message);
    }
  }
  if (typeof text !== "string") {
    const client = getClient();
    if (!client) {
      const err = new Error(`agent "${agentId}": no LLM client (DeepSeek unconfigured + ANTHROPIC_API_KEY missing)`);
      err.code = "NO_CLIENT";
      throw err;
    }
    const msg = await client.messages.create(buildParams(cfg, systemText, messages));
    text = extractText(msg);
    usage = extractUsage(msg, systemText, messages, text);
  }

  if (ctx.record !== false) {
    appendTurn(agentId, session, input, text);
  }
  return { text, fallback: false, agentId, usage };
}

// ── Reliability & fallback (S3, ADR D4) ─────────────────────────────────────
// The WS-facing entry point. executeSafe NEVER throws: any inference failure
// (error, timeout, rate-limit, cost ceiling, even a missing config) degrades to
// the agent's fallback. This is the exact crash class that previously took down
// the WebSocket handler — it must die here, not upstream.

function withTimeout(promise, ms) {
  if (!ms || ms <= 0) return promise;
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const e = new Error(`inference timed out after ${ms}ms`);
      e.code = "TIMEOUT";
      reject(e);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Choose a fallback response. Priority: per-call override (ctx.fallback, used by
// the Merlin shim to keep its keyword-aware fallback) -> config fallback lines
// -> a generic default. Never throws.
function pickFallback(cfg, input, ctx = {}, err) {
  if (typeof ctx.fallback === "function") {
    try {
      const r = ctx.fallback(input, ctx, err);
      if (typeof r === "string" && r) return r;
    } catch (e) {
      /* fall through to config/default */
    }
  }
  if (typeof ctx.fallback === "string" && ctx.fallback) return ctx.fallback;
  const fb = (cfg && cfg.fallback) || {};
  if (Array.isArray(fb.lines) && fb.lines.length) return fb.lines[0];
  return DEFAULT_FALLBACK;
}

async function executeSafe(agentId, input, ctx = {}) {
  const t0 = Date.now();
  const fellBack = (text, error) => {
    logInference({ agentId, tokens: 0, latencyMs: Date.now() - t0, fallback: true, error });
    return { text, fallback: true, agentId, error, usage: { totalTokens: 0 } };
  };

  // Resolve up front so we can fall back even when inference is skipped/failed.
  let cfg = null;
  try {
    cfg = resolve(agentId, { dir: ctx.dir });
  } catch (e) {
    // Missing/invalid config still degrades gracefully rather than crashing.
    return fellBack(pickFallback(null, input, ctx, e), e.code || "NO_CONFIG");
  }

  // Cost-ceiling gate (S5). ctx.costCeilingTripped overrides when provided;
  // otherwise the runtime's own daily counter decides. When tripped we skip
  // inference entirely and serve the fallback.
  let tripped;
  if (ctx.costCeilingTripped !== undefined) {
    tripped = typeof ctx.costCeilingTripped === "function"
      ? ctx.costCeilingTripped(agentId) : ctx.costCeilingTripped;
  } else {
    tripped = ceilingTripped();
  }
  if (tripped) {
    return fellBack(pickFallback(cfg, input, ctx), "CEILING");
  }

  const prefs = cfg.prefs || {};
  const timeoutMs = numOr(ctx.timeoutMs, numOr(prefs.timeoutMs, DEFAULT_TIMEOUT_MS));
  try {
    const result = await withTimeout(execute(agentId, input, ctx), timeoutMs);
    const tokens = (result.usage && result.usage.totalTokens) || 0;
    recordUsage(tokens);
    logInference({ agentId, tokens, latencyMs: Date.now() - t0, fallback: false });
    return result;
  } catch (e) {
    return fellBack(pickFallback(cfg, input, ctx, e), e.code || e.message);
  }
}

module.exports = {
  resolve,
  execute,
  executeSafe,
  getClient,
  setClient,
  clearHistory,
  getHistory,
  // observability & cost floor (S5)
  setCeiling,
  getUsage,
  resetUsage,
  setLogger,
  // exposed for unit tests
  _internals: {
    composeSystem,
    composeMessages,
    estimateTokens,
    messagesTokens,
    buildParams,
    contextCap,
    withTimeout,
    pickFallback,
    extractUsage,
    ceilingTripped,
    DEFAULT_CONTEXT_TOKENS,
    DEFAULT_MAX_TOKENS,
    DEFAULT_TIMEOUT_MS,
    DEFAULT_FALLBACK,
  },
};
