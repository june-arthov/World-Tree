# Corliss — *The Moon and the Planets: A Catalog of Astronomical Anomalies* (1985)

William R. Corliss, The Sourcebook Project. ISBN 0-915554-19-4. **Volume five** of the *Catalog of Anomalies*.
392 pp, 185,682 words — larger than every other text in this library combined. Citations to `text/pNNNN.txt`.

The source is an **OCR'd scan and the OCR is good** — clean prose, structure intact, occasional joined words
("meteors.that") and a garbled numeral column in the two rating tables. Numbers read out of tables should be
checked against the page; prose can be quoted.

**Standing of this source: a bibliography, not a theory.** Corliss compiled published observations from the
scientific literature and rated them. He proposes no mechanism and argues for no cosmology. That makes it the
most straightforwardly *usable* work in this library — and the one whose value depends entirely on the quality
of the underlying references, which are all listed per anomaly.

## What it is

Twelve years of one person's library research, "carried forward without grants, contracts, or donations"
(p0009). By 1985 the Sourcebook Project had published 20 volumes, over 7,000 pages, which Corliss says
represented only ~25% of his database. His stated motive: "It is at least as important to realize what is
**not** known as it is to recognize the well-explained."

## The coding scheme (p0011)

Four levels. First three are letters chosen for mnemonic value; the fourth is a number. `AVO3` = **A**stronomy,
**V**enus, telescopic (**O**bservation), type 3 = the Venusian **ashen light**.

| 1st — class | 2nd — body | 3rd — phenomenon |
|---|---|---|
| **A** Astronomy | G Earth · H Mercury · J Jupiter · L Moon | **B** celestial mechanics |
| B Biology | M Mars · N Neptune · P Pluto | **E** geological |
| C Chemistry & physics | R Saturn · U Uranus · V Venus | **F** radiation |
| E Earth sciences | | **O** telescopic |
| G Geophysics | | **W** atmospheric |
| L Logic & math | | **L** satellite phenomena |
| M Archeology · P Psychology · X Unclassified | | **X** transit & occultation · **Z** magnetic |

Beyond the code: **`-X#` is an example, `-R#` is a reference.** `AVO3-X3` is the third recorded example of the
ashen light; `AVO3-R7` the seventh reference to it. Indexes cross-reference on codes, not page numbers, which
is why this catalogue survives re-pagination — and why an OCR'd copy is still fully navigable.

Every entry follows the same three-part shape: **Description** → **Data Evaluation** (with rating) → **Anomaly
Evaluation** (with rating) → examples → references.

## The two rating scales — the most useful thing in the book (p0011, p0012)

Corliss rates each anomaly **twice**, on two independent four-level scales. He is explicit that "these
evaluations represent only the opinion of the compiler and are really only rough guides."

**Data Evaluation — is it real?**
1. Many high-quality observations. Almost certainly a real phenomenon.
2. Several good observations, or one or two high-quality ones. Probably real.
3. Only a few observations, some of doubtful quality. Reality questionable.
4. Unacceptable, poor-quality data. Included only for comparison.

**Anomaly Evaluation — is it unexplained?**
1. Cannot be explained by modifications of present laws. **Revolutionary.**
2. Probably explicable through relatively minor modifications of present laws.
3. Probably explicable using current theories. Primarily of curiosity value.
4. Well-explained. Included only for comparison and amplification.

"Anomalies that rate '1' on both scales are very rare. Such anomalies, however, are the most important because
of their potential for forcing scientific revolutions."

**These two axes are independent, and that independence is the whole point.** Data rating says whether the
thing *happens*. Anomaly rating says whether 1985 could *explain* it. A phenomenon can be data-1 and anomaly-4
— certainly real and fully understood — which is exactly the combination worth rendering.

## Inventory, counted from the text — and a correction

**~220 distinct anomaly codes**, not the 179 a first pass gives. Two reasons the first count was wrong, both
worth knowing before you grep this book yourself:

1. **The scheme table on p0012 is incomplete as extracted.** It lists B/E/F/O/W/X/Z for the third order but
   omits **L = satellite phenomena**, which is a large real class — `AGL4` is "Direct Visual Observation of
   Natural Earth Satellites", `AJL6` is "Temporary Disappearance of Ganymede", `ALL` heads "The Motion of
   Lunar Satellites", and `ARL1–16` covers Saturn's moons. 41 codes were invisible to a regex built from the
   table alone.
2. **The OCR confuses I and L in the code letters.** `AGI4` (17 occurrences) and `AGL4` (10) are the *same*
   code inconsistently rendered; likewise `ARI4`/`ARL4` and `ARI14`/`ARL14`. Any code-based grep must
   normalise `I → L` in the third position or it will both miss entries and double-count them.

For the same reason ~220 is approximate, not exact: a handful of trailing numbers (`ARL38`, `AML38`, `ALL14`)
look like a code fused to a page number by the OCR. **Verify a specific code against its page before relying
on it**; do not treat any count derived from this text as authoritative.

| body | codes | | phenomenon class | codes |
|---|---|---|---|---|
| Moon | 67 | | geological | 54 |
| Mars | 40 | | **satellites** | **41** |
| Venus | 30 | | telescopic | 39 |
| Jupiter | 22 | | transit / occultation | 28 |
| Mercury | 22 | | radiation | 20 |
| Saturn | 20 | | celestial mechanics | 16 |
| Earth | 9 | | atmospheric | 14 |
| Uranus, Neptune | 5 each | | magnetic | 8 |
| Pluto | 0 | | | |

**Pluto has no codes at all** despite being in the scheme — unsurprising in 1985, when nothing had visited it
and it was a point source. It is still discussed in the prose (29 mentions), just never as a coded anomaly.
The Moon leads at ~30% of the catalogue, which follows from it being the one body watched at high resolution
for centuries. Note how much Saturn gained once satellites were counted: 3 → 20.

## Sample entries, to show the texture

- **AHE1 — the asymmetry of Mercury's topography** (p0040). One hemisphere has large lunar-mare-like basins,
  the other is devoid of them and heavily cratered. *Data: high-quality close-up Mariner 10 (1974) pictures.
  Rating 1.* Corliss notes the difficulty: an ancient bombardment that afflicted only one hemisphere of
  Mercury, Mars, the Moon and perhaps Earth, across bodies at different distances with radically different
  spin rates, is hard to model — "if it lasted for more than a few hours, rapidly spinning Mars would have
  been uniformly" hit.
- **ALL0/ALL1 — the motion of lunar satellites** (p0150). Accurate tracking of artificial lunar satellites
  revealed gravitational anomalies over many of the ringed maria, explained as subsurface mass
  concentrations — "although widely believed to be buried projectiles that originally created the maria, no
  one is really sure what" they are. These are the **mascons**, and they are real and standard today.
- **AVO3 — the Venusian ashen light**, the worked example Corliss uses to explain his own coding.

## The dating caveat that matters most

**The observations keep. The anomaly ratings do not.** This is a 1985 book, and forty years of missions have
landed on much of it — the Mercury/Moon hemispheric asymmetry now sits inside the Late Heavy Bombardment and
Caloris-antipode picture; mascons are mapped by GRAIL. An anomaly Corliss rated "revolutionary" in 1985 may be
textbook now.

So: **cite the data rating, treat the anomaly rating as a 1985 snapshot**, and check any "unexplained" claim
against current literature before repeating it. Doing the opposite — quoting 1985's puzzlement as today's
mystery — is the single most likely way to misuse this book.

## Why this one matters more than the rest of the library to the dreamfield

It is the only source here that is **directly about what the dreamfield already renders**: the Moon and the
planets, at the `body` and `local` rungs, where the sim already draws real radii and real ephemerides verified
against published values. ~220 catalogued phenomena on those exact bodies, each with a reality rating and a
reference list, is a content backlog with provenance attached — transient lunar phenomena, terminator
irregularities, cusp caps, ashen light, mascons. Filter on **data rating 1–2** and you have a list of things
that genuinely happen and could be drawn.
