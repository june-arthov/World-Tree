/**
 * fold.ts — foldScope (§7): a pure, order-independent function of the op SET
 * that materializes a scope's actions into a snapshot. Same ops ⇒ byte-equal
 * snapshot on every replica (SEC, §14). Causal delivery is NOT required.
 */

import { type CrdtOp } from './core';
import { mergeReg, mergeAlive, mergeCounter, mergeOrSet, readOrSet } from './primitives';
import { type SchemaRegistry, fieldKind } from './schema';

export interface EntityView {
	id: string;
	/** entity type from its create op; '' if referenced but never created here */
	type: string;
	alive: boolean;
	fields: Record<string, unknown>;
}

export interface Snapshot {
	scope: string;
	entities: Record<string, EntityView>;
	/** frontier: op hashes not referenced as anyone's parent (§9) */
	heads: string[];
}

interface Grouped {
	type: string;
	aliveOps: CrdtOp[];
	fields: Map<string, CrdtOp[]>;
}

/** De-duplicate by action hash — the source of idempotency (§7 step 1). */
export function dedupByHash(actions: CrdtOp[]): CrdtOp[] {
	const seen = new Map<string, CrdtOp>();
	for (const a of actions) if (!seen.has(a.hash)) seen.set(a.hash, a);
	return [...seen.values()];
}

/** Heads = all hashes minus every hash that appears as a dep. */
export function frontier(ops: CrdtOp[]): string[] {
	const deps = new Set<string>();
	for (const op of ops) for (const d of op.deps) deps.add(d);
	return ops
		.map((o) => o.hash)
		.filter((h) => !deps.has(h))
		.sort();
}

export function foldScope(actions: CrdtOp[], schemas: SchemaRegistry, scope = ''): Snapshot {
	const ops = dedupByHash(actions);
	const groups = new Map<string, Grouped>();
	const get = (e: string): Grouped => {
		let g = groups.get(e);
		if (!g) {
			g = { type: '', aliveOps: [], fields: new Map() };
			groups.set(e, g);
		}
		return g;
	};

	for (const op of ops) {
		const g = get(op.e);
		if (op.o === 'create') {
			g.type = String((op.v as { type?: string })?.type ?? g.type);
			g.aliveOps.push(op);
		} else if (op.o === 'delete') {
			g.aliveOps.push(op);
		} else if (op.f) {
			const arr = g.fields.get(op.f) ?? [];
			arr.push(op);
			g.fields.set(op.f, arr);
		}
	}

	const entities: Record<string, EntityView> = {};
	for (const [id, g] of groups) {
		const fields: Record<string, unknown> = {};
		for (const [f, fops] of g.fields) {
			const kind = fieldKind(schemas, g.type || undefined, f);
			switch (kind) {
				case 'counter':
					fields[f] = mergeCounter(fops);
					break;
				case 'orset':
					fields[f] = readOrSet(mergeOrSet(fops));
					break;
				case 'text':
					// Loro-backed rich text deferred (§11); surface raw latest for now.
					fields[f] = mergeReg(fops)?.v ?? null;
					break;
				default: // reg | pos | ref
					fields[f] = mergeReg(fops)?.v ?? null;
			}
		}
		entities[id] = { id, type: g.type, alive: mergeAlive(g.aliveOps), fields };
	}

	return { scope: scope || ops[0]?.s || '', entities, heads: frontier(ops) };
}
