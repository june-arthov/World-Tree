/**
 * kanban.ts — the derived board view (§17.1), parent-ref model.
 *
 * Pure projection of a generic Snapshot: columns are live entities of type
 * 'column'; a column's cards are live 'card' entities whose `parent` points at
 * it. Both are ordered by (pos, id) — the §4.5 sequence read. The merge already
 * happened in foldScope; this is just presentation.
 */

import { type EntityView, type Snapshot } from './fold';

export interface CardView {
	id: string;
	title: string | null;
	pos: string | null;
	parent: string | null;
}
export interface ColumnView {
	id: string;
	title: string | null;
	pos: string | null;
	cards: CardView[];
}
export interface BoardView {
	scope: string;
	columns: ColumnView[];
}

const str = (v: unknown): string | null => (typeof v === 'string' ? v : null);

/** Sort by FracKey pos, ties broken by entity id (§4.5 concurrent-insert). */
function byPos(a: EntityView, b: EntityView): number {
	const pa = str(a.fields.pos) ?? '';
	const pb = str(b.fields.pos) ?? '';
	if (pa !== pb) return pa < pb ? -1 : 1;
	return a.id < b.id ? -1 : 1;
}

export function kanbanView(snap: Snapshot): BoardView {
	const live = Object.values(snap.entities).filter((e) => e.alive);
	const cards = live.filter((e) => e.type === 'card');
	const columns = live
		.filter((e) => e.type === 'column')
		.sort(byPos)
		.map((col) => ({
			id: col.id,
			title: str(col.fields.title),
			pos: str(col.fields.pos),
			cards: cards
				.filter((c) => str(c.fields.parent) === col.id)
				.sort(byPos)
				.map((c) => ({
					id: c.id,
					title: str(c.fields.title),
					pos: str(c.fields.pos),
					parent: str(c.fields.parent)
				}))
		}));
	return { scope: snap.scope, columns };
}
