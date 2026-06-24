import { defineConfig } from 'drizzle-kit';

// Migrations-only workflow: `drizzle-kit generate` then `drizzle-kit migrate`.
// Never `drizzle-kit push` — the SQL files in ./drizzle are the source of truth.
export default defineConfig({
	schema: './src/lib/server/db/schema.ts',
	out: './drizzle',
	dialect: 'postgresql',
	dbCredentials: { url: process.env.DATABASE_URL! }
});
