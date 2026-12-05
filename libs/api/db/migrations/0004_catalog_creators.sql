-- The trigram operator class behind creators_search_text_idx. Added by hand: drizzle-kit does not
-- declare extensions. pg_trgm ships with the Postgres images Shelvio runs on.
CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TABLE "creators" (
	"id" uuid PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"sort_name" text,
	"search_text" text NOT NULL,
	"openlibrary_author_key" text,
	"discogs_artist_id" integer,
	"musicbrainz_artist_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "creators_name_check" CHECK ("creators"."name" = btrim("creators"."name") AND char_length("creators"."name") BETWEEN 1 AND 300),
	CONSTRAINT "creators_sort_name_check" CHECK ("creators"."sort_name" = btrim("creators"."sort_name") AND char_length("creators"."sort_name") BETWEEN 1 AND 300)
);
--> statement-breakpoint
CREATE TABLE "item_credits" (
	"item_id" uuid NOT NULL,
	"creator_id" uuid NOT NULL,
	"role" text NOT NULL,
	"position" smallint NOT NULL,
	CONSTRAINT "item_credits_item_id_creator_id_pk" PRIMARY KEY("item_id","creator_id"),
	CONSTRAINT "item_credits_item_id_role_position_key" UNIQUE("item_id","role","position"),
	CONSTRAINT "item_credits_role_check" CHECK ("item_credits"."role" IN ('author', 'translator', 'artist')),
	CONSTRAINT "item_credits_position_check" CHECK ("item_credits"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "item_credits" ADD CONSTRAINT "item_credits_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_credits" ADD CONSTRAINT "item_credits_creator_id_creators_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creators"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "creators_search_text_idx" ON "creators" USING gin ("search_text" gin_trgm_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "creators_openlibrary_author_key_key" ON "creators" USING btree ("openlibrary_author_key") WHERE "creators"."openlibrary_author_key" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "creators_discogs_artist_id_key" ON "creators" USING btree ("discogs_artist_id") WHERE "creators"."discogs_artist_id" IS NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "creators_musicbrainz_artist_id_key" ON "creators" USING btree ("musicbrainz_artist_id") WHERE "creators"."musicbrainz_artist_id" IS NOT NULL;--> statement-breakpoint
CREATE INDEX "item_credits_creator_id_idx" ON "item_credits" USING btree ("creator_id");