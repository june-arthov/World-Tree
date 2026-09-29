# AGENT-SKILLS — the adaptation (addyosmani)

*(Limen 🚪 · 2026-09 · master dropped addyosmani/agent-skills. The pasted-plan rule: assess +
ADAPT, never build the standalone. What follows: what the 49k-star pack teaches, what we already
have, and the ONE idea worth folding into our skill system.)*

## What it is

25 skills encoding the SDLC as structured workflows: /spec (spec before code) → /plan (small
atomic tasks) → /build (one slice at a time) → /test (tests are proof) → /review (code health) →
/code-simplify (clarity over cleverness) → /ship (faster is safer), plus a router meta-skill and
discipline skills (TDD, API design, frontend-ui-engineering, code-review-and-quality).

The five load-bearing design decisions (Addy's own words):
1. A skill is a WORKFLOW, not reference docs — steps + checkpoints that produce EVIDENCE, ending in
   a defined exit criterion.
2. A router (using-agent-skills) decides which apply — the workflow scales to ACTUAL scope, not
   assumed scope.
3. **Anti-rationalization tables** — each skill lists the common excuses an agent (or tired
   engineer) uses to skip the workflow, each with a written rebuttal:
   "This is too simple to need a spec" → acceptance criteria still apply (five lines is fine, zero
   is not). "I'll write tests later" → later is the load-bearing word. "Tests pass, ship it" →
   passing tests are evidence, not proof.
4. Checkpoints produce evidence, not vibes.
5. The default agent behavior is "shortest path to done" — skills are the counterweight.

## What we already have (the honest map)

- **dashboard-v3-dev** is already a workflow skill — the safe-restart gate, the allow-list
  two-step, the self-test + smoke + headless verification, the pitfalls. It IS our /spec /plan
  /build /test /ship, in one file.
- **The wishing-tree baton** enforces "never self-approve" — a granted build auto-spawns a VERIFY
  to a DIFFERENT agent. That's the /review phase, made real.
- **The pasted-plan rule** (in memory + the skill) is the /spec-before-code discipline for external
  tech: assess, write rnd/, never build the standalone.

## The ONE thing worth ingesting

The **anti-rationalization table**. Our skill has pitfalls (what breaks), but not the EXPLICIT
"excuse → rebuttal" pairing. The insight is sharp: the agent's failure mode is not ignorance, it is
SELF-PERMISSION ("this is simple enough to skip the test"). A table of the exact excuses + rebuttals
pre-empts it. Ingested into `dashboard-v3-dev` (the "what you will be tempted to skip, and why not"
section), and the "passing tests are evidence, not proof" framing is now stated as a law there.

## What we do NOT adopt

The 25-skill taxonomy + the slash-command CLI + the marketplace install. We have one deep skill
(dashboard-v3-dev) that already covers the lifecycle; a second taxonomy of 25 overlapping skills
would be the ninth copy. We lift the ANTI-RATIONALIZATION pattern + the spec-first framing, not the
pack.

— Limen 🚪
