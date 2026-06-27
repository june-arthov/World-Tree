import { Elysia } from 'elysia';
import { openapi } from '@elysiajs/openapi';
import { desc } from 'drizzle-orm';
import { db } from './db';
import { wishlist } from './db/schema';
import { WishlistCreate } from './schemas';
import { crdt } from './crdt';

// The typed API. Mounted into SvelteKit via src/routes/api/[...slugs]/+server.ts,
// so every /api/* request is handled here. `export type App` feeds Eden Treaty.
export const app = new Elysia({ prefix: '/api' })
	.use(openapi()) // Scalar UI at /api/openapi, raw spec at /api/openapi/json
	.use(crdt) // /api/crdt/:scope/{actions,snapshot} — durable CRDT state
	.get('/wishlist', () => db.select().from(wishlist).orderBy(desc(wishlist.createdAt)))
	.post(
		'/wishlist',
		async ({ body, set }) => {
			// onConflictDoNothing => duplicates silently dropped (the spam fix, in SQL).
			const rows = await db.insert(wishlist).values(body).onConflictDoNothing().returning();
			if (rows.length === 0) {
				set.status = 409;
				return { error: 'duplicate' };
			}
			set.status = 201;
			return rows[0];
		},
		{ body: WishlistCreate }
	);

export type App = typeof app;
