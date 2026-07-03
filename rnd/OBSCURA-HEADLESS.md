# OBSCURA — a lightweight Rust headless browser (studied read-only)

> Source: `github.com/h4ckf0r0day/obscura` (Apache-2.0). Studied **read-only** (README fetch) — NOT
> cloned or executed on this production root box; the handle is unknown and running untrusted code on
> the live box is a NO without a sandbox. Mark: *"study, add to rnd, what can we do with it?"*

## What it is (accurately)
A **headless browser engine in Rust** — "the open-source headless browser for AI agents and web
scraping. Lightweight, stealthy." Embeds **V8**, speaks the **Chrome DevTools Protocol**, is
**Puppeteer/Playwright-compatible**, ships as a single ~70 MB binary (~30 MB RAM vs Chrome's 200 MB+),
~85 ms page load, has a CDP server + CLI (fetch/scrape/parallel-crawl) + **MCP** integration for AI
agents. Built-in anti-fingerprinting + tracker blocking ("stealth mode").

Unlike React/refine (an engine that *can't* port to r128), Obscura is a **standalone tool** — so the
engine genuinely *could* be used. The question is whether it's worth the weight + whether it can do
what we'd need.

## Where it could fit OUR stack

| Use | Verdict | Why |
|---|---|---|
| **Speed up `eyecheck.mjs`** (our headless QA) | ⚠️ **maybe — for DOM/console only** | eyecheck drives `/usr/bin/chromium` via puppeteer-core (swiftshader, ~8 s/scape). Obscura is puppeteer-compatible + far lighter → faster console-clean + DOM-page (voices/myscape/command) checks. **BUT** our 3D scapes need real **WebGL** (three.js) — the README does not claim WebGL/GPU, and a minimal V8 headless likely can't render our canvas or produce the scapecheck triangle scorecard. So it could COMPLEMENT eyecheck (a fast DOM/console pre-pass) but not REPLACE the 3D render check. **Open Q to verify in a sandbox: does it render WebGL?** |
| **Agent web-fetch via MCP** (Merlin/research) | ⚠️ low value here | I already have WebFetch; the server has curl. Adding a Rust binary + a CDP/MCP server to the prod box is attack-surface + resource weight for a capability we mostly have. |
| **DevField live infra-status** (DF-safe-2, deferred) | ⚠️ possible, later | A server-side fetcher could poll our own allow-listed domains' status. But DF-safe-2 is deferred, and this is heavier than a plain `HEAD` ping. |
| Embed it in the r128 client | ❌ no | It's a server/CLI tool, not a browser-side lib. |

## Guardrails (this one has a dual-use edge)
- **"Stealth / anti-fingerprinting"** is dual-use: legitimate for testing *our own* pages; a red flag
  if pointed at third parties to evade bot detection. We use it (if at all) ONLY on **our own or
  explicitly authorized** targets — never for detection-evasion scraping of others.
- **Do NOT auto-install/run on the production VPS.** Evaluate any binary in a throwaway sandbox first;
  a CDP server is a listening surface. If adopted for eyecheck, pin the version, run it local-only
  (127.0.0.1), and keep it a dev-only tool (like the current chromium eyecheck — not in the commit gate).
- Apache-2.0 is fine to use; still, a fresh unaudited project from an unknown handle gets the
  sandbox-first treatment.

## Recommendation
**LOW priority, nice-to-have.** The one real fit is a **faster eyecheck for DOM/console checks** — but
only if a sandbox test shows it (a) runs puppeteer-core against our pages and (b) ideally renders
WebGL (else it can't do the 3D scorecard and only complements, not replaces). Not worth adding to
prod infra for the agent/scrape angle (WebFetch + curl already cover it). Park it as an eyecheck
experiment; don't let it become sprawl.


## Skills extracted + TESTED (what we actually took)
Rather than run their binary, we took the *knowledge* and applied it to our own `eyecheck.mjs`:

1. **Parallel headless crawl** (Obscura's "scrape URLs in parallel") — added a bounded concurrency
   pool to eyecheck. **Measured, then rejected for the default:** 3 concurrent swiftshader pages
   STARVE each scene's render loop, so the scapecheck scorecard never samples in the 8s window ->
   FALSE fails. Software WebGL is CPU-bound; it can't parallelise on this box. Honest verdict:
   default stays SEQUENTIAL (`EYE_CONC=1`); the pool is kept for DOM-only runs (voices/myscape/
   command need no GPU) via `EYE_CONC=3`. *A skill tested and correctly scoped — the discipline is
   the point (Archimedes: prove it, don't assume).*
2. **Lean / tracker-blocking mindset** — reinforces our existing eyecheck IGNORE-external-noise +
   domcontentloaded approach; nothing new needed.

Net: no binary adopted, no new attack surface, one small real tool improvement (opt-in DOM-parallel
eyecheck) + a measured lesson recorded.

## Council + Fable
- **🦉 Archimedes:** "A tool, not a doctrine. Prove it renders WebGL in a sandbox before it touches
  eyecheck; if it only does DOM, it's a pre-pass, not a replacement. And never run an unaudited binary
  on the live box — bath first."
- **🐝 Percy:** "If it's faster and still console-clean-accurate, I'd take a 2 s DOM pass over an 8 s
  one — but my triangle scorecard needs real WebGL, so keep chromium for the 3D truth."
- **Fable's read:** genuinely interesting and, unlike most repos we ingest, the *engine could* be used
  — but the honest ROI is small and the risk (unaudited binary + a CDP listener on a prod root box) is
  real. The disciplined move is: **park it as a sandboxed eyecheck experiment**, verify WebGL support,
  and adopt ONLY if it meaningfully speeds the QA loop without new attack surface. Nothing to build on
  the tree today. Indexed here so it's remembered, not lost.
