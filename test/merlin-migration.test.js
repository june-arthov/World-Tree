// merlin-migration.test.js — S4 dual-run parity (test:thorough), hermetic.
// Proves the runtime path (executeSafe('merlin')) builds a byte-identical
// Anthropic request to the legacy path, and falls back identically — i.e. the
// migration is behavior-preserving by construction (ADR D1). The Anthropic
// client is stubbed; a FIXED env overlay makes the comparison deterministic on
// this busy box (the live structure scan changes as files are edited).

const { test, beforeEach } = require("node:test");
const assert = require("node:assert");

const rt = require("../server/services/agent-runtime");
const merlin = require("../server/services/merlin");
const { loadAgentConfig } = require("../server/services/agent-config");

const { MERLIN_IDENTITY, merlinFallback, legacyParams, runtimeAsk } = merlin._internals;
const ENV = "FIXED_STRUCTURE_OVERLAY_FOR_TEST";

function capturingClient(reply = "ok") {
  const box = {};
  rt.setClient({
    messages: {
      create: async (params) => {
        box.params = params;
        return { content: [{ type: "text", text: reply }], usage: { input_tokens: 1, output_tokens: 1 } };
      },
    },
  });
  return box;
}

beforeEach(() => {
  rt.clearHistory();
  rt.setClient(null);
  rt.setLogger(() => {});
  rt.setCeiling({ tokens: 0, calls: 0 });
  rt.resetUsage();
});

test("merlin.json carries MERLIN_IDENTITY + model + max_tokens (AC)", () => {
  const cfg = loadAgentConfig("merlin");
  assert.equal(cfg.personality.system, MERLIN_IDENTITY);
  assert.equal(cfg.model, "claude-sonnet-4-6");
  assert.equal(cfg.prefs.maxTokens, 500);
  assert.equal(cfg.prefs.thinking, "disabled");
  assert.equal(cfg.prefs.effort, "low");
});

test("dual-run: runtime request is identical to the legacy request", async () => {
  for (const prompt of ["hello merlin", "what is the structure?", "summon"]) {
    const box = capturingClient();
    rt.clearHistory();
    await runtimeAsk(prompt, "duke", ENV);
    assert.deepEqual(box.params, legacyParams(prompt, ENV), `mismatch for prompt: ${prompt}`);
  }
});

test("runtime success returns fallback=false and the model text", async () => {
  capturingClient("merlin speaks");
  const out = await runtimeAsk("hi", "duke", ENV);
  assert.equal(out.text, "merlin speaks");
  assert.equal(out.fallback, false);
});

test("dual-run fallback parity: on inference failure runtime returns merlinFallback", async () => {
  rt.setClient({ messages: { create: async () => { throw new Error("anthropic down"); } } });
  const out = await runtimeAsk("who are you", "duke", ENV);
  assert.equal(out.fallback, true);
  assert.equal(out.text, merlinFallback("who are you", "duke"));
});

test("runtime path is stateless — no history accumulates (legacy contract)", async () => {
  capturingClient();
  await runtimeAsk("first", "duke", ENV);
  await runtimeAsk("second", "duke", ENV);
  // record:false => the merlin-rest session never grows.
  assert.equal(rt.getHistory("merlin", "merlin-rest").length, 0);
});
