'use strict';
/* catalog.js — 🛍 Phase B of the store marketplace: the durable SERVER catalog of listings.
 *
 * Today a published listing (title/price/facets/owner/model/scene ref) lives ONLY in the maker's
 * localStorage (`epinoia_custom_products_v3`). The esp chain records `LISTING_PUBLISHED` but only
 * carries a manifest CID — the CONTENT dies with the browser. So a creator's listing is invisible
 * to everyone else. This service makes listings durable + browsable across vendors.
 *
 *   POST /api/catalog/publish   { did, listing, ts, sig }  -> store a signed listing (content)
 *   GET  /api/catalog           ?vendor=did               -> browse all listings / one vendor
 *   GET  /api/catalog/:id                                  -> one listing
 *
 * Ownership + integrity (same convention as identity.js / account.js / esp.js):
 *   - did = 'did:key:z' + base58( [0xed,0x01] || raw32 )
 *   - sig = Ed25519 over sha256( 0x00 || canon({did, listing, ts}) )
 *   - canon = sorted-key recursive JSON
 * The listing content is stored VERBATIM (it already carries its own maker signature from
 * compose.html, which the product page re-verifies). The catalog only vouches for WHO published
 * and WHEN — it does not re-sign the content.
 *
 * The chain (esp) stays the proof layer; this is the content layer. A listing is "on the chain"
 * when a LISTING_PUBLISHED event with the same subject_id exists — cross-checked lazily, never
 * duplicated.
 */
const fs = require('fs');
const path = require('path');
const identity = require('./identity');   // reuse did/canon/digestOf/verify — one crypto, not two

module.exports = function mount(app, DATA_DIR) {
  const FILE = path.join(DATA_DIR, 'catalog.json');
  let catalog = {};
  try { catalog = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { catalog = {}; }
  function save() { try { fs.writeFileSync(FILE, JSON.stringify(catalog, null, 2)); } catch (e) {} }

  const pubView = (l) => l && {
    id: l.id, title: l.title, price: l.price, currency: l.currency, category: l.category,
    tagline: l.tagline, description: l.description, weight_grams: l.weight_grams,
    media: l.media, scene: l.scene, owner: l.owner, creatorHandle: l.creatorHandle,
    tributaries: l.tributaries, credits: l.credits, signature: l.signature,
    publishedAt: l.publishedAt
  };

  app.post('/api/catalog/publish', async (req, res) => {
    const b = req.body || {};
    const did = String(b.did || '');
    const listing = b.listing;
    if (!did || !listing || typeof listing !== 'object') return res.status(400).json({ error: 'did + listing required' });
    if (!listing.id || !listing.title) return res.status(400).json({ error: 'listing.id + listing.title required' });
    if (typeof b.ts !== 'number') return res.status(400).json({ error: 'ts required' });
    if (Math.abs(Date.now() - b.ts) > 5 * 60000) return res.status(400).json({ error: 'stale (ts skew > 5m)' });
    const doc = { did, listing, ts: b.ts };
    const v = await identity.verify(did, doc, b.sig);
    if (!v.ok) return res.status(401).json({ error: v.why });

    const id = String(listing.id).slice(0, 64);
    // first-writer-wins: a listing id published by one did cannot be overwritten by another
    const existing = catalog[id];
    if (existing && existing.owner && existing.owner !== did) return res.status(409).json({ error: 'listing id held by another creator' });

    const rec = {
      ...listing,
      id, owner: did, publishedAt: existing ? existing.publishedAt : new Date().toISOString()
    };
    catalog[id] = rec;
    if (Object.keys(catalog).length > 5000) {
      const oldest = Object.keys(catalog).sort((a, c) => String(catalog[a].publishedAt).localeCompare(catalog[c].publishedAt))[0];
      delete catalog[oldest];
    }
    save();
    res.json({ success: true, id, listing: pubView(rec), updated: !!existing });
  });

  app.get('/api/catalog', (req, res) => {
    let items = Object.values(catalog);
    const vendor = String(req.query.vendor || '');
    if (vendor) items = items.filter((l) => l.owner === vendor);
    items = items.sort((a, b) => String(b.publishedAt).localeCompare(a.publishedAt))
      .map(pubView);
    res.json({ success: true, count: items.length, listings: items });
  });

  app.get('/api/catalog/:id', (req, res) => {
    const l = catalog[String(req.params.id).slice(0, 64)];
    if (!l) return res.status(404).json({ error: 'no such listing' });
    res.json({ success: true, listing: pubView(l) });
  });

  console.log('[catalog] /api/catalog ready — ' + Object.keys(catalog).length + ' listing(s)');
  return { list: () => Object.keys(catalog) };
};
