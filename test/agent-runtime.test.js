// agent-runtime.test.js — S2 unit tests (test:thorough), hermetic.
// The Anthropic client is stubbed via setClient(), so the gate never makes a
// live API call. The real execute('merlin','hi') round-trip is verified once
// out-of-band (see bead vbt.6 note) to keep the suite fast and free.

const { test, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const rt = require("../server/services/agent-runtime");
const { resolve, execute, setClient, clearHistory, _internals } = rt;

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agent-runtime-"));
}
function writeAgent(dir, id, obj) {
  fs.writeFileSync(
    path.join(dir, `${id}.json`),
    JSON.stringify({
      model: "claude-sonnet-4-6",
      personality: { system: "You are Test." },
      ...obj,
    }, null, 2)
  );
}
function stubClient(reply) {
  const calls = [];
  return {
    calls,
    messages: {
      create: async (params) => {
        calls.push(params);
        const text = typeof reply === "function" ? reply(params) : reply;
        return { content: [{ type: "text", text }] };
      },
    },
  };
}

beforeEach(() => {
  clearHistory();
  setClient(null);
});

test("composeSystem orders personality then env overlay; user input excluded", () => {
  const cfg = {
    personality: { system: "CORE", feel: "FEEL", act: "ACT" },
    envPrompt: "ENV",
  };
  const s = _internals.composeSystem(cfg, { roomContext: "ROOM" });
  assert.equal(s, "CORE\n\nFEEL\n\nACT\n\nENV\n\nROOM");
  assert.ok(!s.includes("USER_INPUT"));
});

test("ctx.envPrompt overrides the config's envPrompt", () => {
  const cfg = { personality: { system: "CORE" }, envPrompt: "CONFIG_ENV" };
  assert.equal(_internals.composeSystem(cfg, {}), "CORE\n\nCONFIG_ENV");
  assert.equal(_internals.composeSystem(cfg, { envPrompt: "RUNTIME_ENV" }), "CORE\n\nRUNTIME_ENV");
});

test("execute returns the model reply and records the turn", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t", {});
  setClient(stubClient("hello back"));

  const out = await execute("t", "hi", { dir, session: "s1" });
  assert.equal(out.text, "hello back");
  assert.equal(out.fallback, false);
  assert.equal(out.agentId, "t");

  const hist = rt.getHistory("t", "s1");
  assert.deepEqual(hist, [
    { role: "user", content: "hi" },
    { role: "assistant", content: "hello back" },
  ]);
});

test("composition order: history precedes the current user turn", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t", { personality: { system: "CORE" } });
  const client = stubClient("ok");
  setClient(client);

  await execute("t", "first", { dir, session: "s" });
  await execute("t", "second", { dir, session: "s" });

  const lastCall = client.calls[client.calls.length - 1];
  assert.equal(lastCall.system, "CORE");
  assert.deepEqual(lastCall.messages, [
    { role: "user", content: "first" },
    { role: "assistant", content: "ok" },
    { role: "user", content: "second" },
  ]);
});

test("history is partitioned per session", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t", {});
  setClient(stubClient("r"));

  await execute("t", "alice-msg", { dir, session: "alice" });
  await execute("t", "bob-msg", { dir, session: "bob" });

  assert.equal(rt.getHistory("t", "alice").length, 2);
  assert.equal(rt.getHistory("t", "bob").length, 2);
  assert.equal(rt.getHistory("t", "alice")[0].content, "alice-msg");
  assert.equal(rt.getHistory("t", "bob")[0].content, "bob-msg");
});

test("context is truncated oldest-first to the token cap, keeping the user turn", () => {
  // cap small enough that only the most recent history survives.
  const long = "x".repeat(400); // ~100 tokens each
  const history = [
    { role: "user", content: long + " OLDEST" },
    { role: "assistant", content: long + " a1" },
    { role: "user", content: long + " MIDDLE" },
    { role: "assistant", content: long + " a2" },
  ];
  const msgs = _internals.composeMessages(history, "NEWEST", "SYS", 160);
  // oldest pair dropped; final user turn always present
  assert.equal(msgs[msgs.length - 1].content, "NEWEST");
  assert.ok(!msgs.some((m) => m.content.includes("OLDEST")));
  // never starts with an assistant turn
  assert.equal(msgs[0].role, "user");
});

test("truncation guards against a leading assistant turn", () => {
  const long = "y".repeat(400);
  const history = [
    { role: "user", content: long + " u0" },
    { role: "assistant", content: long + " STRANDED" }, // would be left first
    { role: "user", content: long + " u1" },
    { role: "assistant", content: long + " a1" },
  ];
  const msgs = _internals.composeMessages(history, "now", "S", 200);
  assert.equal(msgs[0].role, "user");
  assert.ok(!msgs.some((m) => m.content.includes("STRANDED")));
});

test("execute throws NO_CLIENT when no Anthropic client is available", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t", {});
  setClient(null);
  await assert.rejects(
    () => execute("t", "hi", { dir }),
    (e) => e.code === "NO_CLIENT"
  );
});

test("buildParams carries model, max_tokens, and Merlin's thinking/effort tuning", () => {
  const cfg = {
    model: "claude-sonnet-4-6",
    prefs: { maxTokens: 500, thinking: "disabled", effort: "low" },
  };
  const p = _internals.buildParams(cfg, "SYS", [{ role: "user", content: "x" }]);
  assert.equal(p.model, "claude-sonnet-4-6");
  assert.equal(p.max_tokens, 500);
  assert.deepEqual(p.thinking, { type: "disabled" });
  assert.deepEqual(p.output_config, { effort: "low" });
});

test("buildParams omits thinking/effort when not configured", () => {
  const p = _internals.buildParams({ model: "m", prefs: {} }, "S", []);
  assert.equal(p.max_tokens, _internals.DEFAULT_MAX_TOKENS);
  assert.ok(!("thinking" in p));
  assert.ok(!("output_config" in p));
});

test("contextCap reads memory/prefs, falling back to the default", () => {
  assert.equal(_internals.contextCap({ memory: { maxContextTokens: 1234 } }), 1234);
  assert.equal(_internals.contextCap({ prefs: { maxContextTokens: 777 } }), 777);
  assert.equal(_internals.contextCap({}), _internals.DEFAULT_CONTEXT_TOKENS);
});

test("resolve returns a validated config via the S1 loader", () => {
  const dir = tmpDir();
  writeAgent(dir, "sage", { name: "Sage" });
  const cfg = resolve("sage", { dir });
  assert.equal(cfg.id, "sage");
  assert.equal(cfg.name, "Sage");
  assert.equal(cfg.personality.system, "You are Test.");
});
