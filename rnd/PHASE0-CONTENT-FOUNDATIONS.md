# Phase 0 content foundations — real frameworks for the Unconcealing's 9 domains

Deep research pass (2026-08-06) to fill the gap Phase 0 has had since the start of The Mirror
program (`bd dashboard_v3-y0vo.1`): Mark/DeepSeek's brief (`HYPER-SIGIL-BRIEF.md`) named the 9
domains but never grounded them — matching the program's own locked decision, "real psychological
grounding, mythic skin," not invented pop-psychology. This is a **draft to review and reconcile**
with Shae's material when it arrives, not final content — nothing here has been swapped into the
live `the-unconcealing.js`/`the-mirror.js` UI yet (which still runs its original 3 generic prompts:
Telos, one Shadow, one Origin). Master should review before any of this becomes live copy.

Researched via three parallel agent passes (identity/shadow cluster, embodiment/resource cluster,
values/purpose cluster), each required to cite real, named, verifiable frameworks and flag
anything pseudoscientific. Full agent transcripts available if deeper citation detail is needed —
this doc is the synthesis.

## Cross-cutting findings (apply to ALL 9 domains, not just one)

1. **One shared disclaimer, surfaced once, not per-question.** Every research pass independently
   converged on this: a single "this is self-reflection, not therapy, not diagnosis, not financial
   or medical advice" notice at the start of the flow — not repeated per-prompt (breaks immersion,
   and over-disclaiming reads as anxious rather than trustworthy). **Action taken**: added to
   `the-unconcealing.js`'s intro step this session (see commit below) — this was the one
   safety-critical, uncontroversial gap worth closing immediately rather than leaving in a doc.
2. **Tiering: surface prompts vs. depth prompts.** IFS's Six Fs, SAMHSA's trauma-informed
   principles, and narrative therapy's non-forensic stance all independently argue for the same
   structure: behavior/pattern-level prompts are safe for a first pass; anything closer to raw
   wound (early trauma, specific traumatic memory, deepest fear) needs explicit opt-in or later
   placement, not a cold open. The current shipped fast-pass (Telos + one Shadow + one Origin) is
   already appropriately shallow — the candidate prompts below are mostly "surface" tier; a few
   are flagged "depth" and should NOT be first-pass material.
3. **Never moralize or pathologize.** Consistent across all three passes: shame/self-blame framing
   is not just tonally wrong, it's counterproductive (Pychyl's procrastination research explicitly
   found self-blame *increases* the behavior it targets via negative affect). Curiosity language
   ("what's underneath this," "what does this protect you from") never judgment language ("why do
   you..."). No clinical/diagnostic vocabulary in UI copy (no "disorder," "dysfunction," "symptom,"
   "trauma response").
4. **Skip must be real and frictionless.** The shipped UI already does this correctly (Shadow/
   Origin are optional, no "are you sure?" friction) — keep this pattern for every domain, not just
   the two already built.
5. **Naming collision to watch, not fix**: the "Flow" domain (money/worth) already exists in
   shipped code (`server/services/mirror.js`'s `DOMAINS`, `the-mirror.js`'s domain grid) and isn't
   being renamed — but Csikszentmihalyi's unrelated "flow state" (absorption/attention) concept
   could easily get confused with it in *content writing*. Guardrail: never use "flow state"
   language when writing copy for this domain.
6. **Sources to explicitly avoid**, flagged by the research as pseudoscientific, proprietary/IP-
   risky, or culturally inaccurate if used uncritically:
   - **David Deida** (masculine/feminine "polarity" work) — actively criticized as pseudoscientific,
     borrows quantum/yogic vocabulary "without coherence or evidence," makes empirically false
     gender claims. Do not cite as grounding, even for the Polarities domain.
   - **CliftonStrengths/StrengthsFinder** — commercial, proprietary, scoring algorithm not public,
     thinner independent validation than academic instruments. Don't echo its 34 themes or scoring
     logic (trademark/IP risk) — use the free, open **VIA Character Strengths Survey** instead.
   - **The 4-circle Ikigai Venn diagram** ("what you love/good at/world needs/paid for") — invented
     by a Spanish psychologist-astrologer in 2011, popularized by a Western entrepreneur in 2014,
     not the actual Japanese concept (which is smaller, dailier, more communal — "a reason to rise,"
     not "find your monetizable passion"). If Ikigai is referenced by name, represent it accurately.
   - **Diagnostic-instrument item wording** — EAT-26/EDE-Q (eating disorder screeners), ASRS-style
     ADHD screeners. Never borrow their phrasing even loosely; false-positive rates outside clinical
     populations are high, and it risks implying diagnostic weight this product doesn't have.

## Domain-by-domain

### Origin — birth/culture/formative stories/childhood
**Frameworks**: Attachment Theory (Bowlby & Ainsworth; adult styles via Hazan & Shaver 1987) — early
caregiving shapes adult relational templates. Bowen Family Systems Theory — origin as a
multigenerational pattern, not just personal memory. Narrative Therapy (White & Epston, 1990) —
origin story as authored/re-authorable, not fixed fact.
**Candidate prompts** (surface tier unless noted):
- "What's the story you were told about the day/circumstances you were born — and do you believe
  it's the whole story?"
- "What did your household teach you, without ever saying it out loud, about whether the world was
  safe?"
- "What's a piece of your culture, family, or place you come from that you're quietly proud of?"
- "What's a story about your family that gets repeated — what do you think it's really explaining?"
- *(depth tier)* "When you were upset as a kid, what usually happened next — and what did you learn
  to do with big feelings because of it?"
**Safety**: highest likelihood of any domain to hit real trauma in a general audience. Ask about
meaning/pattern learned, never "describe what happened." Sequence later in the flow, not first.

### Shadow — fears, repeating failure, self-betrayal, hidden material
**Frameworks**: Internal Family Systems (Richard Schwartz) — reframes "shadow" as protective parts
guarding wounded parts, "no bad parts," more clinically current than raw Jungian shadow work.
Jungian shadow work (Jung) — the domain's namesake concept (disowned/projected material), used for
flavor/naming, not as the operational instrument. Brené Brown's Shame Resilience Theory (2006) —
guilt vs. shame distinction, directly relevant to "hidden from self/others."
**Candidate prompts** (surface tier — behavior/pattern level, per IFS's own pacing guidance):
- "What's a mistake you keep making in slightly different costumes — same pattern, different
  situation?"
- "Is there a trait in other people that irritates you way more than it should? What might that be
  showing you about yourself?"
- "What's something you do to yourself when stressed that you'd tell a friend to stop doing?"
- *(depth tier — NOT first pass)* "What's a version of you that you try to keep other people from
  seeing?"
**Safety**: highest-risk domain overall. IFS explicitly warns against forcing contact with the most
wounded material without preparation. Include a visible non-therapy disclaimer + crisis-resource
pointer near this domain specifically, not just the shared intro one.

### Polarities — masculine/feminine balance, relationship patterns, communication, power
**Frameworks**: Sandra Bem's Psychological Androgyny (1974) — masculinity/femininity are
*independent* dimensions, not opposites; the legitimate empirical counterweight to mythic
gender-essentialist framing. Karpman Drama Triangle (1968) — Victim/Rescuer/Persecutor conflict
roles. Gottman's "Four Horsemen" (decades of Love Lab research, ~93.6% divorce-prediction accuracy
in his studies) — criticism/contempt/defensiveness/stonewalling, the strongest-validated single
framework across all 9 domains.
**Candidate prompts** (write about traits/behaviors, never "your inner man/woman" — see Bem above):
- "In your relationships, do you lean toward giving structure and drive, or warmth and flow — is
  that a choice or a habit?"
- "What's the first thing you do in an argument — get louder, go quiet, get logical, or get out?"
- "Is there a strength in you — softness, drive, directness — you downplay because it doesn't match
  how you think you're 'supposed' to be?"
- "When you disagree with someone you love, do you defend your position, go silent, or slide into
  sarcasm without meaning to?" (Gottman's horsemen, plain language)
**Safety**: most pseudoscience-risk domain (see Deida flag above). Never imply the product can
assess whether a relationship is abusive — descriptive/curious only, explicitly out of scope.

### Vessel — body/vitality/embodiment
**Frameworks**: MAIA-2 (Multidimensional Assessment of Interoceptive Awareness, 2018) — a real,
validated 8-dimension instrument for body-awareness, the best source for actual prompt wording.
Focusing (Eugene Gendlin) — the "felt sense," a gentler non-trauma entry point. Somatic Experiencing
(Peter Levine) — cite for concept (interoception/proprioception vocabulary), not as a self-guided
technique.
**Candidate prompts** (strictly sensation-based, never appearance/shape/size — see safety note):
- "Right now, without changing anything — what's the first thing you notice in your body?"
- "When something stresses you out, where do you usually feel it first?"
- "Think of a time you felt fully in your body — alive, present, moving well. What were you doing?"
- "If your body could send you one message today that you've been talking over, what would it say?"
**Safety**: body-image sensitivity is the top risk — zero appearance/weight/shape language, ever.
Graceful "I don't know / nothing in particular" path required (alexithymia is real, not a failing).

### Flow — money patterns, worth tied to money
**Frameworks**: Klontz Money Scripts (Brad Klontz, licensed financial psychologist — KMSI, 2011,
peer-reviewed) — four belief patterns (Avoidance/Worship/Status/Vigilance) from validated factor
analysis. Financial Flashpoints (Klontz) — early money memories that silently encode adult belief.
Scarcity (Mullainathan & Shafir, 2013, Harvard/Princeton) — psychological scarcity taxes cognitive
bandwidth independent of actual income; a structural, not character, explanation.
**Candidate prompts**:
- "Think back to an early memory involving money. What did that moment quietly teach you money
  *means*?"
- "When you imagine having a lot more money, what's the first feeling — relief, guilt, excitement,
  suspicion?"
- "Has your sense of your own worth ever gotten tangled up with your bank balance or income?"
- "If money weren't a factor at all, what would you actually want to be doing with your time?"
**Safety**: shame is the dominant risk here, more than almost any other domain. Never imply
financial struggle is a "mindset" problem to think your way out of (avoid manifestation-adjacent
framing entirely) — Mullainathan & Shafir's finding is explicitly structural, not a character flaw.

### Fire — motivation, will, attention, discipline, procrastination
**Frameworks**: Self-Determination Theory (Deci & Ryan) — autonomy/competence/relatedness as the
three needs behind sustainable motivation, the strongest backbone for "what ignites vs.
extinguishes drive." Tim Pychyl's procrastination research (Carleton University) — procrastination
as emotion-misregulation, not time-management failure; self-forgiveness reduces future
procrastination (self-blame increases it). Behavioral Activation (Jacobson & Martell) — motivation
follows values-aligned action, not the reverse.
**Candidate prompts**:
- "Think of something you do without needing to force yourself. What makes it easy to start?"
- "When you put something off, what's actually going on underneath — boredom, fear of doing it
  badly, something else?"
- "When do you feel most in control of your own time, and when do you feel like you're just
  reacting to everyone else's demands?"
**Safety**: never resemble ADHD-screener wording (frequency-counted symptom checklists have high
false-positive rates outside clinical populations). Never moralize procrastination — Pychyl's own
research is the built-in argument against it.

### Values — stated vs. lived
**Frameworks**: Schwartz's Theory of Basic Human Values (1992/2012) — cross-culturally validated
10-value circumplex where adjacent values are compatible and opposite ones genuinely conflict,
explaining *why* a stated-vs-lived gap exists structurally. Value-Action Gap (environmental/social
psychology) — a well-established, near-universal phenomenon, not a moral failing. Revealed
preference (behavioral economics) — actual choices under constraint are a more reliable signal
than verbal report.
**Candidate prompts**:
- "Name three things you'd tell a stranger you value most. Where did your hours actually go last
  week? Where's the biggest gap?"
- "Pick one value you claim and one you actually live by that compete (e.g. freedom vs. security).
  Which wins when you're tired?"
- "If your calendar for the next 30 days already reflects your real priorities, what does it say
  you're building?"
**Safety**: frame as diagnostic curiosity, never accusation. Values genuinely conflict (Schwartz's
own model proves this structurally) — don't imply every gap is a bug to fix.

### Capabilities — current skills, skills drawn toward, traits others notice
**Frameworks**: VIA Character Strengths Survey (Peterson & Seligman, 2004) — free, public,
peer-reviewed, 24 strengths under 6 virtues; use this, not CliftonStrengths (see avoid-list above).
Reflected Best Self Exercise (Roberts/Quinn/Spreitzer/Dutton, Univ. of Michigan) — the direct
grounding for "traits others notice," built on others' narrative stories of seeing someone at their
best. SDT's "competence" need — the pull toward new skill as an innate drive, not vanity.
**Candidate prompts**:
- "What's something you can already do that people come to you for?"
- "What's a compliment about you that's been repeated by more than one person, more than once?"
- "What's a skill you don't have yet, but the idea of getting good at it makes you lean forward?"
**Safety**: not a validated employment/clinical assessment — say so. Word as fluid/developable, not
fixed/essential nature (per Dweck's own later caveats about over-binary growth-mindset framing).

### Telos — unspoken dream, sense of direction/purpose
**Frameworks**: Viktor Frankl's logotherapy (Man's Search for Meaning, 1946) — meaning through
creative values (build/contribute), experiential values (receive — beauty, connection), and
attitudinal values (stance toward unavoidable suffering) — a real clinical framework, and an
important counterweight to purpose-as-achievement-only. Self-Concordance Model (Sheldon & Elliot,
1999) — distinguishes goals that are externally imposed vs. authentically yours, the direct
grounding for "if you could not fail." Job Crafting (Wrzesniewski & Dutton, 2001) — purpose through
reframing existing life, not only starting something new.
**Candidate prompts**:
- "If you knew you couldn't fail — not money, judgment, or time — what's the first thing you'd
  build?"
- "What's a small, ordinary thing that reliably gives you a reason to get out of bed — not the big
  dream, the daily one?"
- "Whose expectations are you currently living up to — your own, or someone else's?"
**Safety**: the domain most vulnerable to hustle-culture framing — include at least one prompt (the
"small, ordinary" one above) that doesn't require an ambitious "build" answer, so meaning that's
relational/quiet/daily isn't treated as a failed answer. Don't conflate purpose with productivity.

## What's NOT done yet

- None of this has replaced the live UI's current 3 generic prompts — master review needed first,
  this is a draft.
- Domains not yet drafted with the same depth here would need the same treatment if/when Shae's
  material arrives and needs reconciling against this.
- The tiering distinction (surface vs. depth prompts) is noted per-domain above but not yet
  encoded as an actual UI mechanic (e.g. a "go deeper" opt-in per domain) — that's a Phase 3
  extension, not built.
