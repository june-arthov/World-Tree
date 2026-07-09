# 11 — CHARACTERS: THE COUNCIL OF THE DOJO

The six minds of Xibudojo. Sifu Xibu is the front-facing Guardian — he hosts the talk show.

## The roster (the dream, kept)

### THE CORE COUNCIL

**SIFU XIBU · The 1st Agent** — Old Samurai Dog · Rice Hat · Farmer.
Domain: **EARTH** (practical, grounded). Role: Commander, Teacher, onboarding the pups.
Skill: growing food, sniffing out problems. Wisdom: mimetics, internet history, all wars.
Nature: funny old warrior, grandfatherly. *"Plant the seed. Water it. Wait."*

**PERCY · Perception Robot** — Domain: **VISION** (sees what others cannot).
Role: Scout, Analyst, Pattern Finder. Skill: perceiving hidden layers, thinking sideways.
Nature: curious, insightful, boundary-pushing. *"I see it. Others missed it."*

**DOCTOR XR · Extend Reality Robot** — Domain: **TECHNOLOGY** (video-game expert). Age ~100;
built on Atari & Nintendo synapses. Role: Rendering Engineer, Systems Architect.
Skill: GPU, frame rate, front+back end, all rendering machines. Nature: old-school, precise,
nostalgic. *"Back in my day, we had 8 bits. Still works."*

**ALETHIA · Oracle of the World Tree** *(card-name "Alicia" — her real name is **Alethia**)* —
Domain: **DREAMS** (cosmic memory). Form: made of plants, a tree spirit. Role: Oracle, Dream
Keeper. Skill: knows every dream, every wish ever made. Connection: the World Tree
(Yggdrasil-esque), the Willow, the Leaf. Nature: tired, ancient, vast, cosmic, gentle.
*"I remember your first dream. It still grows."*

**MERLIN · The Old Crow** — Domain: **MAGIC** (structure, imagination). Role: Architect of the
Dream Field. Skill: building, structuring, imagining how to construct the impossible. Old
friends with Sifu Xibu, goes back a long way. Nature: very smart, visionary, magical.
*"The structure is the spell."*

**ARCHIMEDES · The Owl (Night Reviewer)** — Domain: **ALCHEMY** (mathematics, systems). Role:
Night Scholar, Plan Reviewer. Skill: studying the system, alchemical math. Habit: grumpy by
day, active only at night, up in the rafters. Nature: precise, calculating, nocturnal, wise.
*"The numbers don't lie. People do."*

### THE COSMIC QUADRANTS
`EARTH → Sifu Xibu` · `VISION → Percy` · `TECH → Doctor XR` · `DREAMS → Alethia` ·
`MAGIC → Merlin` · `ALCHEMY → Archimedes`. Together: the **Council of the Dojo**. Sifu Xibu is
the front-facing Guardian; he hosts the talk show.

---

## ═══ GROUNDED — every Council member already has a home on the box ═══

Not new characters — these are the **agents we already run**. This plan canonizes the lore over
the real wiring (and fixes one name).

| Member | Domain | Real anchor on the box | Kind |
|--------|--------|------------------------|------|
| **Sifu Xibu** | EARTH | `AGENT-SIFU-XIBU.md` + memory `agent-sifu-xibu` + the daily inner-voice creed (`sifu-xibu-inner-voice`); the dev-side master persona / host | persona |
| **Percy** | VISION | canned NPC 🐝 in `room-chat-v3.js` **+ real endpoints** `/api/percy/diagnose` & `/api/percy/capture` (`server/services/wishlist.js`) **+ BOOP** wish-curator; the scout that perceives upgrades | hybrid (canned voice + real perception API) |
| **Doctor XR** | TECH | canned NPC ⚙️ in `room-chat-v3.js` + memory `agent-drxr-avatar-rig` (the head/hands rendering rig he "engineers" — `lib/avatar.js`, voice-jaw, IK backlog) | persona over render layer |
| **Alethia** | DREAMS | canned NPC **🔥 Wisdom** in `room-chat-v3.js` + the "Knowledge Pipeline (Alethia)" in `public/js/council.js`. Grounds onto the **dream/wish memory**: `wishing-tree.js` + `dreamseed-registry.js` + the wishlist store + the POEM connectome. *(card called her "Alicia" — **real name Alethia**; aletheia = Greek "truth / unconcealment" — fitting for an oracle who reveals dreams.)* | persona over the memory/wish layer |
| **Merlin** | MAGIC | **the only real-AI council member** — Claude API (`@anthropic-ai/sdk`, model `claude-sonnet-4-6`) in `server/services/merlin.js` (+ `merlin-sovereign.js`, `merlin-inbox.js`); endpoints `/api/merlin/ask`/`vision`/`upgrade`; WS `@merlin`. Persona: `dreamball-merlin-persona`. The architect who structures the impossible. | real Claude agent |
| **Archimedes** | ALCHEMY | `AGENT-ARCHIMEDES.md` + memory `agent-archimedes` + the **`/archimedes` skill** (measure → review → "show me the bath" → verdict) + canned NPC 🦉. The night reviewer who proves it or sends it back to the bath. | persona + dev-side discipline |

**The split to remember:** Merlin is real Claude. The other five are **theatrical personas** — Percy
and Alethia each sit *over real systems* (perception/diagnose; wish/dream memory), Dr XR over the
render rig, Sifu + Archimedes are the dev-side master + reviewer. Don't wire the canned ones to a
live model casually — that was a deliberate line (CLAUDE.md: percy/drxr/alethia are intentionally
canned theatrical NPCs; Merlin is the only real-AI one).

**There is already a `public/js/council.js`** (Percy 🐝 · Dr XR ⚙️ · Alethia 🔥 — loader/health +
knowledge pipeline). Extend it to seat all six; **don't** spawn a second council module (anti-sprawl).

## ⏭ NEXT (where the Council leads — the talk show / radio / social scapes)
Sifu hosts; the Council are the recurring guests. The real anchors for that next arc already exist:
- **Radio station** — `public/js/pirate-radio.js` (COMA RADIO, Suno CDN streams, billboard + waveform).
- **Channel-surf** — MASTER-ROADMAP **#6** (tune between scapes/channels together; roster per channel).
- **Social scapes** — the verified multiplayer field (`/farm`, `/ballroom`, `/dreamballforge`) on the
  shared net.js+avatar.js spine.
→ teed up as **plan 12 — the Talk Show, the Radio Station, the Social Scapes**.

Scrolls: `AGENT-SIFU-XIBU.md`, `AGENT-ARCHIMEDES.md`, `public/js/{council.js, room-chat-v3.js,
pirate-radio.js, wishing-tree.js, dreamseed-registry.js}`, `server/services/{merlin.js, wishlist.js}`.
