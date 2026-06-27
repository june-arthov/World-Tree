import {
	pgTable,
	serial,
	text,
	timestamp,
	unique,
	bigint,
	integer,
	index,
	customType
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

// The single source of truth. TypeBox validators (drizzle-typebox), Eden client
// types, and OpenAPI docs are all derived from this table — nothing hand-mirrored.
export const wishlist = pgTable(
	'wishlist',
	{
		id: serial('id').primaryKey(),
		text: text('text').notNull(),
		author: text('author').notNull().default('anon'),
		createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
	},
	// The constraint the bot was hand-fighting (commit f1e28da: prune 14.5k -> 32).
	// A duplicate (text, author) can never be inserted again.
	(t) => [unique('wishlist_text_author_unique').on(t.text, t.author)]
);

// Raw Postgres bytea <-> Uint8Array (canonical dCBOR action payloads).
const bytea = customType<{ data: Uint8Array; driverData: Buffer }>({
	dataType: () => 'bytea',
	toDriver: (v) => Buffer.from(v),
	fromDriver: (v) => new Uint8Array(v)
});

// ---- CRDT durable state (docs/specs/crdt-merge.md §12) ----

// Identity registry: one DreamBall pubkey per user (the address). Registered on
// first sight of a signed action; user linkage filled in when auth lands.
export const pubkeys = pgTable('pubkeys', {
	pubkey: text('pubkey').primaryKey(), // hex Ed25519 public key (32 B)
	label: text('label'),
	createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
});

// Append-only signed action log. One row per DreamBall action; `id` (the action
// id, = op hash / OR-Set tag) is the dedup key, so re-submission is idempotent.
// foldScope() materializes a scope's rows into a snapshot.
export const actions = pgTable(
	'actions',
	{
		id: text('id').primaryKey(),
		scope: text('scope').notNull(),
		entity: text('entity').notNull(),
		field: text('field'),
		opType: text('op_type').notNull(),
		hlcL: bigint('hlc_l', { mode: 'number' }).notNull(),
		hlcC: integer('hlc_c').notNull(),
		actor: text('actor').notNull(), // hex pubkey
		parents: text('parents')
			.array()
			.notNull()
			.default(sql`ARRAY[]::text[]`),
		contentHash: text('content_hash').notNull(), // hex blake3(payload)
		payload: bytea('payload').notNull(), // canonical dCBOR of {s,e,f,o,v,t}
		signature: text('signature').notNull(), // hex Ed25519 (64 B)
		ts: timestamp('ts', { withTimezone: true }).notNull().defaultNow()
	},
	(t) => [
		index('actions_scope_hlc_idx').on(t.scope, t.hlcL, t.hlcC),
		index('actions_scope_entity_idx').on(t.scope, t.entity)
	]
);
