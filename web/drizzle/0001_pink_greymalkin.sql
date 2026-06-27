CREATE TABLE "actions" (
	"id" text PRIMARY KEY NOT NULL,
	"scope" text NOT NULL,
	"entity" text NOT NULL,
	"field" text,
	"op_type" text NOT NULL,
	"hlc_l" bigint NOT NULL,
	"hlc_c" integer NOT NULL,
	"actor" text NOT NULL,
	"parents" text[] DEFAULT ARRAY[]::text[] NOT NULL,
	"content_hash" text NOT NULL,
	"payload" "bytea" NOT NULL,
	"signature" text NOT NULL,
	"ts" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pubkeys" (
	"pubkey" text PRIMARY KEY NOT NULL,
	"label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "actions_scope_hlc_idx" ON "actions" USING btree ("scope","hlc_l","hlc_c");--> statement-breakpoint
CREATE INDEX "actions_scope_entity_idx" ON "actions" USING btree ("scope","entity");