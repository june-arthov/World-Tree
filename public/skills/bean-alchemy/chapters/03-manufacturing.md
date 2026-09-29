# Chapter 3 — Manufacturing: Finding the Forge

*Sourcing, QA/QC, and logistics. The one-line thesis: we are making candy that must behave like a pharmaceutical-adjacent product.* Everything flows from that tension — and from the CLEAN pillar: *a bean that clears shadows must itself be provably clean.*
Canon: defers to `core/schemas/formula.json` `safety_canon`.

---

## 1. The OEM/ODM Shortlist (Chinese contract manufacturers)

Treat listed prices/MOQs as **starting claims to verify in RFQ**, not facts — B2B-platform figures are marketing numbers.

| # | Supplier | Location | Key capabilities | Listed price | Listed MOQ |
|---|----------|----------|------------------|--------------|------------|
| 1 | Guangzhou Geerlun Biomedical | Guangzhou | Nootropic gummies, custom flavor engineering, precision dosing | $0.02–0.04 | 5,000 pcs |
| 2 | Shenzhen Huarongyuemao | Shenzhen | Private-label gummies, flexible packaging, logo customization | $0.10–4.50 | 5 pcs |
| 3 | Guangdong Sheyang | Guangdong | Melatonin gummies, customizable materials, claims 100% on-time delivery | $2.43–3.15 | 100 boxes |
| 4 | Xi'an Aogu Biotech | Xi'an | Nootropic gummies, sugar-free options, natural flavors, Kosher certified | Custom quote | Custom |
| 5 | Guangzhou Baiyunshan Jingxiutang | Guangzhou | "China Time-honored Brand" (est. 1790), 1,000+ formulations, GMP certified | Custom quote | Custom |

**How to run it:** (1) contact all five in parallel (parallel quotes = leverage); (2) score on responsiveness, certs *as documents* not claims, pectin/vegan capability, comfort with the full actives list; (3) down-select to 2–3 for the full RFQ; (4) **order paid samples from at least 2** — texture, bitter-botanical masking (ashwagandha and shilajit are genuinely hard to mask), and active stability can only be judged with beans in hand; (5) keep a second source alive — single-source supply is the classic small-brand failure mode.

**Fit notes:** Geerlun — price looks too good; probe what's included (actives? packaging? testing?). Huarongyuemao — 5-pc MOQ smells like a broker; verify factory vs. trader. Sheyang — melatonin experience is good, but confirm a melatonin-free line (cross-contact matters for the kids' Sprout Line). Xi'an Aogu — interesting for the adult low-sugar/allulose variant. Baiyunshan — strongest botanical sourcing + GMP story, likely least flexible; good for actives-heavy SKUs.

---

## 2. Required Certifications

Ask for **certificate documents with registration numbers**, then verify with the issuing body. "We are GMP certified" in an email is not a certification.

| Certification | Why we require it |
|---|---|
| **GMP** | The floor, not the ceiling. Without batch traceability, our per-batch COA promise (CLEAN) is meaningless. |
| **US FDA cGMP (21 CFR Part 111)** | **Non-negotiable for US import.** The brand owner is legally responsible for the contract manufacturer's compliance. Ask for FDA facility registration number + inspection history (483s / warning letters). |
| **ISO 9001** | Process discipline: documented procedures, corrective-action loops. Handles change requests and deviations professionally. |
| **Kosher / Halal** | Wider market at near-zero marginal cost; also a proxy for extra third-party audits. Pectin base (no gelatin) makes both realistic. |
| **BSCG Certified Drug Free** | Critical for gamer/athlete positioning (WADA/NCAA-adjacent buyers). We pursue it on the finished product, but the factory must support it — no banned-substance cross-contact on shared lines. |

**Also verify (not formal certs):** allergen-control program (Shadow Moon = tree nut), in-house heavy-metal testing capability, US/EU export documentation experience.

---

## 3. The RFQ Checklist

**Product specification**
- [ ] Full formula per SKU: 5 Council flavors, per-serving mg from `formula.json`, serving = 4 beans, bean ~3.0 g
- [ ] Candy base: apple pectin (vegan, **no gelatin**), panela sugar (+ allulose adult variant), fruit/vegetable colors only, zero artificial dyes, high-moisture soft chew, sugar-dusted
- [ ] Payload constraint: ~300–500 mg actives per 3 g bean — confirm per-serving numbers across a 4-bean serving
- [ ] Crimson only: 50 mg green tea caffeine/serving, 2:1 L-theanine — **segregated production**; Sprout Line must be verifiably caffeine-free
- [ ] Emerald: decaffeinated matcha *flavor* only — bean must test caffeine-free

**Quality & testing**
- [ ] Per-batch third-party heavy-metal panel (Pb, As, Cd, Hg) — **mandatory for every batch with shilajit or chlorella** (Detox Irony Law)
- [ ] Microbial panel per batch (TPC, yeast/mold, E. coli, Salmonella, S. aureus)
- [ ] Potency/identity testing on key actives (withanolides, fulvic acid %, caffeine)
- [ ] Named third-party labs (we accept SGS or Eurofins; others by prior approval)
- [ ] Sample COAs from recent comparable runs
- [ ] Stability data / willingness to run stability studies (shelf-life substantiation)

**Commercial**
- [ ] Itemized unit price at 1k / 5k / 10k / 25k units (base gummy, actives, packaging, testing)
- [ ] Who sources the actives — them or us? Price both ways
- [ ] MOQ per SKU and per order (target: 1,000–5,000 initial run)
- [ ] Lead times: samples, first run, reorders (target 15–30 days production)
- [ ] Payment terms (target 30% deposit / 70% against shipping docs; **never 100% up front**)
- [ ] Tooling/setup, sample, artwork/plate fees

**Compliance & documents**
- [ ] Copies of GMP, FDA facility registration, ISO 9001, Kosher/Halal certs
- [ ] FDA inspection history (483s / warning letters)
- [ ] Allergen control program documentation
- [ ] US/EU export experience + reference customers
- [ ] Willingness to sign our manufacturing agreement (QC standards, IP ownership of formula and characters, indemnification, non-compete)

**Packaging**
- [ ] Apothecary-style glass jars with bamboo lids; UV-protective glass (or partner)
- [ ] Food-grade liner/desiccant handling for a high-moisture chew
- [ ] Label application, scroll insert, wax seal (or ship-to-us-for-finishing)

---

## 4. Initial Inquiry Email (copy-paste template)

> Adjust bracketed fields. Send individually — never CC suppliers together.

```text
Subject: OEM Inquiry — Pectin-Based Nootropic/Adaptogen Gummy Line (US Brand, 5 SKUs)

Dear [Supplier Contact Name],

My name is [Name], and I represent [Company Legal Name], a US-based wellness
brand preparing to launch a premium functional gummy line called Super Magic
Jelly Beans. We identified [Supplier Company] as a potential manufacturing
partner based on your experience with [nootropic gummies / private-label
functional confectionery / dosed actives].

About the product:
- 5-SKU gummy line combining nootropic and adaptogenic actives
  (Lion's Mane, Bacopa Monnieri, Ashwagandha KSM-66, Shilajit, L-Theanine,
  Rhodiola, CoQ10, Chlorella, Elderberry, Vitamin C, Zinc, Piperine)
- Vegan pectin base (apple pectin — strictly no gelatin), natural cane
  sugar (panela), fruit-puree and vegetable-extract colors only — no
  artificial dyes
- One SKU contains green tea caffeine at 50 mg per serving; all other
  SKUs must be verifiably caffeine-free
- Target bean weight ~3 g; serving = 4 beans

Initial questions:
1. Can you produce pectin-based gummies carrying 300–500 mg of active
   ingredients per 3 g piece, across the actives listed above?
2. What certifications does your facility hold? We require GMP and US FDA
   cGMP (21 CFR Part 111) compliance with current FDA facility
   registration; ISO 9001 and Kosher/Halal are strongly preferred.
3. Critical requirement: we require a per-batch third-party heavy-metal
   Certificate of Analysis (Pb, As, Cd, Hg) from SGS, Eurofins, or an
   equivalent accredited lab — especially for batches containing shilajit
   or chlorella. Can you support this as a standard part of production?
4. What is your MOQ per SKU? We are targeting an initial run of
   1,000–5,000 units per SKU.
5. What is your production lead time from confirmed order? Our target is
   15–30 days.
6. Do you have experience exporting dietary supplements to the US with
   full customs documentation (HS 2106.90)?
7. What is your sampling process and cost for a custom formulation?

If this fits your capabilities, we would be glad to send a full RFQ packet
with complete formulation specs under NDA/confidentiality terms.

Thank you for your time. We look forward to your reply.

Best regards,
[Name]
[Title], [Company Legal Name]
[Email] · [Phone/WhatsApp/WeChat]
[Website]
```

---

## 5. QA/QC — The Three Gates

A batch that fails any gate does not ship. No exceptions, no "just this once" — the CLEAN pillar is the brand.

### Gate 1 — Incoming (raw materials)

| Check | Standard |
|---|---|
| Identity testing, every botanical lot | Correct species/part (black walnut *hull*, cracked-cell chlorella) |
| Supplier COA review, every active lot | On file before the lot enters production |
| Heavy-metal screen on shilajit + chlorella **raw lots** | Catch contamination before it's cooked into 50,000 beans |
| Standardization verification | Ashwagandha = KSM-66 (withanolide %); shilajit = purified, fulvic-acid standardized |
| Allergen segregation | Black walnut hull (tree nut) on segregated allergen-controlled flow |

### Gate 2 — In-process

| Check | Standard |
|---|---|
| Batch records | Complete per 21 CFR 111 — every batch reconstructable on paper |
| Homogeneity / dosing uniformity | Actives evenly distributed; spot-check across the batch |
| Weight control | 3.0 g ± tolerance per bean |
| Moisture / water activity | High-moisture chew without inviting microbial growth |
| Line clearance between SKUs | Documented cleaning between caffeinated (Crimson) / caffeine-free, and allergen (Shadow Moon) / non-allergen runs |

### Gate 3 — Finished goods (before release)

| Check | Standard |
|---|---|
| **Third-party heavy-metal panel, per batch** | Pb, As, Cd, Hg — by SGS or Eurofins |
| Microbial panel, per batch | TPC, yeast/mold, coliforms/E. coli, Salmonella, S. aureus |
| Potency verification | Actives assayed vs. label; verify 50 mg caffeine in Crimson AND caffeine **absence** in every other SKU |
| Organoleptic check | Flavor, texture, color, sugar-dust vs. retained reference |
| Packaging integrity | Seal, jar, label accuracy — a Crimson label on a Sprout jar is a recall |
| **COA issued and archived per batch** | Batch-coded, filed, and **published** per the CLEAN pillar |

### The COA requirement (Detox Irony Law, applied)

- Heavy-metal testing happens **twice**: raw shilajit/chlorella lots (Gate 1) and finished batch (Gate 3). Raw-lot testing prevents wasted production; finished-batch testing is the published promise.
- The COA comes from a lab **we** commission or verify (SGS/Eurofins) — the factory's in-house data is welcome but does not substitute.
- COAs are **published** (QR on jar → batch lookup page) — a compliance cost turned into a trust moat competitors mostly won't match.
- Budget ~$100–300 per batch per panel. The cheapest insurance the brand will ever buy.

---

## 6. Freight, Logistics & Customs (HS 2106.90)

| Step | What happens | Notes |
|---|---|---|
| 1. Ex-factory | Gate 3 passed, COA issued, export docs prepared | Release balance against shipping documents, **not before COA** |
| 2. Freight forwarder | Ocean (Shanghai/Ningbo/Shenzhen → US West Coast, ~3–5 wks) or air (~1 wk, 4–8× cost) | Use a food/supplement-experienced forwarder. Gummies are heat-sensitive — temperature-aware routing, no deck stowage, avoid peak-summer ocean or pay for reefer/insulated |
| 3. US customs entry | Licensed **customs broker** files the entry | **HS 2106.90 — food preparations n.e.s.** (dietary supplements). Confirm the exact 10-digit HTS with the broker; duty and trade measures apply at 10 digits |
| 4. FDA import review | FDA screens supplement imports; **Prior Notice** filed before arrival | Foreign facility must hold current FDA food-facility registration or the shipment can be refused; keep the registration number on every commercial invoice |
| 5. 3PL receiving | Climate-controlled 3PL, lot-tracked in WMS | Lot/batch numbers must survive into the WMS so any COA issue maps to sellable inventory |

**Documents per shipment:** commercial invoice, packing list, bill of lading/airway bill, certificate of origin, batch COAs, FDA facility registration number, Prior Notice confirmation.

**Rules of thumb:** get DDP vs. FOB quotes from 2–3 forwarders (small brands usually do best buying FOB and controlling their own forwarder); insure every shipment (marine cargo insurance is cheap vs. a lost container); build the lead-time math honestly — 15–30 days production + testing + ~30 days ocean + customs + 3PL ≈ **10–12 weeks order-to-sellable**. Set reorder points accordingly.

*The forge makes the bean. The gates make the promise true.* 🌿
