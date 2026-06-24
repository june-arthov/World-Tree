import { pgTable, serial, text, timestamp, unique } from 'drizzle-orm/pg-core';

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
