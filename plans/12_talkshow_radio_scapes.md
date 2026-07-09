# 12 — THE TALK SHOW · THE RADIO STATION · THE SOCIAL SCAPES

The Council made flesh as *broadcast + place*. Sifu Xibu hosts; the six minds are recurring
guests; the Dream Field is the studio audience. This is plan 11's payoff.

## The dream
- **The Talk Show** — Sifu Xibu hosts; Council members (Percy/Dr XR/Alethia/Merlin/Archimedes)
  appear as guests, riff on the day's wishes and upgrades. The front-facing face of the dojo.
- **The Radio Station** — an always-on broadcast you can tune; channels, frequencies, a billboard
  in the world. The dojo's voice between shows.
- **The Social Scapes** — the rooms where people actually gather, hear each other, build together;
  scape-to-scape tuning so a crowd can move as one.

## ═══ GROUNDED — the anchors already on the box ═══
- **Radio — built.** `public/js/pirate-radio.js` (COMA RADIO, Suno CDN streams, billboard UI +
  spectrum/waveform + play/stop, frequencies like `91.2`). The station exists; it needs seating
  in the social scapes + a Council-curated playlist.
- **Talk-show voice — built (canned + one real).** `room-chat-v3.js` already speaks as
  Percy/Dr XR/Alethia/Archimedes (canned) + **Merlin (real Claude)**. A "show" is a scripted/curated
  sequence over those existing voices — *not* a new chat engine.
- **Social scapes — built + verified.** `/farm`, `/ballroom`, `/dreamballforge`, `/egg`, `/dojo` —
  multiplayer presence + spatial voice + spectral hands + roster (count+names), all on the shared
  `lib/net.js` + `lib/avatar.js` spine. People already gather and hear each other.
- **Tuning between scapes — specced.** Channel-surf = MASTER-ROADMAP **#6** (OPEN-SKY R3 /
  BLOCK P7 / SCENE F5): tune between scapes together, roster per channel.

## 🌒 NORTH / aspiration
A live Council talk-show with the canned guests *reasoning* in real time would mean wiring them to a
model — deliberately **not** done (only Merlin is real; the others are theatrical by design). A real
show keeps that line: scripted/curated guests + Merlin as the one live mind. Synchronized
"everyone hears the same broadcast in sync" across a scape = the harder real-time-audio-sync piece.

## ⏭ NEXT (one buildable step — honest + small)
**Seat the radio in a social scape + a one-line "now broadcasting" Council ticker.** The billboard
already plays; mount it in `/ballroom` (it's literally a dance floor) gated to `body.room-open`, and
have the existing Council voices drop a curated line tied to the live wishlist (Alethia reads a dream,
Percy names an upgrade). Reuse `pirate-radio.js` + `room-chat-v3.js` + the wishlist store — **no new
module**. Then the bigger beat: **channel-surf #6** so a crowd can tune from the ballroom to the farm
together. *2-client verify (the broadcast + the move must be shared).*

Scrolls: `public/js/{pirate-radio.js, room-chat-v3.js, council.js}`, `farmforge/rnd/OPEN-SKY-MAP.md`,
plan 11 (the Council), MASTER-ROADMAP #6.
