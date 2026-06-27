/**
 * primitives.ts — the closed CRDT catalog (§4) as order-independent folds over
 * an op multiset. Each reducer is a join over a semilattice: commutative,
 * associative, idempotent (idempotency comes from dedup-by-hash in fold.ts).
 *
 * These operate on the ops already grouped by (entity, field) — the fold driver
 * does the grouping. Sequence (§4.5) and Tree (§4.6) are derived views, not
 * primitives; they live in fold.ts / kanban.ts.
 */

import { type CrdtOp, type OrderKey, opKey, cmpKey } from './core';

// ---- 4.1 LWW-Register --------------------------------------------------------

export interface Reg {
	v: unknown;
	k: OrderKey;
}

/** Value a register-setting op contributes (lww-set / pos-set / ref-set). */
function regValue(op: CrdtOp): unknown {
	const v = op.v as Record<string, unknown> | null;
	switch (op.o) {
		case 'lww-set':
			return v?.value;
		case 'pos-set':
			return v?.key;
		case 'ref-set':
			return v?.parent ?? null;
		default:
			return v?.value;
	}
}

/** ≺-max wins. undefined if no ops (identity ⊥). */
export function mergeReg(ops: CrdtOp[]): Reg | undefined {
	let best: Reg | undefined;
	for (const op of ops) {
		const k = opKey(op);
		if (!best || cmpKey(k, best.k) > 0) best = { v: regValue(op), k };
	}
	return best;
}

// ---- 4.4 alive register (delete-wins tie-break, §8) --------------------------

// alive ops are 'create' (true) and 'delete' (false). On an exact-HLC tie,
// delete wins; otherwise higher HLC wins. We encode "delete-wins" as a priority
// bit slotted between (l,c) and (actor,hash) in the order key.
type AliveKey = readonly [number, number, number, string, string];

function aliveKey(op: CrdtOp): AliveKey {
	const k = opKey(op);
	return [k[0], k[1], op.o === 'delete' ? 1 : 0, k[2], k[3]];
}

function cmpAlive(a: AliveKey, b: AliveKey): number {
	for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return (a[i] as number) < (b[i] as number) ? -1 : 1;
	if (a[3] !== b[3]) return a[3] < b[3] ? -1 : 1;
	if (a[4] !== b[4]) return a[4] < b[4] ? -1 : 1;
	return 0;
}

/** Fold create/delete ops → current liveness. No ops ⇒ false (never created). */
export function mergeAlive(ops: CrdtOp[]): boolean {
	let bestKey: AliveKey | undefined;
	let bestAlive = false;
	for (const op of ops) {
		const k = aliveKey(op);
		if (!bestKey || cmpAlive(k, bestKey) > 0) {
			bestKey = k;
			bestAlive = op.o === 'create';
		}
	}
	return bestAlive;
}

// ---- 4.2 PN-Counter ----------------------------------------------------------

/** Σ(delta>0) − Σ(|delta<0|), grouped by actor; idempotent via hash dedup. */
export function mergeCounter(ops: CrdtOp[]): number {
	// Per-actor p/n so the structure is a semilattice; the read sums them.
	// Dedup by op hash so the primitive is idempotent on its own (distinct
	// add ops only, §4.2) — not just when fold pre-dedups.
	const perActor = new Map<string, { p: number; n: number }>();
	const seen = new Set<string>();
	for (const op of ops) {
		if (op.o !== 'counter-add' || seen.has(op.hash)) continue;
		seen.add(op.hash);
		const delta = Number((op.v as { delta?: number })?.delta ?? 0);
		const slot = perActor.get(op.actor) ?? { p: 0, n: 0 };
		if (delta >= 0) slot.p += delta;
		else slot.n += -delta;
		perActor.set(op.actor, slot);
	}
	let sum = 0;
	for (const { p, n } of perActor.values()) sum += p - n;
	return sum;
}

// ---- 4.3 OR-Set (add-wins, observed-remove) ----------------------------------

export interface OrSet {
	/** elem -> live tags (tag = the set-add op's hash) */
	live: Map<string, Set<string>>;
	/** elem -> tombstoned tags */
	dead: Map<string, Set<string>>;
}

function elemKey(v: unknown): string {
	const e = (v as { elem?: unknown })?.elem;
	return typeof e === 'string' ? e : JSON.stringify(e);
}

export function mergeOrSet(ops: CrdtOp[]): OrSet {
	const live = new Map<string, Set<string>>();
	const dead = new Map<string, Set<string>>();
	const add = (m: Map<string, Set<string>>, e: string, tag: string) => {
		const s = m.get(e) ?? new Set<string>();
		s.add(tag);
		m.set(e, s);
	};
	for (const op of ops) {
		if (op.o === 'set-add') {
			add(live, elemKey(op.v), op.hash); // tag = this op's hash
		} else if (op.o === 'set-remove') {
			const e = elemKey(op.v);
			for (const tag of ((op.v as { tags?: string[] })?.tags ?? [])) add(dead, e, tag);
		}
	}
	return { live, dead };
}

/** Materialized membership: elements with at least one live, non-dead tag. */
export function readOrSet(s: OrSet): string[] {
	const out: string[] = [];
	for (const [e, tags] of s.live) {
		const d = s.dead.get(e);
		const present = [...tags].some((t) => !d || !d.has(t));
		if (present) out.push(e);
	}
	return out.sort();
}
