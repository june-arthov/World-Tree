'use strict';
/* friendcode.js — a FRIEND ADDRESS NUMBER derived from a shared key.
 *
 * The idea, RPG-style: friends agree on ONE secret (a "key" — any phrase). Everyone who holds it derives
 * the SAME number, with no server keeping a friend-list. That number is the address of their shared space
 * — a channel, a private skroll shelf. Someone without the key cannot derive the number, so they cannot
 * find the space.
 *
 * ── THE SECURITY MODEL, STATED HONESTLY (this is the part that must not be fudged) ────────────────
 * The NUMBER is an ADDRESS, not a secret. It is deterministic from the key, so anyone you SHOW the number
 * to can reach that address too — a number is a doorway, not a lock. What stays secret is the KEY:
 *   · Knowing the key → you can derive the address AND (in a later phase) decrypt what's posted there.
 *   · Knowing only the number → you can find the door, but not what a member could read behind it.
 * So: share the NUMBER freely to let a friend join; guard the KEY like a password. This function does the
 * addressing only. Encryption of the shared content is Phase SK3 and is NOT pretended here — a friend
 * address alone gives discovery, not confidentiality.
 *
 * Also honest: this is a well-distributed hash for ADDRESSING, not a cryptographic KDF. Do not use the
 * number as a secret or a key. The 12-digit space (10^12) is ample for a friend network; collisions are
 * astronomically unlikely between two real keys but are POSSIBLE, so an address confirms "same key,
 * probably" — pair it with the shared key itself before trusting membership.
 *
 * Node self-test: `node public/farmforge/lib/friendcode.js`
 */
(function (root) {
  // FNV-1a over 64 bits in BigInt (available in node and every modern browser), then folded into a
  // 12-decimal-digit address. BigInt keeps the arithmetic exact; formatting is deterministic.
  var FNV_OFFSET = 14695981039346656037n;
  var FNV_PRIME = 1099511628211n;
  var MASK64 = (1n << 64n) - 1n;
  var TEN12 = 1000000000000n;

  function hash64(str) {
    var h = FNV_OFFSET;
    var s = String(str == null ? '' : str);
    for (var i = 0; i < s.length; i++) {
      h = (h ^ BigInt(s.charCodeAt(i) & 0xff)) & MASK64;
      // also mix the high byte of multi-byte chars, so unicode keys do not collapse to their low byte
      h = (h ^ BigInt((s.charCodeAt(i) >> 8) & 0xff)) & MASK64;
      h = (h * FNV_PRIME) & MASK64;
    }
    return h;
  }

  // secret → { digits:'482190371155', number:'4821-9037-1155' }. Deterministic and pure.
  function deriveAddress(secret) {
    var trimmed = String(secret == null ? '' : secret).trim();
    if (!trimmed) return null;                     // an empty key has no address — do not invent one
    var n = hash64(trimmed) % TEN12;
    var digits = n.toString().padStart(12, '0');
    var number = digits.slice(0, 4) + '-' + digits.slice(4, 8) + '-' + digits.slice(8, 12);
    return { digits: digits, number: number };
  }

  // Two secrets address the same space iff they derive the same number. (Compares the DERIVED address,
  // never the raw keys — a caller should never have to hold two secrets to check.)
  function sameAddress(a, b) {
    var da = deriveAddress(a), db = deriveAddress(b);
    return !!(da && db && da.digits === db.digits);
  }

  // Accept a number a friend typed, in any grouping/spacing, and normalise it to the canonical form —
  // so "4821 9037 1155", "482190371155" and "4821-9037-1155" are one address, not three.
  function normalise(input) {
    var d = String(input == null ? '' : input).replace(/[^0-9]/g, '');
    if (d.length !== 12) return null;              // not a friend address — say so rather than guess
    return { digits: d, number: d.slice(0, 4) + '-' + d.slice(4, 8) + '-' + d.slice(8, 12) };
  }

  var API = { deriveAddress: deriveAddress, sameAddress: sameAddress, normalise: normalise, hash64: hash64 };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = API;
    if (require.main === module) {
      var assert = require('assert');

      // DETERMINISTIC — the whole point: the same key always yields the same address, on any machine.
      assert.strictEqual(deriveAddress('our-secret-phrase').digits, deriveAddress('our-secret-phrase').digits,
        'same key → same address, every time');
      assert.strictEqual(deriveAddress(' our-secret-phrase ').digits, deriveAddress('our-secret-phrase').digits,
        'surrounding whitespace is trimmed, so a copy-paste stray space does not split a friend group');

      // DIFFERENT keys → different addresses (with overwhelming probability)
      assert.notStrictEqual(deriveAddress('key-A').digits, deriveAddress('key-B').digits,
        'different keys derive different addresses');

      // FORMAT — always 12 digits, grouped 4-4-4
      var a = deriveAddress('anything');
      assert.ok(/^\d{4}-\d{4}-\d{4}$/.test(a.number), 'the number is grouped 4-4-4');
      assert.strictEqual(a.digits.length, 12, 'twelve digits, zero-padded');

      // an empty key has NO address — we do not fabricate one from nothing
      assert.strictEqual(deriveAddress(''), null, 'empty key → null');
      assert.strictEqual(deriveAddress('   '), null, 'whitespace-only key → null');

      // sameAddress compares derived addresses, and normalise accepts any grouping
      assert.ok(sameAddress('friends-2026', 'friends-2026'), 'the same key matches itself');
      assert.ok(!sameAddress('friends-2026', 'strangers'), 'different keys do not match');
      assert.deepStrictEqual(normalise('4821 9037 1155'), normalise('4821-9037-1155'),
        'spaces and dashes normalise to one address');
      assert.strictEqual(normalise('123'), null, 'a wrong-length number is rejected, not padded into a fake address');

      // unicode keys must not collapse — two different emoji keys should not share an address
      assert.notStrictEqual(deriveAddress('🔑café').digits, deriveAddress('🗝cafe').digits,
        'unicode is mixed in, so lookalike keys stay distinct');

      console.log('🟢 friendcode PASS — deterministic 12-digit address, trims whitespace, empty→null, '
        + 'any grouping normalises to one, and it is an ADDRESS (a doorway) not a secret');
    }
  }

  if (typeof window !== 'undefined') root.FriendCode = API;
})(typeof window !== 'undefined' ? window : globalThis);
