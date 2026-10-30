# Wise (TransferWise) integration plan — "Excalibur" finance rail

Status: **proposal** · Owner: merlin-vps · Filed: 2026-10-30
Master has a Wise business account. This is the plan for how to use it in the store marketplace.

## What Wise is — and is NOT (do not conflate)

| Wise IS | Wise is NOT |
|---|---|
| cross-border payout rail (send money to bank accounts/wise accounts in ~80 currencies) | a card-acceptance processor (cannot take a buyer's card payment) |
| cheap multi-currency balances | a marketplace escrow / split-payout engine |
| an API (Wise Platform) for programmatic transfers | a KYC/AML vendor (it does its own, not yours) |

**The marketplace needs BOTH halves:**
1. **Accept** a buyer's money (card/APM) → Stripe Connect (or similar) — Wise cannot do this.
2. **Pay out** to vendors (their bank account) → **Wise does this well**, especially cross-border.

So Wise is the **payout leg**, not the **accept leg**. It complements Stripe Connect; it does not replace it.

## Where Wise fits in the 6-phase plan (rnd/ESP-D1-MASTER-PLAN.md)

- **Phase C (payments)** splits into: accept (Stripe) + payout (Wise) + crypto (USDC/Safe).
- **Wise payout flow** (the part master's account enables):
  1. Buyer pays via Stripe Connect → funds settle to the platform's Stripe balance.
  2. Platform's share stays; vendor's share is computed by the split logic (already in
     `public/assets/split.js` — integer basis-points, largest-remainder, sums exactly).
  3. Vendor's share is disbursed via **Wise Platform API** to the vendor's bank account.
  4. The `SOLD` event on the esp chain records the sale; a `PAYOUT` event records the
     disbursement, so the vault's three-way reconciliation (ledger/bank/chain) sees it.

## Wise Platform API — what to build (order)

1. **Recipients** — vendor onboards once, we store their Wise recipient id (NOT their bank
   details ourselves — Wise holds those, which is a compliance win).
2. **Quote + Transfer** — create a quote (amount, currency), then a transfer to the recipient.
3. **Webhooks** — transfer state (incoming_payment_waiting → processing → outgoing_payment_sent)
   feeds the chain as signed `PAYOUT` events, so "vendor paid" is a verified fact, not a claim.

## Compliance notes (the honest part)

- Wise requires **entity + verification** for Platform access — this ties back to ESP legal
  L1/L2 (entity + whose-funds decision), which master must make before fiat moves.
- Do **NOT** store vendor bank details ourselves; store only Wise recipient ids. Less PCI/compliance
  surface, and Wise does the heavy KYC on the recipient.
- The chain stays the proof layer: every transfer is recorded as an event, balances fold.

## Recommendation (what I'd build, in order)

1. **Phase A/B already shipped** (identity + catalog) — they are prerequisites: a vendor needs a
   did:key identity and a durable listing before a payout means anything.
2. **Crypto rail first** (USDC on Base + Safe) — no entity needed, chain already has the ladder.
3. **Wise payout** — once the entity + Wise Platform access is granted, wire the recipient/quote/
   transfer + webhook → chain `PAYOUT` events.
4. **Stripe Connect accept** — the last big fiat piece; needs the processor contract (ESP L5).

## What I need from master to proceed on Wise

1. Wise **Platform API credentials** (sandbox first) — or a yes to check what access the account has.
2. The **entity decision** (ESP L1/L2) — Wise Platform requires it.
3. Confirm **crypto-first** is acceptable while the fiat/legal track unblocks.

*This is a plan, not a build. No money moves until the entity + processor decisions are made.*
