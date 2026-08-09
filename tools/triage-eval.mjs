#!/usr/bin/env node
/* triage-eval.mjs — grade the DrXR triage classifier against its own recorded outcomes.
 *
 * ─── WHY ─────────────────────────────────────────────────────────────────────────
 * server/services/agent-brain.js decides, for every incoming item, whether it is
 * real bounded engineering work (DISPATCH) or not (SKIP). That decision is made by
 * a hand-written English prompt (TRIAGE_SYSTEM) which nobody has ever graded. We
 * tune it by feel, so we cannot tell an improvement from a regression.
 *
 * Master pointed at DSPy (stanfordnlp/dspy), which solves exactly this class of
 * problem — declare a signature, define a metric, optimize against an eval set.
 * We are NOT adopting DSPy here: it is Python against our Node stack, and the repo
 * doctrine is "ALIGN not add". What we ARE taking is the discipline underneath it,
 * which is the part we actually lack: DECLARE THE CONTRACT, BUILD AN EVAL SET,
 * DEFINE A METRIC, MEASURE BEFORE YOU TUNE. An optimizer without a metric does
 * nothing; we do not have a metric, so the metric is the thing to build first.
 *
 * ─── THE GROUND TRUTH, AND ITS HONEST LIMIT ──────────────────────────────────────
 * We need no human labelling for one half of this. A dispatched task is handed to
 * the sandbox dev-agent, which either produces a patch or does not:
 *     DISPATCH -> DONE "patch 0 lines, 0 bytes"   = the triage was WRONG
 *     DISPATCH -> DONE "patch 27 lines, 1694 b"   = the triage was RIGHT
 * The dev-agent's own output is the label.
 *
 * THE LIMIT, STATED PLAINLY: this can only measure DISPATCH PRECISION (of the
 * things we said yes to, how many were real). It CANNOT measure recall — a SKIP is
 * never attempted, so a wrongly-skipped item leaves no trace anywhere. Any claim
 * that this proves the classifier "good" would be false: a triage that skipped
 * everything except one trivial task would score a perfect 100% here. Precision
 * without recall is half a picture and this tool says so in its own output.
 *
 *   node tools/triage-eval.mjs              # score the recorded decisions
 *   node tools/triage-eval.mjs --examples   # dump the eval set (for a future optimizer)
 *   node tools/triage-eval.mjs --json       # machine-readable, for a gate
 */

import fs from 'node:fs';

const LOG = process.env.COUNCIL_LOG || '/root/agent-dev/council-fix.log';
const WANT_EXAMPLES = process.argv.includes('--examples');
const AS_JSON = process.argv.includes('--json');

/* ── THE SIGNATURE ────────────────────────────────────────────────────────────────
 * DSPy's first good idea: state the contract as DATA, not as prose buried in a
 * prompt. This mirrors TRIAGE_SYSTEM in agent-brain.js. Written down here so a
 * future optimizer (or a human) has something to compile against, and so a drift
 * between this and the live prompt is visible rather than silent. */
export const TRIAGE_SIGNATURE = {
  name: 'DrXREngineerTriage',
  doc: 'Decide whether an incoming item is real, concrete, SMALL engineering work suitable for a sandboxed dev-agent that can only edit files and produce a diff.',
  inputs: {
    item: 'string — the incoming wish / message / request, verbatim',
    context: 'string? — recent council context, for grounding only',
  },
  outputs: {
    engineer: 'boolean — true = dispatch to the dev-agent, false = skip',
    kind: '"fix" | "build" — only meaningful when engineer is true',
    task: 'string — one self-contained instruction naming the concrete change; "" when engineer is false',
    reason: 'string — one dry DrXR-voice line justifying the call',
  },
  // What "correct" means, per output, given only what we can observe.
  gradable: {
    engineer: 'PARTIALLY — a true is gradable via the resulting patch size; a false is not gradable at all',
    kind: 'NO — never observed downstream',
    task: 'INDIRECTLY — a vague task tends to yield an empty patch, which we do see',
    reason: 'NO — style, not correctness',
  },
};

/* ── INGEST ───────────────────────────────────────────────────────────────────────
 * Parse the append-only council log into examples. Line grammar, from the file:
 *   [ts] TRIAGE <src>: <item text>
 *   [ts] SKIP <src> — <reason>
 *   [ts] DISPATCH <src> → dev-agent | <kind>: <task>
 *   [ts] DONE <jobid> — patch <n> lines, <m> bytes...
 * DISPATCH carries no job id, so a dispatch is paired with the NEXT DONE in time.
 * That is an assumption, and it is only safe because the loop dispatches one job at
 * a time (devBusy() defers while a job is running — see council-engineer.js). If
 * that ever becomes concurrent this pairing breaks, so it is asserted below. */
function ingest(text) {
  const lines = text.split('\n');
  const events = [];
  for (const line of lines) {
    const m = line.match(/^\[([^\]]+)\]\s+(TRIAGE|SKIP|DISPATCH|DONE)\s+([\s\S]*)$/);
    if (!m) continue;
    events.push({ t: Date.parse(m[1]), kind: m[2], rest: m[3] });
  }

  const examples = [];
  let openDispatch = null;
  let concurrentDispatch = 0;

  for (const ev of events) {
    if (ev.kind === 'TRIAGE') {
      const mm = ev.rest.match(/^([^:]+):\s*([\s\S]+)$/);
      examples.push({
        t: ev.t,
        src: mm ? mm[1].trim() : '(unknown)',
        item: (mm ? mm[2] : ev.rest).trim(),
        decision: null, reason: null, task: null, kindOf: null,
        outcome: null,
      });
    } else if (ev.kind === 'SKIP') {
      const last = examples[examples.length - 1];
      if (!last || last.decision) continue;
      const mm = ev.rest.match(/—\s*([\s\S]+)$/);
      const reason = mm ? mm[1].trim() : ev.rest.trim();
      // A CRASH IS NOT A JUDGEMENT. agent-brain.js returns {engineer:false} when the
      // model call fails, so a triage error is written to this log in exactly the same
      // shape as a considered skip ("SKIP <src> — triage error: claude exit 1"). Counting
      // those as decisions would silently pad the classifier's record with failures it
      // never actually made — and would make an outage look like caution. Verified live:
      // the endpoint answers {"engineer":false,"reason":"triage error: claude exit 1"}.
      if (/^triage error\b/i.test(reason)) { last.decision = 'error'; last.reason = reason; }
      else { last.decision = 'skip'; last.reason = reason; }
    } else if (ev.kind === 'DISPATCH') {
      const last = examples[examples.length - 1];
      if (!last || last.decision) continue;
      const mm = ev.rest.match(/\|\s*(fix|build):\s*([\s\S]+)$/i);
      last.decision = 'dispatch';
      last.kindOf = mm ? mm[1].toLowerCase() : null;
      last.task = mm ? mm[2].trim() : null;
      // A dispatch that is still "open" when the next one arrives never reported a
      // DONE — the job died without finishing (e.g. dev-mrkyn7h2-fdq22 on 2026-07-14,
      // which hung and was later marked failed). Overwriting here means such a job is
      // left ungraded rather than being paired with someone else's DONE. That is the
      // conservative choice: it undercounts, it does not mislabel.
      if (openDispatch) concurrentDispatch++;
      openDispatch = last;
    } else if (ev.kind === 'DONE') {
      const mm = ev.rest.match(/patch\s+(\d+)\s+lines?,\s*(\d+)\s*bytes?/i);
      if (openDispatch && mm) {
        openDispatch.outcome = { lines: +mm[1], bytes: +mm[2] };
        openDispatch = null;
      }
    }
  }
  return { examples, concurrentDispatch };
}

/* ── THE METRIC ───────────────────────────────────────────────────────────────────
 * One number, honestly scoped: of the dispatches whose outcome we actually saw,
 * what fraction produced a real patch. Empty patch = the classifier said "this is
 * concrete bounded work" about something that was not. */
function score(examples) {
  const dispatched = examples.filter((e) => e.decision === 'dispatch');
  const graded = dispatched.filter((e) => e.outcome);
  const good = graded.filter((e) => e.outcome.lines > 0);
  const bad = graded.filter((e) => e.outcome.lines === 0);
  const skipped = examples.filter((e) => e.decision === 'skip');
  const errored = examples.filter((e) => e.decision === 'error');
  return {
    total: examples.length,
    dispatched: dispatched.length,
    skipped: skipped.length,
    errored: errored.length,
    undecided: examples.filter((e) => !e.decision).length,
    graded: graded.length,
    ungradedDispatch: dispatched.length - graded.length,
    good: good.length,
    bad: bad.length,
    precision: graded.length ? good.length / graded.length : null,
    medianPatchLines: median(good.map((e) => e.outcome.lines)),
    failures: bad.map((e) => ({ item: e.item.slice(0, 150), task: (e.task || '').slice(0, 150) })),
  };
}
const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// ── run ──
const raw = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8') : '';
if (!raw) { console.error('no council log at ' + LOG); process.exit(1); }
const { examples, concurrentDispatch } = ingest(raw);
const s = score(examples);

if (WANT_EXAMPLES) {
  // The trainset shape a future optimizer would consume — DSPy-compatible in spirit.
  console.log(JSON.stringify({ signature: TRIAGE_SIGNATURE, examples }, null, 1));
  process.exit(0);
}
if (AS_JSON) { console.log(JSON.stringify(s, null, 1)); process.exit(0); }

const pct = (x) => x == null ? 'n/a' : (x * 100).toFixed(0) + '%';
console.log('\n  DrXR TRIAGE — graded against its own recorded outcomes');
console.log('  ' + '─'.repeat(62));
console.log(`  items triaged              ${s.total}`);
console.log(`  real decisions             ${s.dispatched + s.skipped}   (${s.dispatched} dispatch · ${s.skipped} skip)`);
if (s.errored) console.log(`  classifier CRASHES         ${s.errored}   ← logged in skip's clothing; outages, not judgements`);
if (s.undecided) console.log(`  undecided                  ${s.undecided}`);
console.log(`  dispatches with an outcome ${s.graded}   ← the only gradable half`);
console.log('');
console.log(`  DISPATCH PRECISION         ${pct(s.precision)}   (${s.good} produced a patch, ${s.bad} produced nothing)`);
console.log(`  median useful patch        ${s.medianPatchLines ?? 'n/a'} lines`);
if (s.ungradedDispatch) console.log(`  (${s.ungradedDispatch} dispatch(es) never reported an outcome — not counted either way)`);

if (s.failures.length) {
  console.log('\n  THE MISSES — said yes, got an empty patch:');
  s.failures.forEach((f, i) => {
    console.log(`   ${i + 1}. item: ${f.item}`);
    if (f.task) console.log(`      task: ${f.task}`);
  });
}

console.log('\n  WHAT THIS NUMBER IS NOT:');
console.log('   · It measures PRECISION only. A skip is never attempted, so a wrongly-');
console.log('     skipped item leaves no trace — recall is unmeasurable from this log.');
console.log('   · A classifier that skipped everything but one easy task would score 100%.');
console.log('     Read it alongside the dispatch count, never alone.');
if (concurrentDispatch) {
  console.log(`   · ${concurrentDispatch} dispatch(es) never reported a DONE (the job died before`);
  console.log('     finishing). They are left UNGRADED rather than paired with a later job\'s');
  console.log('     outcome — this undercounts, it does not mislabel. A died-mid-job dispatch');
  console.log('     is arguably its own failure mode, and is not counted as one here.');
}
console.log(`   · Sample is ${s.graded} graded example(s). Treat as a direction, not a verdict.`);
console.log('');
