// agent-config.js — S1: Agent config schema + loader (sprint-001, ADR D2)
// Loads game-workspace/agents/<id>.json into a validated, isolated config.
// In-memory cache keyed by absolute path with mtime-based reload — lays the
// groundwork for runtime hot-swap (FR15). Schema mirrors the DreamBall .ball
// slots (look / feel / act / memory) so it is forward-compatible by construction
// (FR13). No file IO happens at module load, so load.test.js can require it freely.

const fs = require("fs");
const path = require("path");

const AGENTS_DIR = path.join(__dirname, "..", "..", "game-workspace", "agents");

// id -> json filename safety: no path traversal, no surprises.
const ID_RE = /^[a-zA-Z0-9._-]+$/;

class AgentConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = "AgentConfigError";
  }
}

function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

// Configs are pure JSON, so a JSON round-trip is a complete, safe deep clone.
// Returning clones is what guarantees agent-config isolation: a caller mutating
// the object it gets back can never poison the cache or another agent's config.
function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

// absPath -> { mtimeMs, config }
const _cache = new Map();

function validate(raw, id) {
  if (!isObject(raw)) {
    throw new AgentConfigError(`agent "${id}": config must be a JSON object`);
  }
  if (raw.id !== undefined && raw.id !== id) {
    throw new AgentConfigError(
      `agent "${id}": config.id "${raw.id}" does not match its filename`
    );
  }
  if (typeof raw.model !== "string" || !raw.model.trim()) {
    throw new AgentConfigError(
      `agent "${id}": required field "model" is missing or empty`
    );
  }
  if (!isObject(raw.personality) ||
      typeof raw.personality.system !== "string" ||
      !raw.personality.system.trim()) {
    throw new AgentConfigError(
      `agent "${id}": required field "personality.system" is missing or empty`
    );
  }
}

function normalizeFallback(fb) {
  if (!isObject(fb)) return { strategy: "static", lines: [] };
  return {
    strategy: typeof fb.strategy === "string" ? fb.strategy : "static",
    lines: Array.isArray(fb.lines)
      ? fb.lines.filter((l) => typeof l === "string")
      : [],
  };
}

// Build the full, defaulted schema. Required fields are already validated;
// every optional slot gets a stable default so downstream consumers (S2 runtime,
// client rendering) never have to guard for missing keys.
function normalize(raw, id) {
  const p = raw.personality;
  return {
    id,
    name: typeof raw.name === "string" && raw.name.trim() ? raw.name : id,
    model: raw.model,
    look: isObject(raw.look) ? raw.look : {},
    personality: {
      system: p.system,
      feel: typeof p.feel === "string" ? p.feel : "",
      act: typeof p.act === "string" ? p.act : "",
    },
    envPrompt: typeof raw.envPrompt === "string" ? raw.envPrompt : "",
    prefs: isObject(raw.prefs) ? raw.prefs : {},
    memory: isObject(raw.memory) ? raw.memory : {},
    fallback: normalizeFallback(raw.fallback),
  };
}

// Load and validate an agent config by id. Returns a deep clone of the cached,
// normalized config. Throws AgentConfigError with a clear, id-tagged message on
// any failure (missing file, bad JSON, missing/invalid required fields).
function loadAgentConfig(id, opts = {}) {
  if (typeof id !== "string" || !id.trim()) {
    throw new AgentConfigError("agent id must be a non-empty string");
  }
  if (!ID_RE.test(id)) {
    throw new AgentConfigError(`agent id "${id}" contains invalid characters`);
  }

  const dir = opts.dir || AGENTS_DIR;
  const abs = path.join(dir, `${id}.json`);

  let stat;
  try {
    stat = fs.statSync(abs);
  } catch (e) {
    throw new AgentConfigError(`agent "${id}": config not found at ${abs}`);
  }

  const cached = _cache.get(abs);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return clone(cached.config);
  }

  let text;
  try {
    text = fs.readFileSync(abs, "utf8");
  } catch (e) {
    throw new AgentConfigError(`agent "${id}": cannot read config — ${e.message}`);
  }

  let raw;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new AgentConfigError(`agent "${id}": invalid JSON — ${e.message}`);
  }

  validate(raw, id);
  const config = normalize(raw, id);
  _cache.set(abs, { mtimeMs: stat.mtimeMs, config });
  return clone(config);
}

function hasAgent(id, opts = {}) {
  if (typeof id !== "string" || !ID_RE.test(id)) return false;
  const dir = opts.dir || AGENTS_DIR;
  try {
    return fs.statSync(path.join(dir, `${id}.json`)).isFile();
  } catch (e) {
    return false;
  }
}

function listAgents(opts = {}) {
  const dir = opts.dir || AGENTS_DIR;
  let entries;
  try {
    entries = fs.readdirSync(dir);
  } catch (e) {
    return [];
  }
  return entries
    .filter((f) => f.endsWith(".json"))
    .map((f) => f.slice(0, -5))
    .filter((id) => ID_RE.test(id))
    .sort();
}

// Test/ops helper: drop the in-memory cache (whole, or a single id).
function clearCache(id, opts = {}) {
  if (id === undefined) {
    _cache.clear();
    return;
  }
  const dir = opts.dir || AGENTS_DIR;
  _cache.delete(path.join(dir, `${id}.json`));
}

module.exports = {
  AGENTS_DIR,
  AgentConfigError,
  loadAgentConfig,
  hasAgent,
  listAgents,
  clearCache,
};
