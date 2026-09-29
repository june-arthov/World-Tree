# Chapter 06 — Commerce & Unit Economics: Gold Beneath the Forest Floor

*The stack is boring on purpose — the magic is in the brand, not the plumbing. All figures are planning estimates, not accounting.*

## The Tech Stack

| Layer | Tool | Notes |
|---|---|---|
| Storefront | **Shopify** | Product page per Councilmember; character quiz; published COA page |
| Subscriptions | **Recharge** | $29.99/mo default offer; flavor-swap and pause built in (retention > churn-fighting) |
| Payments | **Stripe** (Shopify Payments) + PayPal | |
| Buy Now buttons | Shopify Buy Buttons / Stripe Checkout | One-click from email, Discord, link-in-bio, creator pages |
| Email/SMS | **Klaviyo** | Welcome/lore drip, abandoned cart, post-delivery "how's the ritual?", reorder + winback |
| Fulfillment | **3PL: ShipBob or Red Stag** | Climate-controlled (pectin gummies melt); Shopify → 3PL via API, 24–48h pick/pack/ship |
| Support / Books / Analytics | Gorgias / QuickBooks / Shopify Analytics + GA4 + KPI dashboard | Dashboard tracks the four KPIs below |

**Build order:** waitlist page + quiz (month 4) → full store + Recharge + Klaviyo flows (months 5–6) → QR/loyalty + companion game v1 (months 6–8).

## Order-to-Delivery Workflow

```text
Factory (GMP, China) → third-party lab COA (SGS/Eurofins) → publish COA
  → freight + customs (HS 2106.90) → 3PL climate-controlled warehouse
  → customer clicks Buy Now → Shopify → 3PL API → pick/pack/ship 24–48h
  → tracking email → post-delivery flow (day 3–7 check-in, review ask)
  → subscription auto-renews → QR jar registration → loyalty/game loop
```

The COA is published BEFORE launch — the CLEAN law is not skippable.

## Pricing

| SKU | Price | Est. unit cost | Gross margin | Role |
|---|---|---|---|---|
| **Single Jar** (1-month supply, any flavor) | **$34.99** | ~$8.00 | ~77% | Front door; first-purchase default |
| **Subscription** (monthly, cancel/pause anytime) | **$29.99** | ~$8.00 | ~73% | The engine — predictable revenue, highest LTV |
| **Deluxe 5-Flavor Gift Box** (full Council + scroll + seal) | **$149.99** | ~$35.00 | ~77% | Gifting + "Collect the Council" capstone; AOV lifter |
| **Sprout Line jar** (kids/family, caffeine-free) | $24.99–$29.99 | — | ~70% | Year 1 late / Year 2; the parent market is BIGGER than the gamer core |
| **Shadow Moon** (limited cycled ritual pack) | $39.99 drops | — | — | Scarcity + drop model; 2-weeks-on cycling instructions included |

Philosophy: premium but honest — the $34.99 jar buys a month of ritual, published COAs, glass-and-bamboo packaging, and a story. The ~14% subscription discount rewards the ritual, which is the actual product.

## Year-1 P&L (10,000 units)

| Line item | Low | Mid-point | High |
|---|---:|---:|---:|
| Gross Revenue | $300,000 | **$325,000** | $350,000 |
| COGS (manufacturing + packaging) | $80,000 | $90,000 | $100,000 |
| Shipping & Logistics | $30,000 | $37,500 | $45,000 |
| Marketing (influencer + ads + seeding) | $50,000 | $62,500 | $75,000 |
| Operational Overhead (insurance, legal, software, testing, fees) | $25,000 | $32,500 | $40,000 |
| **Net Profit** | — | **$70k–$100k (honest planning range)** | — |

Sanity check: 10,000 units at a blended ~$32.50 average ≈ $325k. ✔

## Break-Even

| Variable cost per jar | Est. |
|---|---:|
| COGS | $8.00 |
| Freight/3PL/last-mile | $3.75 |
| Payment + pick/pack (~5%) | $1.75 |
| **Total variable** | **~$13.50** |

- **Contribution margin:** ~$32.50 − $13.50 = **~$19.00 per jar**
- **Year-1 fixed costs:** marketing $62.5k + overhead $32.5k = **~$95,000**
- **Break-even: $95,000 ÷ $19 ≈ 5,000 jars** — roughly month 10–11 given a month-8 launch (~4,350 jars if marketing is trimmed to the $50k floor)

**Cash-flow truth:** money leaves for ~7 months before it comes back. Peak cash need is **~$95–100k around month 7**, just before launch — THAT is the real fundraising target, not the P&L. Position turns positive around month 11; profit compounds through months 12–18 via the subscription base.

## KPI Targets

| KPI | Target | Why |
|---|---|---|
| CAC | **< $25** | Below one jar's gross profit (~$27) → first order roughly pays for its own acquisition |
| LTV | **> $150** | ≈ 5+ subscription cycles; LTV:CAC > 6:1 is the health signal |
| Subscription retention | **> 70%** monthly | The RITUAL pillar, measured — retention IS the business model |
| Gross margin | **> 70%** | The buffer that pays for influencers, COAs, and glass jars |

Watch weekly from launch: CAC by channel, sub take-rate at checkout, 60-day retention cohorts, COA page views (trust → conversion).

## Reality Checks

- The first ~$95–100k is spent before the first dollar returns (MOQ deposit ~$40–48k, tooling, lab testing $3–6k, insurance $3–8k/yr, legal, trademark, pre-launch marketing).
- Early unit cost runs $9–11/jar at small batch; ~$8 assumes reorder volume — plan for it.
- The CLEAN law costs real money forever (per-batch COAs on shilajit + chlorella) — budget it as marketing, because it is the moat.
- **Do not scale ad spend before retention proves out.** If 60-day retention is under 50%, more CAC just fills a leaky cauldron. Fix the ritual first.

*Gold flows to the honest apothecary.* ⚗️
