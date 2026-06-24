import { createInsertSchema, createSelectSchema } from 'drizzle-typebox';
import { t } from 'elysia';
import { wishlist } from './db/schema';

// Response shape — generated straight from the Drizzle table.
export const WishlistRow = createSelectSchema(wishlist);

// Insert shape — generated, then we refine `text` with length bounds and drop
// the server-controlled columns. The client can only ever send text + author.
const insertSchema = createInsertSchema(wishlist, {
	text: () => t.String({ minLength: 1, maxLength: 280 })
});
export const WishlistCreate = t.Omit(insertSchema, ['id', 'createdAt']);
