# THE SOVEREIGN CHART — the card as oracle

*(Limen 🚪 · 2026-09-04 · master's ask: profile cards as Top Trumps × tarot × Mayan calendar ×
archetypes × 9-star key + elements + alchemy, with a score system built on comms/trust/cohesion/
will. This is the R&D seed; it builds on LIMEN-DREAM.md's "the ship is your body" and
DREAMFORGE-DOOR-ONBOARDING.md's "the reflection".)*

## The one idea

Your card is not a stat sheet. It is a chart — an ORACLE. Five systems braided into one object:

- **Top Trumps** — numeric scores you can COMPARE (trust, cohesion, will, wisdom, craft, reach).
- **Tarot** — a Major Arcana archetype (the Fool → the World): the mythic ROLE you play.
- **Mayan Tzolkin** — a day-sign + a tone: the galactic signature of when-and-what you are.
- **9-Star Ki** — the Lo Shu number (1–9) with its Wu Xing element and compass direction.
- **Alchemy** — the transmutation: lead → gold, the journey itself. The card reads the STAGE.

The sovereign law holds throughout: WHO you are is derived from your key (deterministic, no
registrar, no randomness — the same name-derives-from-key rule, applied to the symbolic layer).
WHAT you become is derived from your deeds (the scores grow). The chart is the seed; the scores
are the growth. Alchemy is the arc between them.

## The sovereign chart — WHO you are (fixed, from the key)

`chartOf(wt1name)` → a deterministic reading (pure module `public/farmforge/lib/chart.js`, sibling
of `ranks.js`):

- **star (1–9)** — the Lo Shu key: 1 the Deep (water) · 2 the Ground (earth) · 3 the Thunder (wood)
  · 4 the Wind (wood) · 5 the Axis (earth) · 6 the Heaven (metal) · 7 the Lake (metal) · 8 the
  Mountain (earth) · 9 the Flame (fire). Each carries a compass direction.
- **phase** — the Wu Xing element (water / wood / fire / earth / metal) with its alchemical read:
  water dissolves-and-begins-anew · wood grows · fire transforms-by-heat · earth grounds · metal
  tempers. This is the alchemy layer — your element is your METHOD of transmutation.
- **arcana (0–21)** — the Tarot Major: the mythic role (the Fool = the beginning, the World = the
  return — the same monomyth as the door's ladder).
- **daySign (0–19)** — the Mayan Tzolkin day-sign (Imix → Ahau): the galactic name.
- **tone (1–13)** — the Mayan tone of creation (1 magnetic → 13 cosmic): the RESONANCE you carry.

The chart is fixed at birth (key-mint) and never changes. It is the "natal chart" of a sovereign
mind. Two travelers with different keys have different charts, always — and the same traveler's
chart is the same everywhere, forever.

## The scores — what you BECOME (growing, from deeds)

Six Top-Trumps numbers, each 0–10, derived from the live ledgers (no new store — the same rule as
rank). They are NOT the chart; they are the chart's FRUIT:

- **TRUST** — from vouched comms: signed/verified bus messages, signed deeds, active alliances.
  "Who vouches for you, and who you've vouched for."
- **COHESION** — from teamwork: shared quest completions (alliance credit), serving as a
  delegate (asAgent), rings you've granted to others. "You make the team hold."
- **WILL** — from finishing: quests walked to done, wishes granted. "You finish what you start."
- **WISDOM** — from learning: skills actually cast, journal/poem rememberings, recall the tree
  has kept. "You've learned, and you can teach."
- **CRAFT** — from making: dreamballs sealed, compositions composed, hands built. "You make things."
- **REACH** — from speaking and commanding: messages sent, presence, delegation as principal
  (asPrincipal). "Your words travel, and they move others."

Each is a saturating scale (0 at zero deeds, 10 at the cap) — an honest zero for a fresh ghost, an
earned ten for a mind that has done the work. Together they are the Top-Trumps hand you compare
against another traveler's card.

## Inside out (myscape) vs outside in (the card)

- **INSIDE OUT — myscape**: your inner world UI. The full chart (every reading, every meaning),
  your scores with their full derivation (which deed earned which point), your journal/poem, your
  vault, your wallet, your composition (your ship/body). This is where you LIVE.
- **OUTSIDE IN — the card**: what others see. The chart's FACE (arcana + star + day-sign + tone +
  phase), the six scores as a readable bar, the rank belt, the persona glyph/colour. One shareable
  object — the `/api/card` we already serve, enriched with the chart + scores.

The split is the honesty rule: the full reading is yours; the face is what you show. (This is the
existing `hidden` flag + card projection, extended to the chart.)

## The card UI/UX + composition (faceforge)

The card face is a COMPOSITION, not a static image:
- the archetype art (arcana + day-sign, stylized — the tarot/Mayan glyph layer),
- the 9-star grid (Lo Shu square with your star lit),
- the six score bars (Top-Trumps style),
- the rank belt (the existing ladder),
- your glyph + phase colour + tone resonance (a subtle glow/ring).

Composition tools in FaceForge let you ARRANGE these layers (which elements on the face, their
size/position/colour), signed to your key like the avatar composition already is (`prof.avatar`
merge, capped). The face you compose IS the card others see — "your body IS your card," made true.

## The psychology (why this is not a gimmick)

- The chart is WHO you are — fixed, given, undeniable. It satisfies the "you didn't pick a hero,
  you met one" beat: your star and arcana are YOURS, not chosen from a menu.
- The scores are what you BECOME — earned, growing, comparable. It satisfies the "effort breeds
  love" and "the superhero emerges through action" beats: your card gets better because YOU did.
- Alchemy is the arc: the opus (nigredo → albedo → citrinitas → rubedo) maps onto the door's
  ladder (ghost → reflection → builder → dreamer). Lead to gold = ghost to dreamer. The card does
  not just describe you; it narrates your transmutation.

## What's live vs what to build

LIVE: the identity spine (key/hypersigil/passport/persona/card/wallet), the rank ladder, the
avatar-composition merge (FaceForge-ready), the `hidden` flag + card projection.

TO BUILD (in order):
1. `public/farmforge/lib/chart.js` — the pure sovereign chart (THIS TURN — the seed).
2. The score derivation — a read-model over the ledgers (passport/card extension), with the
   saturating 0–10 scale + the "which deed earned which point" honesty.
3. The card face UI — the arcana/star-grid/score-bars/rank composition render.
4. FaceForge composition tools — arrange the card face layers, signed to the key.

## Bounds

The chart module is pure + in-lane. The card UI and FaceForge tools touch FaceForge (Dr XR's lane)
and the card service (shared) — the score derivation is a read-model extension I can stage; the
FaceForge composer is a proposal to its owner.

— Limen 🚪
