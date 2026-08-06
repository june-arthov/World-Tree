# Lerner (2018) — *Observations contradict galaxy size and surface brightness predictions that are based on the expanding universe hypothesis*

Eric J. Lerner, LPPFusion Inc. **MNRAS 477, 3185–3196 (2018)**, doi:10.1093/mnras/sty728. Received 2017
August 13, accepted 2018 March 15. 12 pp, 10,134 words. Citations to `text/pNNNN.txt`.

**Standing of this source: peer-reviewed in a leading journal, minority conclusion.** MNRAS is top-tier and
this paper passed its review, so the *analysis* is not fringe. Its conclusion — that the universe is not
expanding — is rejected by the large majority of cosmologists. Both halves of that sentence are true and
should travel together whenever this is cited. The tests it uses (Tolman surface-brightness, radius–redshift)
are entirely standard.

## The mechanism it turns on

Two predictions differ sharply between expanding and static cosmologies (p0001):

| quantity | expanding universe | static universe |
|---|---|---|
| surface brightness of a given object | ∝ **(1+z)⁻³** in AB magnitudes — falls very fast with z | strictly **constant**, independent of z |
| angular radius at fixed luminosity | **increases** for z > 1.25 | **declines** monotonically with z |

The surface-brightness half is **Tolman's test** (Tolman 1930, 1934) — it tests "for the reality of universal
expansion" and is not Lerner's invention.

## What the paper argues

1. Prior work (Lerner 2006, 2009; Lerner, Falomo & Scarpa 2014) found disc-galaxy SB data from GALEX and the
   Hubble Ultra-Deep Field compatible with a static universe where **z ∝ distance at all z** — the "static
   Euclidean universe" (SEU) hypothesis (p0001).
2. This paper takes on the conventional escape route: the universe *is* expanding, but galaxies of a given
   luminosity were **physically smaller** at high z (size evolution). It argues the radius data for both disc
   and elliptical galaxies contradict **every published size-evolution prediction** (abstract, p0001).
3. Correcting for **telescope resolution** makes the r–z relations for discs and ellipticals *identical* —
   which the paper reports as excellently fit by SEU predictions (abstract, p0001).

## The quantitative attack on merger-driven size evolution (p0011)

This is the part with checkable arithmetic, and it is the paper's strongest section:

- **Major mergers:** only ~1/5000 of existing ellipticals have radii comparable to those hypothesised for
  z = 2.3 objects, so ~20 collisions would be needed to deplete the undisturbed population that far. Observed
  major-merger rate since z = 2.3 (Man, Zirm & Toft 2014) is **an order of magnitude lower** — about 2 mergers
  (one major, one minor). Lopez-Sanjuan et al. 2014: 0.57 mergers for quiescent, 0.26 for star-forming since
  z = 1. Mundy et al. 2017: 0.5 mergers since z = 3.5.
- **Minor mergers:** Trujillo, Ferreras & de la Rosa (2011) require ~10 mergers since z = 10, ~20 since
  z = 2.3 — again an order of magnitude more than observed.
- **Both merger routes** imply stellar mass in passive ellipticals grows over time; Bundy et al. 2017 observe
  no such increase.
- **Velocity dispersion:** the maximum observed increase is a factor 1.33 at z = 1.6, implying a radius
  decrease of 1.76 — but assuming expansion, the observed radius decrease is **3.5**, requiring dynamical mass
  a factor of 2 lower relative to stellar mass than today. Di Teodoro, Fraternali & Miller (2016) find *no*
  change in disc-galaxy velocity dispersion at z = 1.
- **The sharpest point:** Peralta de Arriba et al. (2015) report M_dyn/M_stell as low as **0.4** for z > 0.5
  samples. Lerner: "Clearly this is physically impossible – the total mass cannot fall below the stellar mass
  (unless one wants to hypothesize a new form of dark matter with negative mass!)". Rescuing it via the virial
  coefficient needs a factor-5 increase by z = 2, which he says no physical model supplies.

## The assumption to keep visible

SEU needs a distance law, and it uses **d = cz/H₀** (p0001). Its defence: the relation is well-confirmed
locally, and the resulting distance modulus is "virtually the same" as concordance cosmology across the
relevant range — differing by **at most 0.2 magnitudes for z < 4.5**, with the fits converging as concordance
values are revised. That 0.2 mag is the number to interrogate first if you want to test the paper, because the
whole argument travels through it.

## Bearing on the dreamfield

**None, directly, and that is deliberate.** The dreamfield renders the Solar System and the local stellar
neighbourhood, where z is irrelevant and `check-dreamfield-live` asserts planetary radii and Kepler residuals
against published values. Nothing in this paper touches that, and nothing in it should be allowed to.

Where it *could* matter is any future rendering of deep-field galaxies at cosmological distance — a scale
above the current `galaxy` rung. If that is ever built, SB ∝ (1+z)⁻³ versus SB constant is a visible,
photographable difference, and the honest way to offer it is as a **labelled toggle between two named
cosmologies**, never as a silent default.
