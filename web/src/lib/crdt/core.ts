/**
 * core.ts — op format, total order, and the Hybrid Logical Clock.
 * Implements §3 and §6 of docs/specs/crdt-merge.md.
 *
 * actor/hash are carried as lowercase hex strings: hex compares byte-for-byte
 * like the raw unsigned bytes (fixed 2 chars/byte), so lexicographic hex order
 * == the spec's "unsigned big-endian byte string" order, and hex doubles as a
 * Map/Set key. hlc.l is ms-since-epoch — a safe integer until year ~285616, so
 * a JS number is exact (the spec's bigint is precision insurance we don't need).
 */

export type OpType =
	| 'create'
	| 'delete'
	| 'lww-set'
	| 'counter-add'
	| 'set-add'
	| 'set-remove'
	| 'pos-set'
	| 'ref-set'
	| 'text-update';

/** HLC stamp [l = wall-clock ms, c = logical counter]. */
export type Hlc = readonly [l: number, c: number];

/**
 * One CRDT operation = one DreamBall action. `s/e/f/o/v/t` are the signed
 * payload (§6); `actor/hash/deps` come from the action envelope.
 */
export interface CrdtOp {
	/** scope (log partition: room / board) */
	s: string;
	/** target entity id (= hash of its create op) */
	e: string;
	/** field name, or null for entity-level create/delete */
	f: string | null;
	o: OpType;
	/** op-specific payload (see §6 table), or null */
	v: unknown;
	/** HLC stamp */
	t: Hlc;
	/** author pubkey, hex */
	actor: string;
	/** action id (globally-unique op id; also the OR-Set tag), hex */
	hash: string;
	/** parent action hashes (deps / ACKed heads), hex */
	deps: string[];
}

/** Total-order key (§3.3): (hlc.l, hlc.c, actor, content_hash), lexicographic. */
export type OrderKey = readonly [l: number, c: number, actor: string, hash: string];

export function opKey(op: CrdtOp): OrderKey {
	return [op.t[0], op.t[1], op.actor, op.hash];
}

/** −1 / 0 / +1; a ≺ b ⟺ cmpKey(a,b) < 0. */
export function cmpKey(a: OrderKey, b: OrderKey): number {
	if (a[0] !== b[0]) return a[0] < b[0] ? -1 : 1;
	if (a[1] !== b[1]) return a[1] < b[1] ? -1 : 1;
	if (a[2] !== b[2]) return a[2] < b[2] ? -1 : 1;
	if (a[3] !== b[3]) return a[3] < b[3] ? -1 : 1;
	return 0;
}

/** A node-local Hybrid Logical Clock (§3.2). Mutated in place by tick/receive. */
export interface Clock {
	l: number;
	c: number;
}

export function makeClock(): Clock {
	return { l: 0, c: 0 };
}

const now = (pt?: number) => (pt ?? Date.now());

/** Local/send event: advance the clock and stamp this op. */
export function tick(clock: Clock, pt?: number): Hlc {
	const lOld = clock.l;
	clock.l = Math.max(lOld, now(pt));
	clock.c = clock.l === lOld ? clock.c + 1 : 0;
	return [clock.l, clock.c];
}

/** Receive event: merge a remote stamp into the local clock (§3.2). */
export function receive(clock: Clock, rt: Hlc, pt?: number): Hlc {
	const lOld = clock.l;
	const [rl, rc] = rt;
	clock.l = Math.max(lOld, rl, now(pt));
	if (clock.l === lOld && clock.l === rl) clock.c = Math.max(clock.c, rc) + 1;
	else if (clock.l === lOld) clock.c = clock.c + 1;
	else if (clock.l === rl) clock.c = rc + 1;
	else clock.c = 0;
	return [clock.l, clock.c];
}
