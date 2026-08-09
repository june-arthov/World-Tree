# DSPy skill scroll — what's real, what's not portable, what got built

Master handed over `github.com/stanfordnlp/dspy` as a skill scroll: study it, implement any real
upgrades to our systems. Studied the actual docs (dspy.ai — Signatures, Modules, Optimizers), not
just the README.

## What DSPy actually is (verified against its own docs, not assumed)

Stanford NLP's framework for *programming, not prompting* language models, in Python:
- **Signature** — a declared input→output contract (`dspy.Predict("location, mood -> haiku")`).
  Field names matter: the model reads them to infer intent.
- **Module** — an execution strategy wrapped around a signature. `Predict` = one direct call.
  `ChainOfThought` = the same signature, but the model reasons into a `reasoning` field before the
  final answer. `ReAct` = tool-calling loop. Swapping modules never changes the calling code.
- **Optimizer** (BootstrapFewShot, MIPRO, GEPA) — given a training set and a metric function,
  automatically searches for better prompts/few-shot examples. This is DSPy's real headline
  feature and the one piece genuinely NOT portable here — it needs labeled examples, a metric, and
  an optimization loop; none of that exists for any LLM call in this codebase today.

## What's real here: it's Python-only

`pip install dspy`. No JS/TS port exists. This server is Node. So "implement DSPy" cannot mean
running the library — it means porting the one idea that's genuinely valuable in plain JS,
without adding a Python runtime nobody asked for.

## What got built: `server/lib/signature.js`

The Signature concept, minus optimizers, minus Python. `defineSignature({inputs, outputs,
instructions})` returns `.prompt(values)` and `.parse(rawText)` from the SAME declaration — the
prompt-builder and the parser can't drift apart because they're generated from one source, not
hand-written twice.

**Not a new abstraction invented from nothing** — `server/services/alethia-triage.js` had already,
independently, hand-rolled a crude version of exactly this: a `"DOER: <id>\nWHY: <reason>"` prompt
string, parsed by two one-off regexes. That's precisely DSPy's own fallback "field-marker Adapter"
for models without native JSON mode — reinvented here by hand, months before this session, without
anyone naming it. Formalizing it once means the next ad-hoc LLM call (Merlin's persona endpoints,
anything Kimi builds that needs structured output) has something to reuse instead of writing its
own regex pair.

**Applied to the real case**: `alethia-triage.js`'s `/api/alethia/triage` route now uses
`ROUTE_SIG.prompt()`/`.parse()`. A field the model drops shows up in `missing` on the wire, instead
of silently guessing `why` from the entire raw reply — a real reliability improvement, not just a
refactor for its own sake.

## What's deliberately not built

- **No optimizer.** Would need a labeled dataset + metric per call site — real work, not a port,
  and nothing here has that yet.
- **No JSON-mode wiring into `brain.js`.** `callLLM()` is shared infra several personas depend on
  for free-text replies; changing its transport wasn't this pass's call to make alone.
- **No ChainOfThought-style reasoning field added anywhere.** Would be a real, separate upgrade
  (worth proposing for Alethia's `perceive` counsel, which already reasons informally in prose) —
  not done here, flagged as a genuine next step, not smuggled in under "implement DSPy."

## Verification

`node server/lib/signature.js` — 7/7 self-test, pure and dependency-free. Gate green. Restarted
live via `safe-restart.sh`, health 200. Confirmed post-restart: a render/perf wish still routes
through the LLM path with a correctly parsed reason; an identity wish still falls back to the
registry correctly when the per-IP throttle is active.
