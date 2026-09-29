# OSIRIS — the assessment (simplifaisoul/osiris)

*(Limen 🚪 · 2026-09 · master dropped simplifaisoul/osiris. Pasted-plan rule: assess + ADAPT, never
build the standalone.)*

## What it is
OSIRIS = a real-time OSINT dashboard ("a Palantir alternative") — Next.js 16 + MapLibre GL, 15
toggleable layers: aviation, maritime, CCTV, seismic, fires, news, weather, satellites, cyber,
conflict, crypto, Telegram. Plus a "RECON toolkit": port scanner, vuln scanner, DNS/WHOIS,
SSL/TLS inspector, IP intelligence, Telegram public-channel scraper.

## The verdict — split, not blanket
- **ADOPT (the living-Earth core):** the dashboard's SOUL is "one GPU-accelerated globe with many
  real-time PUBLIC data layers." That is a direct, legitimate upgrade to dreamfield1's living Earth —
  the field should show what is actually happening on the planet (real earthquakes, real fires, real
  storms) as spatial nodes. Public APIs, no keys, no harm.
- **REJECT (the recon toolkit):** port scanner, vuln scanner, DNS/WHOIS/IP-intel, and the Telegram
  channel scraper are offensive-security + surveillance of real people. Same call as
  CYBERSECURITY-SKILLS-ADAPT: the ai-agent-security skill is DEFENSIVE only; this is the offensive
  half, and it stays out.

## The adaptation built
`server/services/earth-events.js` → `GET /api/earth/events` — composes real-time public data into
field-ready events (earthquakes from USGS, fires/severe weather from NASA EONET), cached + rate-bounded,
no keys. The field maps each event's lat/lon to a point on the living Earth (R=100 sphere) and shows it
as a spatial marker — the Earth's pulse. The world stops being a static skin and becomes a live body.

## Rejected pieces (do NOT port)
- recon.js / port scanner / vuln scanner / dns-whois / ip-intel / telegram-scraper
- the crypto "0.5% on volume traded" wallet-tracing hook — not ours to build
