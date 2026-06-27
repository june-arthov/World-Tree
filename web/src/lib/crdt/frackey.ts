/**
 * frackey.ts — the pinned fractional-indexing implementation (§4.5, §16).
 *
 * The exact key bytes are part of convergence, so this is the ONE allowed
 * source of FracKeys. base-62, lexicographically ordered (the Figma / npm
 * `fractional-indexing` algorithm). Generating keys any other way breaks SEC.
 */

import { generateKeyBetween, generateNKeysBetween } from 'fractional-indexing';

export type FracKey = string;

/** A key strictly between a and b. null a = before first; null b = after last. */
export function keyBetween(a: FracKey | null, b: FracKey | null): FracKey {
	return generateKeyBetween(a, b);
}

/** n evenly-spaced keys between a and b (used by list rebalance, §4.5). */
export function keysBetween(a: FracKey | null, b: FracKey | null, n: number): FracKey[] {
	return generateNKeysBetween(a, b, n);
}
