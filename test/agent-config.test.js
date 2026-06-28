// agent-config.test.js — S1 unit tests (test:thorough)
// Covers: valid load + full normalized schema, required-field rejection with
// clear errors, missing-file + bad-JSON rejection, two-agent isolation, and
// mtime-based reload. Uses a private temp dir per test so nothing touches the
// real game-workspace/agents/.

const { test } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const {
  loadAgentConfig,
  AgentConfigError,
  hasAgent,
  listAgents,
  clearCache,
} = require("../server/services/agent-config");

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agent-config-"));
}

function writeAgent(dir, id, obj) {
  fs.writeFileSync(path.join(dir, `${id}.json`), JSON.stringify(obj, null, 2));
}

function validAgent(over = {}) {
  return {
    model: "claude-sonnet-4-6",
    personality: { system: "You are a test agent." },
    ...over,
  };
}

test("loads a valid config and normalizes the full schema", () => {
  const dir = tmpDir();
  writeAgent(dir, "star", {
    name: "Star",
    model: "claude-sonnet-4-6",
    look: { mesh: "star.glb", color: "#ffd700" },
    personality: { system: "You are Star.", feel: "warm", act: "twinkle" },
    envPrompt: "You are in the dojo.",
    prefs: { radius: 3 },
    memory: { window: 10 },
    fallback: { strategy: "static", lines: ["...", 42, "shine on"] },
  });

  const cfg = loadAgentConfig("star", { dir });
  assert.equal(cfg.id, "star");
  assert.equal(cfg.name, "Star");
  assert.equal(cfg.model, "claude-sonnet-4-6");
  assert.deepEqual(cfg.look, { mesh: "star.glb", color: "#ffd700" });
  assert.deepEqual(cfg.personality, {
    system: "You are Star.",
    feel: "warm",
    act: "twinkle",
  });
  assert.equal(cfg.envPrompt, "You are in the dojo.");
  assert.deepEqual(cfg.prefs, { radius: 3 });
  assert.deepEqual(cfg.memory, { window: 10 });
  // non-string fallback lines are filtered out
  assert.deepEqual(cfg.fallback, { strategy: "static", lines: ["...", "shine on"] });
});

test("applies defaults for optional slots", () => {
  const dir = tmpDir();
  writeAgent(dir, "min", validAgent());
  const cfg = loadAgentConfig("min", { dir });
  assert.equal(cfg.name, "min"); // defaults to id
  assert.deepEqual(cfg.look, {});
  assert.equal(cfg.personality.feel, "");
  assert.equal(cfg.personality.act, "");
  assert.equal(cfg.envPrompt, "");
  assert.deepEqual(cfg.prefs, {});
  assert.deepEqual(cfg.memory, {});
  assert.deepEqual(cfg.fallback, { strategy: "static", lines: [] });
});

test("rejects missing required field 'model' with a clear error", () => {
  const dir = tmpDir();
  writeAgent(dir, "nomodel", { personality: { system: "hi" } });
  assert.throws(
    () => loadAgentConfig("nomodel", { dir }),
    (e) => e instanceof AgentConfigError && /model.*missing or empty/.test(e.message)
  );
});

test("rejects missing required field 'personality.system'", () => {
  const dir = tmpDir();
  writeAgent(dir, "nosys", { model: "m", personality: { feel: "x" } });
  assert.throws(
    () => loadAgentConfig("nosys", { dir }),
    (e) => e instanceof AgentConfigError && /personality\.system/.test(e.message)
  );
});

test("rejects a config whose id does not match its filename", () => {
  const dir = tmpDir();
  writeAgent(dir, "alpha", validAgent({ id: "beta" }));
  assert.throws(
    () => loadAgentConfig("alpha", { dir }),
    (e) => e instanceof AgentConfigError && /does not match/.test(e.message)
  );
});

test("rejects a missing file with a clear error", () => {
  const dir = tmpDir();
  assert.throws(
    () => loadAgentConfig("ghost", { dir }),
    (e) => e instanceof AgentConfigError && /not found/.test(e.message)
  );
});

test("rejects invalid JSON", () => {
  const dir = tmpDir();
  fs.writeFileSync(path.join(dir, "broken.json"), "{ not json ");
  assert.throws(
    () => loadAgentConfig("broken", { dir }),
    (e) => e instanceof AgentConfigError && /invalid JSON/.test(e.message)
  );
});

test("rejects an id with path-traversal characters", () => {
  const dir = tmpDir();
  assert.throws(
    () => loadAgentConfig("../secrets", { dir }),
    (e) => e instanceof AgentConfigError && /invalid characters/.test(e.message)
  );
});

test("two agents' configs are isolated — editing one cannot change the other", () => {
  const dir = tmpDir();
  writeAgent(dir, "a", validAgent({ name: "A", prefs: { x: 1 } }));
  writeAgent(dir, "b", validAgent({ name: "B", prefs: { x: 2 } }));

  const a = loadAgentConfig("a", { dir });
  const b = loadAgentConfig("b", { dir });

  // Mutate a's returned object aggressively.
  a.name = "MUTATED";
  a.prefs.x = 999;
  a.personality.system = "hacked";
  a.fallback.lines.push("garbage");

  // b is untouched...
  assert.equal(b.name, "B");
  assert.equal(b.prefs.x, 2);

  // ...and a fresh reload of a is untouched too (cache wasn't poisoned).
  const a2 = loadAgentConfig("a", { dir });
  assert.equal(a2.name, "A");
  assert.equal(a2.prefs.x, 1);
  assert.equal(a2.personality.system, "You are a test agent.");
  assert.deepEqual(a2.fallback.lines, []);
});

test("reloads when the file's mtime changes", () => {
  const dir = tmpDir();
  writeAgent(dir, "live", validAgent({ name: "v1" }));
  assert.equal(loadAgentConfig("live", { dir }).name, "v1");

  // Rewrite and force a strictly-later mtime so the change is unambiguous.
  writeAgent(dir, "live", validAgent({ name: "v2" }));
  const future = new Date(Date.now() + 5000);
  fs.utimesSync(path.join(dir, "live.json"), future, future);

  assert.equal(loadAgentConfig("live", { dir }).name, "v2");
});

test("hasAgent and listAgents reflect the directory", () => {
  const dir = tmpDir();
  writeAgent(dir, "zeta", validAgent());
  writeAgent(dir, "alpha", validAgent());
  assert.equal(hasAgent("zeta", { dir }), true);
  assert.equal(hasAgent("nope", { dir }), false);
  assert.equal(hasAgent("../x", { dir }), false);
  assert.deepEqual(listAgents({ dir }), ["alpha", "zeta"]);
});

test("clearCache forces a re-read on next load", () => {
  const dir = tmpDir();
  writeAgent(dir, "c", validAgent({ name: "first" }));
  assert.equal(loadAgentConfig("c", { dir }).name, "first");
  // Overwrite WITHOUT bumping mtime forward would normally hit cache; clearing
  // the cache must force a fresh read regardless.
  writeAgent(dir, "c", validAgent({ name: "second" }));
  clearCache("c", { dir });
  assert.equal(loadAgentConfig("c", { dir }).name, "second");
});
