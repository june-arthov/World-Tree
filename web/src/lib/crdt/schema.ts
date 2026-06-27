/**
 * schema.ts — maps an entity `type` to each field's CRDT kind (§5, §17).
 *
 * Kinds: 'reg' (LWW scalar), 'pos' (LWW FracKey), 'ref' (LWW parent pointer),
 * 'counter' (PN), 'orset' (add-wins membership), 'text' (Loro — not yet).
 * `alive` is implicit on every entity (create/delete) and not declared here.
 */

export type FieldKind = 'reg' | 'pos' | 'ref' | 'counter' | 'orset' | 'text';

export interface EntitySchema {
	fields: Record<string, FieldKind>;
}

export type SchemaRegistry = Record<string, EntitySchema>;

/** Default for an undeclared field on a known type: treat as an LWW register. */
export const DEFAULT_FIELD_KIND: FieldKind = 'reg';

/**
 * Kanban (§17.1), parent-ref model: a column's cards and a board's columns are
 * DERIVED (children with that parent, alive, sorted by (pos, id)) rather than
 * stored as an explicit ORSet — simpler and it still exercises reg/pos/ref/alive
 * and the §13 move + insert + delete races. Rich `body` text (Loro) is deferred.
 */
export const KANBAN: SchemaRegistry = {
	board: { fields: { title: 'reg' } },
	column: { fields: { title: 'reg', pos: 'pos', parent: 'ref' } },
	card: { fields: { title: 'reg', pos: 'pos', parent: 'ref' } }
};

export function fieldKind(schemas: SchemaRegistry, type: string | undefined, field: string): FieldKind {
	return (type && schemas[type]?.fields[field]) || DEFAULT_FIELD_KIND;
}
