/**
 * snapshot.ts — canonical snapshot encoding (§7 "MUST").
 *
 * Byte-equal snapshots across replicas need an order-normalized encoder, not
 * just convergent state. fold.ts already returns OR-Set reads as sorted arrays
 * and heads sorted; dag-cbor then sorts every map key (entity ids, field names).
 * That makes encodeSnapshot a pure function of logical state — two replicas with
 * the same op set produce identical bytes, hence identical Blake3 (§14 vectors).
 *
 * Unlike op payloads, snapshots may legitimately hold floats (3D transforms), so
 * we encode with dag-cbor directly (deterministic float64) rather than the
 * float-rejecting encodeCanonical used for op payloads.
 */

import * as dagCbor from '@ipld/dag-cbor';
import { type Snapshot } from './fold';

export function encodeSnapshot(snap: Snapshot): Uint8Array {
	// entities is a plain record (dag-cbor sorts keys); heads sorted defensively.
	return dagCbor.encode({
		scope: snap.scope,
		heads: [...snap.heads].sort(),
		entities: snap.entities
	});
}

/** Hex Blake3 of the canonical snapshot, via an injected hasher (the wasm). */
export async function snapshotHash(
	snap: Snapshot,
	blake3: (b: Uint8Array) => Promise<Uint8Array> | Uint8Array
): Promise<string> {
	const digest = await blake3(encodeSnapshot(snap));
	return [...digest].map((b) => b.toString(16).padStart(2, '0')).join('');
}
