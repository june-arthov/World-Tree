/**
 * Merge-engine correctness: the §14 invariants (convergence, idempotency) and
 * the §13 worked examples (move race, concurrent insert, delete-vs-edit,
 * counter, OR-set add-wins). Pure — synthetic CrdtOps, no wasm/signing.
 * Run from web/: `bun test src/lib/crdt/crdt.test.ts`.
 */
import { test, expect } from 'bun:test';
import {
	type CrdtOp,
	type Hlc,
	foldScope,
	encodeSnapshot,
	kanbanView,
	mergeCounter,
	mergeOrSet,
	readOrSet,
	KANBAN,
	keyBetween
} from './index';

let seq = 0;
function op(p: Partial<CrdtOp> & Pick<CrdtOp, 'e' | 'o'>): CrdtOp {
	seq++;
	return {
		s: p.s ?? 'b1',
		e: p.e,
		f: p.f ?? null,
		o: p.o,
		v: p.v ?? null,
		t: p.t ?? [1000, 0],
		actor: p.actor ?? 'aa',
		hash: p.hash ?? `h${String(seq).padStart(4, '0')}`,
		deps: p.deps ?? []
	};
}
const create = (e: string, type: string, t: Hlc = [1, 0]) => op({ e, o: 'create', v: { type }, t });
const title = (e: string, value: string, t: Hlc, actor = 'aa') =>
	op({ e, f: 'title', o: 'lww-set', v: { value }, t, actor });
const pos = (e: string, key: string, t: Hlc = [2, 0]) => op({ e, f: 'pos', o: 'pos-set', v: { key }, t });
const ref = (e: string, parent: string, t: Hlc, actor = 'aa') =>
	op({ e, f: 'parent', o: 'ref-set', v: { parent }, t, actor });
const del = (e: string, t: Hlc, actor = 'aa') => op({ e, o: 'delete', t, actor });

const bytes = (s: ReturnType<typeof foldScope>) => Buffer.from(encodeSnapshot(s));

/** A small but representative board: 2 columns, 3 placed+titled cards. */
function sampleBoard(): CrdtOp[] {
	const kA = keyBetween(null, null);
	const kB = keyBetween(kA, null);
	const c1 = keyBetween(null, null);
	const c2 = keyBetween(c1, null);
	return [
		create('col-a', 'column'),
		title('col-a', 'To Do', [1, 1]),
		pos('col-a', kA),
		create('col-b', 'column'),
		title('col-b', 'Done', [1, 1]),
		pos('col-b', kB),
		create('card-1', 'card'),
		title('card-1', 'Ship it', [2, 0]),
		pos('card-1', c1),
		ref('card-1', 'col-a', [2, 0]),
		create('card-2', 'card'),
		title('card-2', 'Write tests', [2, 0]),
		pos('card-2', c2),
		ref('card-2', 'col-a', [2, 0]),
		create('card-3', 'card'),
		title('card-3', 'Done thing', [2, 0]),
		pos('card-3', keyBetween(null, null)),
		ref('card-3', 'col-b', [2, 0])
	];
}

test('convergence: any permutation yields byte-identical snapshot (SEC)', () => {
	const S = sampleBoard();
	const base = bytes(foldScope(S, KANBAN, 'b1'));
	const perms = [
		[...S].reverse(),
		[...S].sort((a, b) => (a.hash < b.hash ? 1 : -1)),
		S.map((_, i) => S[(i * 7 + 3) % S.length]) // deterministic reshuffle
	];
	for (const p of perms) expect(bytes(foldScope(p, KANBAN, 'b1')).equals(base)).toBe(true);
});

test('idempotency: duplicate delivery does not change the snapshot', () => {
	const S = sampleBoard();
	const once = bytes(foldScope(S, KANBAN, 'b1'));
	const twice = bytes(foldScope([...S, ...S], KANBAN, 'b1'));
	expect(twice.equals(once)).toBe(true);
});

test('ex1 move race: higher-HLC ref-set wins, no duplicate card', () => {
	const S = [
		create('card-x', 'card'),
		ref('card-x', 'col-a', [10, 0], 'aa'),
		ref('card-x', 'col-b', [11, 0], 'bb') // later → wins
	];
	const snap = foldScope(S, KANBAN, 'b1');
	expect(snap.entities['card-x'].fields.parent).toBe('col-b');
	// order-independent: reversed input, same winner
	const snap2 = foldScope([...S].reverse(), KANBAN, 'b1');
	expect(snap2.entities['card-x'].fields.parent).toBe('col-b');
});

test('ex1b equal-HLC ref race: actor byte-order breaks the tie deterministically', () => {
	const S = [
		create('card-y', 'card'),
		ref('card-y', 'col-a', [12, 0], 'aa'),
		ref('card-y', 'col-b', [12, 0], 'bb') // same HLC; 'bb' > 'aa' → wins
	];
	expect(foldScope(S, KANBAN, 'b1').entities['card-y'].fields.parent).toBe('col-b');
});

test('ex2 concurrent insert: equal FracKeys disambiguate by (pos, id)', () => {
	const k = keyBetween(null, null);
	const S = [
		create('col-a', 'column'),
		pos('col-a', keyBetween(null, null)),
		create('aaa', 'card'),
		pos('aaa', k),
		ref('aaa', 'col-a', [2, 0]),
		create('bbb', 'card'),
		pos('bbb', k), // same FracKey as aaa
		ref('bbb', 'col-a', [2, 0])
	];
	const view = kanbanView(foldScope(S, KANBAN, 'b1'));
	const ids = view.columns[0].cards.map((c) => c.id);
	expect(ids).toEqual(['aaa', 'bbb']); // id tiebreak, stable on every replica
});

test('ex3 delete-vs-edit: delete hides, concurrent title survives, un-delete restores it', () => {
	const base = [create('card-z', 'card', [1, 0]), title('card-z', 'edited', [11, 0], 'bb')];
	// delete at [10,0] concurrent with the title edit
	const deleted = foldScope([...base, del('card-z', [10, 0], 'aa')], KANBAN, 'b1');
	expect(deleted.entities['card-z'].alive).toBe(false);
	expect(deleted.entities['card-z'].fields.title).toBe('edited'); // edit retained in state
	// un-delete with higher HLC resurrects, edit intact
	const restored = foldScope(
		[...base, del('card-z', [10, 0], 'aa'), create('card-z', 'card', [12, 0])],
		KANBAN,
		'b1'
	);
	expect(restored.entities['card-z'].alive).toBe(true);
	expect(restored.entities['card-z'].fields.title).toBe('edited');
});

test('ex3b delete-wins on exact-HLC tie', () => {
	const S = [
		create('c', 'card', [1, 0]),
		create('c', 'card', [20, 5]), // re-add and delete at the SAME hlc
		del('c', [20, 5], 'aa')
	];
	expect(foldScope(S, KANBAN, 'b1').entities['c'].alive).toBe(false);
});

test('ex5 PN-counter: concurrent +1s sum; redelivery is idempotent', () => {
	const ops = [
		op({ e: 'r', f: 'likes', o: 'counter-add', v: { delta: 1 }, actor: 'aa', hash: 'x1' }),
		op({ e: 'r', f: 'likes', o: 'counter-add', v: { delta: 1 }, actor: 'bb', hash: 'x2' })
	];
	expect(mergeCounter(ops)).toBe(2);
	expect(mergeCounter([...ops, ...ops])).toBe(2); // dedup-by-hash is fold's job, but same op id ⇒ same slot
	expect(mergeCounter([...ops, op({ e: 'r', f: 'likes', o: 'counter-add', v: { delta: -1 }, actor: 'aa', hash: 'x3' })])).toBe(1);
});

test('OR-set add-wins: concurrent add survives a remove that did not observe it', () => {
	const ops = [
		op({ e: 's', f: 'tags', o: 'set-add', v: { elem: 'urgent' }, hash: 't1' }),
		op({ e: 's', f: 'tags', o: 'set-remove', v: { elem: 'urgent', tags: ['t1'] }, hash: 't2' }),
		op({ e: 's', f: 'tags', o: 'set-add', v: { elem: 'urgent' }, hash: 't3' }) // fresh tag, unseen by t2
	];
	expect(readOrSet(mergeOrSet(ops))).toEqual(['urgent']);
	// remove that observes both tags clears it
	const cleared = [...ops, op({ e: 's', f: 'tags', o: 'set-remove', v: { elem: 'urgent', tags: ['t1', 't3'] }, hash: 't4' })];
	expect(readOrSet(mergeOrSet(cleared))).toEqual([]);
});

test('kanban view: columns and cards ordered by FracKey', () => {
	const view = kanbanView(foldScope(sampleBoard(), KANBAN, 'b1'));
	expect(view.columns.map((c) => c.title)).toEqual(['To Do', 'Done']);
	expect(view.columns[0].cards.map((c) => c.title)).toEqual(['Ship it', 'Write tests']);
	expect(view.columns[1].cards.map((c) => c.title)).toEqual(['Done thing']);
});
