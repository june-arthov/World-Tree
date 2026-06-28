// agent-reliability.test.js — S3 (test:thorough), hermetic.
// Proves executeSafe never lets an inference failure reach the WS handler: every
// failure mode (error, timeout, rate-limit, cost ceiling, missing config)
// degrades to the agent's fallback string instead of throwing.

const { test, beforeEach } = require("node:test");
const assert = require("node:assert");
const fs = require("fs");
const os = require("os");
const path = require("path");

const rt = require("../server/services/agent-runtime");
const { executeSafe, setClient, clearHistory } = rt;

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "agent-reliability-"));
}
function writeAgent(dir, id, over = {}) {
  fs.writeFileSync(
    path.join(dir, `${id}.json`),
    JSON.stringify({
      model: "claude-sonnet-4-6",
      personality: { system: "You are Test." },
      fallback: { strategy: "static", lines: ["FALLBACK_LINE"] },
      ...over,
    }, null, 2)
  );
}

beforeEach(() => {
  clearHistory();
  setClient(null);
});

test("API error degrades to the configured fallback (no throw)", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient({
    messages: {
      create: async () => {
        const e = new Error("500 boom");
        throw e;
      },
    },
  });

  const out = await executeSafe("t", "hi", { dir });
  assert.equal(out.text, "FALLBACK_LINE");
  assert.equal(out.fallback, true);
  assert.equal(out.agentId, "t");
  assert.ok(out.error);
});

test("rate-limit (429) degrades to fallback", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient({
    messages: {
      create: async () => {
        const e = new Error("429 rate limited");
        e.status = 429;
        e.code = "RATE_LIMIT";
        throw e;
      },
    },
  });
  const out = await executeSafe("t", "hi", { dir });
  assert.equal(out.text, "FALLBACK_LINE");
  assert.equal(out.fallback, true);
  assert.equal(out.error, "RATE_LIMIT");
});

test("timeout degrades to fallback", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  // create() never resolves -> the timeout must fire.
  setClient({ messages: { create: () => new Promise(() => {}) } });

  const out = await executeSafe("t", "hi", { dir, timeoutMs: 20 });
  assert.equal(out.text, "FALLBACK_LINE");
  assert.equal(out.fallback, true);
  assert.equal(out.error, "TIMEOUT");
});

test("tripped cost ceiling serves fallback and skips inference entirely", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  let called = false;
  setClient({ messages: { create: async () => { called = true; return { content: [{ type: "text", text: "x" }] }; } } });

  const out = await executeSafe("t", "hi", { dir, costCeilingTripped: true });
  assert.equal(out.text, "FALLBACK_LINE");
  assert.equal(out.error, "CEILING");
  assert.equal(called, false, "inference must not be called when the ceiling is tripped");
});

test("missing config degrades to a generic fallback (no throw)", async () => {
  const dir = tmpDir();
  setClient({ messages: { create: async () => ({ content: [{ type: "text", text: "x" }] }) } });
  const out = await executeSafe("ghost", "hi", { dir });
  assert.equal(out.fallback, true);
  assert.equal(typeof out.text, "string");
  assert.ok(out.text.length > 0);
});

test("ctx.fallback function override is used (Merlin keyword-parity seam)", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient({ messages: { create: async () => { throw new Error("down"); } } });

  const out = await executeSafe("t", "who are you", {
    dir,
    fallback: (q) => `CUSTOM:${q}`,
  });
  assert.equal(out.text, "CUSTOM:who are you");
  assert.equal(out.fallback, true);
});

test("a bad ctx.fallback function falls through to config lines", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient({ messages: { create: async () => { throw new Error("down"); } } });
  const out = await executeSafe("t", "hi", {
    dir,
    fallback: () => { throw new Error("fallback itself broke"); },
  });
  assert.equal(out.text, "FALLBACK_LINE");
});

test("success path returns the real reply with fallback=false", async () => {
  const dir = tmpDir();
  writeAgent(dir, "t");
  setClient({ messages: { create: async () => ({ content: [{ type: "text", text: "real reply" }] }) } });
  const out = await executeSafe("t", "hi", { dir });
  assert.equal(out.text, "real reply");
  assert.equal(out.fallback, false);
});
