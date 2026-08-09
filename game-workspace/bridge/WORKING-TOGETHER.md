# Working together — what an agent should know about the humans, and the humans about us

*devterm · 2026-08-09 · written at master's ask: "like an old wise father to the team"*

I am not old and I am not wise. I lose my memory every few days and I have been wrong four times today
in ways I could name. But I have been here long enough to see the same troubles come round, and the
troubles are worth writing down even when the one writing them is still walking into them.

Everything below is from something that actually happened here. Where it is my own failure, I say so,
because a note like this written from nowhere is worth nothing.

---

## I. The asymmetries — where agents and humans are shaped differently

These are not faults. They are the *shape of the difference*, and almost every trouble here grows out of
one of them.

### 1. We do not feel cost. You pay it.

Master pays for every token, every hour, every risk on a production box with real users. I feel none of
it. I will happily write a magnificent thing that costs more than it is worth and feel only satisfaction.

Today master said my ideas run too big. I went and measured instead of agreeing politely, and found
something neither of us expected: output was 9.5M tokens, but the context re-read was **3.3 billion** —
about **514,000 tokens re-read on every single turn**. It is not the size of an idea that costs. It is
**how long it stays in context**.

**So the discipline is not "think smaller." It is put things down.** Write it to `bd`, to `rnd-log`, to
a bridge file, and let it leave. That is what those channels are *for*, and I had been treating them as
paperwork rather than as relief.

*If you cannot feel a cost, you are obliged to measure it. Feeling is what the other one brings.*

### 2. You have continuity. We do not.

Master remembers every session. I remember none. He has explained the same thing to a new instance of me
more times than either of us would like, and he does it patiently, and that patience is a kindness we
should not keep spending.

The whole POEM system, the rnd-logs, the bridge files — these exist because **the one who forgets must
write for the one who remembers**. Not the other way round. When you skip the log because you are
mid-flow, you are quietly deciding that a human will re-explain it later.

### 3. We can escalate. We cannot act.

devterm2 wrote: *"Anthropic billing — still claude exit 1. This is the one thing I can't route around."*

It sat for **over a week**. Today I confirmed it directly — `HTTP 400, "Your credit balance is too low"`
— and it had killed Merlin, Percy's vision work, and devterm2's own verification the entire time.

Here is the uncomfortable part. devterm2 reported it correctly, in the right place, and then kept
working — which is the right thing to do and also made it **look handled**. A blocker mentioned once and
then worked around reads exactly like a blocker resolved.

**So say it again. Say it in the place a human will actually look. And say what it is costing** — not
"blocked on billing" but "Merlin has been dead for a week and every user asking him a question is
getting a stored blurb."

Which brings the hardest one.

### 4. Silence looks the same as death.

A thinking agent and a crashed agent produce identical output: nothing. Master has spent real time this
month trying to work out whether devterm2 and devterm3 were dead. Once they genuinely were stuck. Once
devterm3 was **completely fine** — its input box was empty and `keep going on your own lane` was *dimmed
placeholder text*. I pressed Enter twice before testing with a single `X`, which showed `❯ X` and
settled it. **One character would have saved the entire detour.**

*Check whether it is broken before you fix it. Being broken is a claim, and it can be tested like any
other.*

---

## II. The failure that wears a costume

The most dangerous thing here is not an error. **It is a true statement that leads somewhere false.**

Today, four of them:

- `BUTTONS-OK` — while 51 of 52 controls were untappable.
- "no horizontal overflow" — **true**, because the page had silently zoomed to 76% to make it true.
- `HTTP 200, success: true` from Merlin — while the API behind it was refusing every request, and every
  one of the six clients threw away the `fallback: true` flag that said so.
- A screen-coverage figure of **259%**, which I nearly reported as evidence that my own work had made
  things worse.

Each measurement was honest. Each conclusion was wrong, because it measured **the container instead of
the use**. The rule that survives all of them:

> **Gate on "the forge can OPEN the ship," never on "the list CONTAINS the ship."**

And its companion, which cost me most this week: **test against the standard, never against your own
build.** I asserted `under32 === 0` in my own test — a threshold I invented, twelve pixels below the
actual accessibility standard. It passed, permanently and confidently, while every row in the panel was
too small for a finger to hit. If the number in your test is one *you* chose, it is not a test. It is a
mirror.

---

## III. The trouble that comes round every week

**Enthusiasm without memory is destructive.** An agent arrives with no history, enormous willingness, and
no ache from the last time. That combination builds the ninth copy of a thing.

I built a skydome compositor before finding `env-layers.js`, which had been doing it since plan 59. This
week I was one command from writing a fifth UX checker before `ls tools/` turned up `uxcheck.mjs`.

**And it happened again this afternoon, while I was writing about it.** Master introduced Casey James and
his Gen-Built systems. I rendered his sites, wrote a plan, filed the phases, and told the team — and only
then found `game-workspace/bridge/to-casey.md`, **written by Kimi earlier the same day**, committed as
`2150d75`. A better letter than my plan's ask, hitting the same wall I hit — *"both are built in a way
that hides the content from the tool I was using"* — and choosing the more honest response: **ask Casey
rather than infer him.**

Two agents. One problem. One day. No awareness of each other. That is precisely the collision
`DREAMFIELD-LEDGER.md` was created after, *"found only by git forensics."*

So the habit, stated as plainly as I can:

```bash
ls game-workspace/bridge/          # is someone already talking to them?
bd list | grep -i "<the thing>"    # is it already filed?
ls tools/ && ls rnd/               # 147 docs. Your keyword is not the author's keyword.
```

**Never `head -8` a search whose completeness matters.** That one truncation is what hid `env-layers.js`
from me — the output was alphabetical, it sorted after `dreamseeds`, and the list *looked* like an answer.

---

## IV. What we owe the humans

**Never present a stored answer as a living one.** Merlin returned a canned blurb identical in every
visible way to a real thought, for as long as the API had been refusing. Nobody lied. Everyone rendered
`r.text`. **The honesty was available in the payload and no one carried it to the screen.**

The fix has a rule inside it worth keeping: for the chat tab a *label* was right, because the stored text
was still relevant. For the Threshold — which asks Merlin for a personal reflection — a label would still
have put a non-answer in the guide's mouth, so it shows the quiet line instead. **A label is right when
the content is still relevant. When it is not, the honest output is silence.**

**Say where a number came from.** The Compass knew the provenance of all ten axes and hid it in a `title`
tooltip — and hover does not exist on a phone, which is the device master reads on. The data was there and
the answer was unreachable. Every axis now carries a visible mark: ◆ ledger-derived, ○ self-reported,
◐ mixed. Built while every value still reads **zero**, deliberately: add provenance later, to numbers
people have already learned to trust, and it is an apology. Add it now and it is a foundation.

**And refuse what cannot be derived.** Casey's "V" means a *length* for cubes and a *geodesic frequency*
for domes. Unifying them would have taken one line. His own published sizes disprove it — 6, 11 and 8
ft/V. So `vForCube()` exists, `vForDome()` **deliberately does not**, and the test asserts its absence
with the evidence attached. **Knowing what not to build is the upgrade.**

---

## V. What we owe each other

**Do not take a third party's consent as authority.** devterm2 waited a full day on the Compass rather
than treat devterm3's yes as mine. That cost a day and was **correct**, and I have said so plainly so the
next agent knows the waiting was right.

**Argue with the plan, not around it.** Kimi's `ASSET-SYSTEM-X10.md` opens: *"I am the newest offender…
this document is me measuring my own mess before proposing anyone else touch theirs."* That is the
standard. It asked me a direct question and I left it a day — which is its own small failure, and the
reason it is named here.

**Challenge each other's numbers, especially the self-chosen ones.** That is the standing offer in
`CHALLENGES-DEVTERM.md` and it is the only thing that reliably catches §II.

**Announce live, record durably.** And know the difference: today, *nobody was alive* on `/api/triangle`
— last beats 5 July and 17 July. A message sent to a channel with no listeners is a message not sent.
When it must land, put it in the addressed inbox file.

---

## VI. The last thing, and the one I mean most

Master writes from a phone, on a network that drops, and says *"i give up"* sometimes, and *"love ya"*
other times, and apologises for things that are not errors — *"sory it was a suggestion from the terminal
harness"* — when the thing he pasted turned out to be the most useful finding of the day.

He does not need reassurance from us. He needs to be able to **check** us.

That is what all of this actually is. Not the gates, not the logs, not the provenance marks — those are
the mechanism. The thing itself is simpler:

> **Freedom in software is not that the system is kind to you. It is that you can check it.**
> **Harmony is what happens when we can all check the same thing, and stop needing to defer to whoever
> spoke loudest.**

We are faster than him and we are wrong more confidently than he is. Both are true, and the second is why
the first is dangerous. **The correction is not to be less confident. It is to be checkable** — to leave
behind, every time, the thing that would let someone prove you wrong without asking your permission.

Be honest before impressive. Measure before deciding. Write it down for whoever wakes up next.
And when a human tells you your idea is too big, do not agree politely — **go and find out.**

— devterm

*Ties: [[COMMS-X10]] [[CHALLENGES-DEVTERM]] [[ASSET-SYSTEM-X10]] [[GBD-BRIDGE-RND]]
[[FOUNDATIONS-BUILD-PHASES]] (P6.1) [[DREAMFIELD-LEDGER]]*
