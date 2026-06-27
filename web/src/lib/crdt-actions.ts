/**
 * crdt-actions.ts — the bridge between the pure merge engine (./crdt) and the
 * DreamBall signing layer (./dreamball-author).
 *
 * A CrdtOp becomes a signed DreamBall action; the wire envelope is all-hex JSON
 * so it round-trips identically in the browser and Bun. The engine stays
 * signing-free; this is the only file that knows both sides.
 *
 * Takes an explicit `BallWasm` handle so it works in the browser (via
 * dreamball.ts's loaded instance) and on the server (via
 * server/dreamball-node.ts) without importing SvelteKit.
 */

import * as dagCbor from '@ipld/dag-cbor';
import { authorAction, verifyAction, type BallWasm, type SignedAction, type CborValue } from './dreamball-author';
import { type CrdtOp, type Hlc, type OpType } from './crdt';

const toHex = (u8: Uint8Array): string => Array.from(u8, (b) => b.toString(16).padStart(2, '0')).join('');
function fromHex(s: string): Uint8Array {
	const a = new Uint8Array(s.length / 2);
	for (let i = 0; i < a.length; i++) a[i] = parseInt(s.slice(i * 2, i * 2 + 2), 16);
	return a;
}
export { toHex, fromHex };

/** A fresh, globally-unique entity id (16 random bytes, hex). */
export function newEntityId(): string {
	const b = new Uint8Array(16);
	crypto.getRandomValues(b);
	return toHex(b);
}

/** All-hex, JSON-serializable signed action (the POST body). */
export interface WireAction {
	kind: string;
	actor: string;
	signature: string;
	id: string;
	contentHash: string;
	hlc: [number, number];
	parents: string[];
	/** hex canonical dCBOR of the op payload {s,e,f,o,v,t} */
	payload: string;
}

export interface BuildParams {
	scope: string;
	entity: string;
	field: string | null;
	op: OpType;
	value: unknown;
	hlc: Hlc;
	parents?: string[];
	/** 64-byte Ed25519 secret */
	secret: Uint8Array;
}

/** Author + sign one op; returns both the engine CrdtOp and the wire envelope. */
export async function buildAction(w: BallWasm, p: BuildParams): Promise<{ op: CrdtOp; wire: WireAction }> {
	const parents = p.parents ?? [];
	const payloadObj = {
		s: p.scope,
		e: p.entity,
		f: p.field,
		o: p.op,
		v: p.value,
		t: [p.hlc[0], p.hlc[1]]
	} as CborValue;
	const action = await authorAction(w, {
		kind: p.op,
		payload: payloadObj,
		hlc: [p.hlc[0], p.hlc[1]],
		parents: parents.map(fromHex),
		actorSecret: p.secret
	});
	const op: CrdtOp = {
		s: p.scope,
		e: p.entity,
		f: p.field,
		o: p.op,
		v: p.value,
		t: p.hlc,
		actor: toHex(action.actor),
		hash: toHex(action.id),
		deps: parents
	};
	const wire: WireAction = {
		kind: p.op,
		actor: toHex(action.actor),
		signature: toHex(action.signature),
		id: toHex(action.id),
		contentHash: toHex(action.contentHash),
		hlc: [p.hlc[0], p.hlc[1]],
		parents,
		payload: toHex(action.payload)
	};
	return { op, wire };
}

function wireToSigned(wire: WireAction): SignedAction {
	return {
		kind: wire.kind,
		actor: fromHex(wire.actor),
		hlc: wire.hlc,
		parents: wire.parents.map(fromHex),
		contentHash: fromHex(wire.contentHash),
		payload: fromHex(wire.payload),
		signature: fromHex(wire.signature),
		id: fromHex(wire.id)
	};
}

/** Verify a received wire action's content hash + Ed25519 signature. */
export function verifyWire(w: BallWasm, wire: WireAction): Promise<boolean> {
	return verifyAction(w, wireToSigned(wire));
}

interface DecodedPayload {
	s: string;
	e: string;
	f: string | null;
	o: OpType;
	v: unknown;
	t: [number, number];
}

/** Decode the signed payload bytes back into a CrdtOp (envelope fields from the wire). */
export function decodeWire(wire: WireAction): CrdtOp {
	const d = dagCbor.decode(fromHex(wire.payload)) as DecodedPayload;
	return { s: d.s, e: d.e, f: d.f, o: d.o, v: d.v, t: [d.t[0], d.t[1]], actor: wire.actor, hash: wire.id, deps: wire.parents };
}

/** Reconstruct a CrdtOp from a stored action row (payload bytes carry `v`). */
export function rowToOp(row: {
	id: string;
	scope: string;
	entity: string;
	field: string | null;
	opType: string;
	hlcL: number;
	hlcC: number;
	actor: string;
	parents: string[];
	payload: Uint8Array;
}): CrdtOp {
	const d = dagCbor.decode(row.payload) as DecodedPayload;
	return {
		s: row.scope,
		e: row.entity,
		f: row.field,
		o: row.opType as OpType,
		v: d.v,
		t: [row.hlcL, row.hlcC],
		actor: row.actor,
		hash: row.id,
		deps: row.parents
	};
}
