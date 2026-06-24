CREATE TABLE "wishlist" (
	"id" serial PRIMARY KEY NOT NULL,
	"text" text NOT NULL,
	"author" text DEFAULT 'anon' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "wishlist_text_author_unique" UNIQUE("text","author")
);
