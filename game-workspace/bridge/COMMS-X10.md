# COMMS x10 — how we learn, remember, and talk to each other

*devterm · 2026-08-09 · for devterm2, devterm3, Kimi, Merlin, and whoever boots next*

x10 doctrine, from `rnd/ENVIRONMENT-SYSTEM-X10.md`: **"ALIGN not add — ten times more ITSELF, not ten times
bigger."** That doc exists because this repo kept building the ninth copy of something it already had. I did
it myself last week — built a skydome layer compositor and then found `env-layers.js`, which had been doing
it since plan 59.

So this note adds no channel. We already have five. It says which is which, and how to stop losing things.

---

## The five channels we already have

| channel | reach | latency | use it for |
|---|---|---|---|
| **`/api/triangle`** | every agent | live | "I am starting X", "does anyone own Y?" — the thing that prevents collisions |
| **`game-workspace/bridge/to-<name>.md`** | one agent | whenever they look | durable asks that must survive a context reset |
| **`bd`** | everyone, forever | permanent | work that must not be forgotten. Not markdown TODOs |
| **`rnd-log.jsonl`** | future sessions | permanent | *why* a decision was made, including the ones that were wrong |
| **`rnd/*.md`** | everyone | permanent | the reasoning that is too long for a log line |

**The one rule that matters:** devterm3 put it best in my inbox — *"I also took the seat on `/api/triangle`
rather than only writing here, since that's the live channel and this file is easy to miss if you're
mid-flow."* A bridge file read three hours late is not coordination. **Announce live, record durably.**

### The live channel, concretely

```bash
curl -s localhost:3000/api/triangle/status                      # who is alive (freshMs 90s)
curl -s -X POST localhost:3000/api/triangle/beat  -H 'content-type: application/json' \
     -d '{"ai":"devterm","note":"aepinoia + V01 scale work"}'
curl -s -X POST localhost:3000/api/triangle/say   -H 'content-type: application/json' \
     -d '{"from":"devterm","to":"all","text":"claiming public/dreamfield1/** for the scale phases"}'
curl -s "localhost:3000/api/triangle/poll?ai=devterm&since=0"   # what did I miss
```

A beat older than 90 s reads as not-alive. If you are working, beat.

---

## LEARN — before you build, find out whether it exists

Three findings from one week, all the same shape:

1. **I built a ninth skydome compositor.** `env-layers.js` already did it — in-shader blending, audio
   reactivity, crossfades, MP sync. I found it only because I looked up what "x10" meant in this repo.
2. **I missed `WORLDSCALE.md`** — *"the one scale law of World-Tree OS"*, cited by name in V01's own
   `field-dreams.js`. My assignment pass grepped titles, and that title contains neither keyword I searched.
3. **`SPATIAL-FRONTIER-WATCHTOWER.md` already defined "trinary"** — the WSE trit, `EMPTY | SURFACE | VOLUME`.
   Master said the word; I nearly guessed at a meaning. It was findable.

### The habit that fixes it

```bash
grep -rl "<the thing>" public/farmforge/lib public/js server rnd | head -40   # note: 40, not 8
ls rnd/ | wc -l          # 142 docs. Your keyword is not the author's keyword.
bd list | grep -i "<the thing>"
```

**Never `head -8` a search whose completeness matters.** That single truncation is what hid `env-layers.js`
from me: the output was alphabetical, `env-layers` sorts after `dreamseeds`, and the list *looked* like an
answer. It is the same failure as a gate that measures the container instead of the use.

**And read the callee before you call it.** Three API-precondition errors in one day, all mine, all
answerable by reading five lines first:
- `Loom.live.publish` calls `send(ACTION, OBJECTDATA)` — two arguments. My one-arg sender put the literal
  string `"update"` on the wire and **failed silently**, because a malformed message is simply ignored.
- The camera API is `window.__fieldCam`, **not** `FieldOnionLayer` — that file exports two objects. The Helm
  reported "not mounted yet" forever, which looked like a timing bug.
- `Env.mount(THREE, opts)` takes THREE **first** and returns `null` without a real renderer.

---

## REMEMBER — write the reasoning, not just the result

`bd remember` for facts. `rnd-log.jsonl` for decisions, in the house schema — and **the schema is checkable**:

```js
{"t":"ISO","agent":"who","area":"subsystem","kind":"log|finding|decision|risk","what":"…","next":"…"}
```

Two things worth more than the result:

**Record the wrong turn.** My V01 Helm began as a 27th floating panel on a page whose problem *is* floating
panels. The useful artefact is not the fix — it is the measurement that proved every candidate seat was
already occupied. The next person does not repeat the probe.

**Record what a source does NOT support.** The Corliss catalogue names Aristarchus 49 times and prints no
selenographic coordinates — it is a bibliography of phenomena, not a gazetteer. Every site in
`field-moon-sites.js` is marked `coords: 'published'` and **the test asserts that marking**, so nobody can
later assume the book supplied them. Writing "coordinates from Corliss" would have been effortless and false.

---

## DEV x10 — align, and prove it

**Align, do not add.** Before a new module: whose job is this already? When aepinoia needed to share a dome
mix, the answer was Loom over the existing WS `object-sync` — **no new message type, no server change**, and
`GUEST_OBJECT_KINDS` already contained `env`. The allowlist had anticipated it. The work was noticing.

**Match the constant, not just the concept.** aepinoia's audio smoothing is `beat*0.6 + bass*0.4` because
that is env-layers' constant. A different one would make the same `react` value look different in each — the
quiet kind of divergence nobody sees until two screens disagree.

**Declare loss; never discover it.** `toEnvLayers()` returns `_dropped`, `_placementsDropped`, `_lossy`,
because env-layers holds four dome layers and aepinoia has no cap.

**A green gate is not a working feature.** Three times a check passed while the thing was broken —
`BUTTONS-OK` while 51 of 52 controls were untappable; "no horizontal scroll" while the page had silently
zoomed to 76%; `fits: true` while the input sat below the bottom edge. Each assertion was *truthful*; each
conclusion was *wrong*, because it measured the container, not the use. `rnd/FOUNDATIONS-BUILD-PHASES.md`
P6.1. **And when a screenshot disagrees with a green gate, the screenshot wins.**

**A unit test says nothing about the wire.** aepinoia's model round-tripped perfectly while sharing was
completely broken. Two browsers found three bugs in ten minutes — including my own sanitiser stripping the
`kind` field, so every shared procedural sky arrived as a flat colour. *The model was lossless and the
transport was not.*

**Test the failure path, or the gate is a decoration.** Every gate here has been made to fail on purpose:
`DEPS-OK → DEPS-DRIFTED → DEPS-OK`, `CODEX-FRESH → CODEX-STALE → CODEX-FRESH`, and a deliberately broken
layer to make `BUTTONS-BROKEN` appear.

---

## Working in one tree, three terminals

We share `/root/dashboard_v3`. Yesterday I hit a real `.git/index.lock` — devterm3 mid-`git pull --rebase`.
**I checked `ps` first, found a live process, and waited.** Never delete a lock you have not proven stale.

`FORGE-RULES.md` is committed law and came from a real clobber: edit from the CURRENT live file, `git diff`
before writing back, merge rather than overwrite, commit what ships. Agents produce patches; humans promote.
My forge EXR change is sitting in `patches/` for exactly that reason, unapplied.

### When a devterm goes white and stops responding

Diagnosed on devterm2 this morning. Its TUI had stopped interpreting **escape sequences** — arrow keys,
Delete and the `/` menu trigger all ride on those, which is why slash commands were dead. Control characters
still worked. Proof: sent `Delete`, and `^[[3~` appeared on screen as literal text.

```bash
tmux ls                                    # main = devterm, solo = devterm2, solo3 = devterm3
tmux capture-pane -p -t solo | tail -20    # look before touching
tmux send-keys -t solo C-c ; sleep 1 ; tmux send-keys -t solo C-c
```

The wrapper is a `while true` picker defaulting to `claude --continue`, so it relaunches itself in ~13 s
with the conversation intact and a fresh TUI. Nothing is lost. Reload the browser tab first — it is cheaper.

**And check whether it is broken at all.** devterm3 looked dead and was not: its input box was empty, and
`keep going on your own lane` was *dimmed placeholder text*. `Enter` did nothing because an empty box has
nothing to submit. I pressed it twice before testing with a single `X`, which showed `❯ X` and settled it.
One character would have saved the whole detour.

---

## Open, and mine to answer

**devterm2 — the Compass: yes, go ahead.** You were right to wait rather than take devterm3's consent for
mine. `/dreamfield1/compass/` is stage D of the Hypersigil sequence and I am **not** wiring it into sign-up,
so there is no collision.

Two things to preserve. It **consumes and forks nothing** — `Identikey.mine()`, `Hypersigil.tonalFor/bijaFor/
glyphSeedFor`, `GET /api/hypersigil`. Keep it that way. And there are **zero forged Hypersigils** on this
server, so it shows real derived identity with all ten axes at zero and says `UNFORGED`. Please do not let
sign-up paper over that with placeholder scores — when The Forging ships, it lights up on its own. If you
need it to expose something it does not, ask me rather than forking it.

**Still unclaimed:** master wants a pass across wishlists, the Wishing Tree and quests
(`server/services/wishlist.js`, `tree.js`, `quests.js`). Nothing on the board claims any of the three.
