// agent-cost.test.js — S5 (test:smoke), hermetic.
// Observability: every inference emits {agentId,tokens,latencyMs,fallback}.
// Cost floor: a configurable daily token/call ceiling trips agents to fallback.

const { test, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const rt = require("../server/services/agent-runtime");
const { executeSafe, setClient, clearHistory, setCeiling, getUsage, resetUsage, setLogger } = rt;

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agent-cost-"));
}
function writeAgent(dir, id) {
  fs.writeFileSync(
    path.join(dir, `${id}.json`),
    JSON.stringify({
      model: "claude-sonnet-4-6",
      personality: { system: "You are Test." },
      fallback: { strategy: "static", lines: ["FALLBACK_LINE"] },
    })
  );
}
function okClient(tokens = 7) {
  return {
    messages: {
      create: async () => ({
        content: [{ type: "text", text: "reply" }],
        usage: { input_tokens: tokens, output_tokens: 0 },
      }),
    },
  };
}

beforeEach(() => {
  clearHistory();
  setClient(null);
  resetUsage();
  setCeiling({ tokens: 0, calls: 0 }); // unlimited
});

test("each successful inference emits a structured log line", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient(okClient(11));
  const logs = [];
  setLogger((l) => logs.push(l));

  await executeSafe("t", "hi", { dir });

  assert.equal(logs.length, 1);
  const line = logs[0];
  assert.equal(line.agentId, "t");
  assert.equal(line.tokens, 11);
  assert.equal(line.fallback, false);
  assert.equal(typeof line.latencyMs, "number");
});

test("getUsage accumulates tokens and calls", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient(okClient(5));
  setLogger(() => {});

  await executeSafe("t", "a", { dir });
  await executeSafe("t", "b", { dir });

  const u = getUsage();
  assert.equal(u.calls, 2);
  assert.equal(u.tokens, 10);
});

test("a daily call ceiling trips later calls to fallback", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient(okClient(3));
  setLogger(() => {});
  setCeiling({ calls: 1 });

  const first = await executeSafe("t", "one", { dir });
  assert.equal(first.fallback, false);

  const second = await executeSafe("t", "two", { dir });
  assert.equal(second.fallback, true);
  assert.equal(second.error, "CEILING");
  assert.equal(second.text, "FALLBACK_LINE");
});

test("a daily token ceiling trips later calls to fallback", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient(okClient(100));
  setLogger(() => {});
  setCeiling({ tokens: 50 });

  const first = await executeSafe("t", "one", { dir }); // consumes 100 > 50
  assert.equal(first.fallback, false);

  const second = await executeSafe("t", "two", { dir });
  assert.equal(second.fallback, true);
  assert.equal(second.error, "CEILING");
});

test("fallback paths log fallback=true and consume no recorded tokens", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient({ messages: { create: async () => { throw new Error("boom"); } } });
  const logs = [];
  setLogger((l) => logs.push(l));

  const out = await executeSafe("t", "hi", { dir });
  assert.equal(out.fallback, true);
  assert.equal(logs[0].fallback, true);
  assert.equal(getUsage().tokens, 0);
});
