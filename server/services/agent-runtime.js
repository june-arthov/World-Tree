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

  const client = getClient();
  if (!client) {
    const err = new Error(`agent "${agentId}": no Anthropic client (ANTHROPIC_API_KEY missing)`);
    err.code = "NO_CLIENT";
    throw err;
  }

  const msg = await client.messages.create(buildParams(cfg, systemText, messages));
  const text = extractText(msg);

  if (ctx.record !== false) {
    appendTurn(agentId, session, input, text);
  }
  return { text, fallback: false, agentId };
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
  // Resolve up front so we can fall back even when inference is skipped/failed.
  let cfg = null;
  try {
    cfg = resolve(agentId, { dir: ctx.dir });
  } catch (e) {
    // Missing/invalid config still degrades gracefully rather than crashing.
    return {
      text: pickFallback(null, input, ctx, e),
      fallback: true,
      agentId,
      error: e.code || "NO_CONFIG",
    };
  }

  // Cost-ceiling / disabled gate (S5 wires the real daily counter through this
  // seam). When tripped we skip inference entirely and serve the fallback.
  const tripped = typeof ctx.costCeilingTripped === "function"
    ? ctx.costCeilingTripped(agentId)
    : ctx.costCeilingTripped;
  if (tripped) {
    return { text: pickFallback(cfg, input, ctx), fallback: true, agentId, error: "CEILING" };
  }

  const prefs = cfg.prefs || {};
  const timeoutMs = numOr(ctx.timeoutMs, numOr(prefs.timeoutMs, DEFAULT_TIMEOUT_MS));
  try {
    return await withTimeout(execute(agentId, input, ctx), timeoutMs);
  } catch (e) {
    return {
      text: pickFallback(cfg, input, ctx, e),
      fallback: true,
      agentId,
      error: e.code || e.message,
    };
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
    DEFAULT_CONTEXT_TOKENS,
    DEFAULT_MAX_TOKENS,
    DEFAULT_TIMEOUT_MS,
    DEFAULT_FALLBACK,
  },
};
