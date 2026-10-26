/**
 * Tiny client for the ESP event service.
 *
 * The shop's job is to *assert what happened*. It does not compute balances — those are derived on
 * the box from the chain — so every call here is a fact ("this listing was published", "this line
 * sold"), never a number someone could nudge.
 *
 * Failure is non-fatal by design: if the service is down the shop still works for the customer, and
 * the event is queued in localStorage for a later retry. Silence would be worse than a queue.
 */
(function () {
  'use strict';

  const API = '/api/esp/event';
  const QUEUE = 'esp_pending_events';

  const did = 'did:key:local-browser'; // the shop is not the signer; the service signs on append

  function pending() {
    try { return JSON.parse(localStorage.getItem(QUEUE) || '[]'); } catch (e) { return []; }
  }

  function enqueue(ev) {
    const q = pending();
    q.push(ev);
    try { localStorage.setItem(QUEUE, JSON.stringify(q.slice(-50))); } catch (e) {}
  }

  async function post(ev) {
    const body = {
      event_type: ev.event_type,
      subject_id: ev.subject_id,
      bucket: ev.bucket || 'production',
      amount_cents: Number.isInteger(ev.amount_cents) ? ev.amount_cents : 0,
      actor: ev.actor || did,
      actor_role: ev.actor_role || 'owner',
      occurred_at: ev.occurred_at || new Date().toISOString(),
      location_id: ev.location_id || 'dreamballz',
      reason_code: ev.reason_code || 'SHOP',
      method: ev.method || 'manual',
      evidence: ev.evidence && ev.evidence.length
        ? ev.evidence
        : [{ type: 'client_assertion', cid: 'local-' + Date.now(), hash: 'local', issuer_did: did }],
      counterparty: ev.counterparty || null,
      scanner_verdict: ev.scanner_verdict || null
    };

    // the maker's key signs the assertion, so the proof carries a person and not just a service
    let co = null;
    try {
      const acc = window.dreamballzAccount || window.EpinoiaAccount;
      if (acc && acc.current && acc.current() && acc.sign) {
        const proof = await acc.sign(body);
        if (proof && proof.did && proof.signature) {
          co = { did: proof.did, sig: proof.signature, digest: proof.digest };
          body.co_sign = co;
        }
      }
    } catch (e) { /* no key yet — the service still attests the append */ }

    try {
      const r = await fetch(API, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        // A 4xx is a refusal, not an outage: retrying will not help, and pretending the event is
        // queued would tell the buyer their purchase reached the chain when it never will.
        const permanent = r.status >= 400 && r.status < 500;
        if (!permanent) enqueue(body);
        return {
          ok: false,
          error: d.error || ('http ' + r.status),
          queued: !permanent,
          needsIdentity: /co_sign required/i.test(d.error || '')
        };
      }
      return { ok: true, event: d.event, principal: d.principal };
    } catch (e) {
      enqueue(body);
      return { ok: false, error: String(e && e.message || e), queued: true };
    }
  }

  /** Retry anything that failed while the service was unreachable. */
  async function flush() {
    const q = pending();
    if (!q.length) return 0;
    const keep = [];
    let sent = 0;
    for (const ev of q) {
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ev) });
        if (r.ok) sent++; else keep.push(ev);
      } catch (e) { keep.push(ev); }
    }
    try { localStorage.setItem(QUEUE, JSON.stringify(keep)); } catch (e) {}
    return sent;
  }

  window.EpinoiaESP = window.DreamballzESP = { post, flush, pending };
  // opportunistically drain the queue when a shop page loads
  if (document.readyState !== 'loading') flush();
  else document.addEventListener('DOMContentLoaded', flush);
})();
