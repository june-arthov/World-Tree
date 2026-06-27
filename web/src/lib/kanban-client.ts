/**
 * kanban-client.ts — browser driver for the durable kanban board.
 *
 * Holds a per-user DreamBall identity (minted once, persisted in localStorage),
 * a local HLC, and the last-seen heads. Each mutation is authored + signed with
 * the loaded wasm (crdt-actions.buildAction) and POSTed to the CRDT API; the
 * server is the fold authority, so we refetch the snapshot to render. Same merge
 * engine runs on both sides — the client could fold locally for optimism later.
 */

import { browser } from '$app/environment';
import { base } from '$app/paths';
import { getWasm, mint } from '$lib/dreamball';
import { buildAction, newEntityId, toHex, fromHex } from '$lib/crdt-actions';
import { makeClock, tick, keyBetween, type OpType, type BoardView } from '$lib/crdt';

const LS_KEY = 'wt-dreamball-secret';

export interface Board {
	/** this user's pubkey (hex) */
	me: string;
	refresh(): Promise<BoardView>;
	addColumn(title: string, afterPos: string | null): Promise<void>;
	addCard(colId: string, title: string, afterPos: string | null): Promise<void>;
	moveCard(cardId: string, colId: string, posKey: string): Promise<void>;
	rename(entity: string, title: string): Promise<void>;
	remove(entity: string): Promise<void>;
	/** FracKey strictly between two neighbours (null = ends) */
	posBetween(a: string | null, b: string | null): string;
}

export async function createBoard(scope: string): Promise<Board> {
	const w = await getWasm();

	// Identity: load the minted secret, or mint one and persist it.
	let secret: Uint8Array;
	const stored = browser ? localStorage.getItem(LS_KEY) : null;
	if (stored) {
		secret = fromHex(stored);
	} else {
		const kp = await mint('me');
		secret = kp.secret;
		if (browser) localStorage.setItem(LS_KEY, toHex(secret));
	}
	const me = toHex(secret.slice(32, 64));

	const clock = makeClock();
	let heads: string[] = [];

	async function emit(entity: string, field: string | null, op: OpType, value: unknown): Promise<void> {
		const hlc = tick(clock);
		const { wire } = await buildAction(w, { scope, entity, field, op, value, hlc, parents: heads, secret });
		const res = await fetch(`${base}/api/crdt/${scope}/actions`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(wire)
		});
		if (!res.ok) throw new Error(`POST action -> ${res.status}`);
	}

	return {
		me,
		async refresh() {
			const res = await fetch(`${base}/api/crdt/${scope}/snapshot`);
			if (!res.ok) throw new Error(`GET snapshot -> ${res.status}`);
			const snap = await res.json();
			heads = snap.heads ?? [];
			return snap.board as BoardView;
		},
		async addColumn(title, afterPos) {
			const id = newEntityId();
			await emit(id, null, 'create', { type: 'column' });
			await emit(id, 'title', 'lww-set', { value: title });
			await emit(id, 'pos', 'pos-set', { key: keyBetween(afterPos, null) });
		},
		async addCard(colId, title, afterPos) {
			const id = newEntityId();
			await emit(id, null, 'create', { type: 'card' });
			await emit(id, 'title', 'lww-set', { value: title });
			await emit(id, 'parent', 'ref-set', { parent: colId });
			await emit(id, 'pos', 'pos-set', { key: keyBetween(afterPos, null) });
		},
		async moveCard(cardId, colId, posKey) {
			await emit(cardId, 'parent', 'ref-set', { parent: colId });
			await emit(cardId, 'pos', 'pos-set', { key: posKey });
		},
		async rename(entity, title) {
			await emit(entity, 'title', 'lww-set', { value: title });
		},
		async remove(entity) {
			await emit(entity, null, 'delete', null);
		},
		posBetween: keyBetween
	};
}
