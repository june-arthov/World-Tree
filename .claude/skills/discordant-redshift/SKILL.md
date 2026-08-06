---
name: discordant-redshift
description: The non-expanding-universe corpus in the V01 library — Arp's discordant redshift associations, Seeing Red, and Lerner's MNRAS 2018 surface-brightness/size paper. Use when reasoning about, citing, or building dreamfield content from these sources. Enforces the hard rule that these are minority claims and must never be wired silently into the sim's physics or its verification gates.
---

# discordant-redshift — a contested corpus, handled honestly

Three sources in `rnd/dreamfield1/library/`, each with a cited `DIGEST.md`:

| slug | what | standing |
|---|---|---|
| `haltonarp-catalogueofdiscordantredshiftassociations` | Arp's catalogue of quasar/galaxy associations | observations real; **interpretation rejected** by mainstream cosmology |
| `halton-arp-seeing-red-red-shift-cosmology-and-academic-science` | Arp 1998, the book-length case + academic history | **an argued polemic**, by his own framing |
| `observations-contradict-galaxy-size-and-surface-brightness-predi` | Lerner, **MNRAS 477, 3185 (2018)** | **peer-reviewed in a top journal**, minority conclusion |

## The rule that matters most

**Never let these claims enter the sim's physics or its gates, and never present them as settled.**

The dreamfield's astronomy is verified against published JPL/IAU values — `check-dreamfield-live` measures
drawn planetary radii against published radii and Kepler residuals against Kepler's third law, and it has been
green at 0.000% worst departure. That gate is the boundary. A "redshift is not distance" assumption reaching
the rendering path would corrupt the one thing about this project that is objectively checkable.

If a cosmological rendering is ever built above the `galaxy` rung, the honest form is a **labelled toggle
between two named cosmologies**, defaulting to concordance — never a silent default, never an unlabelled
"realistic" mode.

## Do not flatten the three into one position

They differ in kind, and collapsing them into "the anti-Big-Bang sources" would be the easiest way to be
wrong:

- **Lerner 2018** applies **standard tests** — Tolman's surface-brightness test (Tolman 1930, 1934) and the
  radius–redshift relation — and passed MNRAS review. Its quantitative attack on merger-driven size evolution
  is its strongest part and cites mainstream observations against mainstream predictions.
- **Arp's Catalogue** is an observational compilation with an explicit probability argument.
- **Seeing Red** is advocacy plus institutional history, resting on coherence across many results rather than
  any single decisive observation — which Arp states outright.

## The numbers worth knowing

**Lerner's mechanism** — the two cosmologies genuinely differ, and visibly:

| | expanding | static |
|---|---|---|
| surface brightness at fixed luminosity | ∝ (1+z)⁻³ (AB mag) | constant |
| angular radius at fixed luminosity | increases for z > 1.25 | declines with z |

Its load-bearing assumption is **d = cz/H₀**, defended on the grounds that the resulting distance modulus
differs from concordance by **at most 0.2 mag for z < 4.5**. Interrogate that 0.2 first — the whole argument
travels through it.

Its sharpest observational point: Peralta de Arriba et al. (2015) report M_dyn/M_stell as low as **0.4** for
z > 0.5 samples, which would put total mass below stellar mass. That is a real problem in the literature
regardless of which cosmology you hold.

**Arp's probability argument** — for the 3C pair across NGC 470/474 (Arp 227): 50 bright radio quasars over the
northern hemisphere → 1 per 320 sq deg → **5 × 10⁻⁶** chance of both falling that close to an arbitrary point,
before compounding with alignment.

**Where to press it:** not the arithmetic but the reference class. The probability of *this* configuration
around a *pre-selected* galaxy is not the probability that *some* such configuration exists among all galaxies
and all alignment criteria that could have been searched. For any example you intend to rely on, establish
whether the sample was defined before or after the alignment was noticed. Arp's strongest counter is
repetition across independent surveys — 3C in the north, Parkes in the south.

## What is genuinely usable

1. **The objects.** Disturbed galaxies with jets, bridges and bright companions, with real catalogue
   identifiers — IC 1767, NGC 470/474 (= Arp 227), NGC 7541, 3C 273. Real, photogenic, and usable as scape
   material no matter who is right. Resolve coordinates through a catalogue; never invent them.
2. **The geometry as a design idiom.** "Two bright things paired across a disturbed third, aligned" is a
   striking arrangement drawn from real plates.
3. **The history as lore.** A dissident observer at the best telescope in the world, finding structure everyone
   else calls coincidence, losing observing time over it. For a project with crew, roster and console layers
   and an in-world knowledge system, that is ready-made narrative. Using it as *story* claims nothing.

## How to cite

Give the standing with the claim, in one breath — "Lerner (MNRAS 2018, peer-reviewed, minority position)
argues…", "Arp catalogued these alignments; mainstream astronomy reads them as chance projections". Never
"studies show". Never strip the attribution. If a V01 feature ever displays one of these claims to a user, the
mainstream reading must be available in the same view.
