CREATE TABLE "book_details" (
	"item_id" uuid PRIMARY KEY NOT NULL,
	"item_type" text DEFAULT 'book' NOT NULL,
	"subtitle" text,
	"publisher" text,
	"year" smallint,
	"language" char(2),
	"page_count" integer,
	"series" text,
	"volume_number" text,
	"binding" text,
	"isbn13" char(13),
	"openlibrary_edition_id" text,
	"openlibrary_work_id" text,
	"bn_record_id" text,
	CONSTRAINT "book_details_item_type_check" CHECK ("book_details"."item_type" = 'book'),
	CONSTRAINT "book_details_binding_check" CHECK ("book_details"."binding" IN ('hardcover', 'paperback', 'other')),
	CONSTRAINT "book_details_subtitle_check" CHECK ("book_details"."subtitle" = btrim("book_details"."subtitle") AND char_length("book_details"."subtitle") BETWEEN 1 AND 500),
	CONSTRAINT "book_details_publisher_check" CHECK ("book_details"."publisher" = btrim("book_details"."publisher") AND char_length("book_details"."publisher") BETWEEN 1 AND 500),
	CONSTRAINT "book_details_series_check" CHECK ("book_details"."series" = btrim("book_details"."series") AND char_length("book_details"."series") BETWEEN 1 AND 500),
	CONSTRAINT "book_details_volume_number_check" CHECK ("book_details"."volume_number" = btrim("book_details"."volume_number") AND char_length("book_details"."volume_number") BETWEEN 1 AND 20),
	CONSTRAINT "book_details_year_check" CHECK ("book_details"."year" BETWEEN 1000 AND 9999),
	CONSTRAINT "book_details_language_check" CHECK ("book_details"."language" ~ '^[a-z]{2}$'),
	CONSTRAINT "book_details_page_count_check" CHECK ("book_details"."page_count" BETWEEN 1 AND 100000),
	CONSTRAINT "book_details_isbn13_check" CHECK ("book_details"."isbn13" ~ '^[0-9]{13}$')
);
--> statement-breakpoint
CREATE TABLE "items" (
	"id" uuid PRIMARY KEY NOT NULL,
	"collection_id" uuid NOT NULL,
	"item_type" text NOT NULL,
	"title" text NOT NULL,
	"ownership_status" text NOT NULL,
	"priority" text,
	"rating" smallint,
	"consumed" boolean DEFAULT false NOT NULL,
	"purchase_date" date,
	"purchase_price_minor" integer,
	"purchase_currency" text,
	"notes" text,
	"search_text" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by_user_id" uuid NOT NULL,
	"updated_by_user_id" uuid NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by_user_id" uuid,
	CONSTRAINT "items_id_item_type_key" UNIQUE("id","item_type"),
	CONSTRAINT "items_item_type_check" CHECK ("items"."item_type" IN ('book', 'vinyl')),
	CONSTRAINT "items_ownership_status_check" CHECK ("items"."ownership_status" IN ('owned', 'wanted')),
	CONSTRAINT "items_priority_check" CHECK ("items"."priority" IN ('low', 'medium', 'high')),
	CONSTRAINT "items_purchase_currency_check" CHECK ("items"."purchase_currency" IN ('PLN')),
	CONSTRAINT "items_title_check" CHECK ("items"."title" = btrim("items"."title") AND char_length("items"."title") BETWEEN 1 AND 500),
	CONSTRAINT "items_rating_check" CHECK ("items"."rating" BETWEEN 1 AND 5),
	CONSTRAINT "items_purchase_price_minor_check" CHECK ("items"."purchase_price_minor" >= 0),
	CONSTRAINT "items_purchase_price_currency_check" CHECK (("items"."purchase_price_minor" IS NULL) = ("items"."purchase_currency" IS NULL)),
	CONSTRAINT "items_notes_check" CHECK (char_length("items"."notes") <= 5000),
	CONSTRAINT "items_deleted_check" CHECK (("items"."deleted_at" IS NULL) = ("items"."deleted_by_user_id" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "vinyl_details" (
	"item_id" uuid PRIMARY KEY NOT NULL,
	"item_type" text DEFAULT 'vinyl' NOT NULL,
	"label" text,
	"catalogue_number" text,
	"country" char(2),
	"year" smallint,
	"original_year" smallint,
	"disc_count" smallint,
	"size" text,
	"speed" text,
	"release_kind" text,
	"reissue" boolean DEFAULT false NOT NULL,
	"format_notes" text,
	"barcode" text,
	"discogs_release_id" integer,
	"discogs_master_id" integer,
	"musicbrainz_release_id" uuid,
	"musicbrainz_release_group_id" uuid,
	CONSTRAINT "vinyl_details_item_type_check" CHECK ("vinyl_details"."item_type" = 'vinyl'),
	CONSTRAINT "vinyl_details_size_check" CHECK ("vinyl_details"."size" IN ('7', '10', '12')),
	CONSTRAINT "vinyl_details_speed_check" CHECK ("vinyl_details"."speed" IN ('33', '45', '78')),
	CONSTRAINT "vinyl_details_release_kind_check" CHECK ("vinyl_details"."release_kind" IN ('album', 'ep', 'single', 'compilation')),
	CONSTRAINT "vinyl_details_label_check" CHECK ("vinyl_details"."label" = btrim("vinyl_details"."label") AND char_length("vinyl_details"."label") BETWEEN 1 AND 500),
	CONSTRAINT "vinyl_details_catalogue_number_check" CHECK ("vinyl_details"."catalogue_number" = btrim("vinyl_details"."catalogue_number") AND char_length("vinyl_details"."catalogue_number") BETWEEN 1 AND 100),
	CONSTRAINT "vinyl_details_format_notes_check" CHECK ("vinyl_details"."format_notes" = btrim("vinyl_details"."format_notes") AND char_length("vinyl_details"."format_notes") BETWEEN 1 AND 500),
	CONSTRAINT "vinyl_details_country_check" CHECK ("vinyl_details"."country" ~ '^[A-Z]{2}$'),
	CONSTRAINT "vinyl_details_year_check" CHECK ("vinyl_details"."year" BETWEEN 1000 AND 9999),
	CONSTRAINT "vinyl_details_original_year_check" CHECK ("vinyl_details"."original_year" BETWEEN 1000 AND 9999),
	CONSTRAINT "vinyl_details_disc_count_check" CHECK ("vinyl_details"."disc_count" BETWEEN 1 AND 99),
	CONSTRAINT "vinyl_details_barcode_check" CHECK ("vinyl_details"."barcode" ~ '^[0-9]{1,14}$')
);
--> statement-breakpoint
ALTER TABLE "book_details" ADD CONSTRAINT "book_details_item_fk" FOREIGN KEY ("item_id","item_type") REFERENCES "public"."items"("id","item_type") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_collection_id_collections_id_fk" FOREIGN KEY ("collection_id") REFERENCES "public"."collections"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_updated_by_user_id_users_id_fk" FOREIGN KEY ("updated_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vinyl_details" ADD CONSTRAINT "vinyl_details_item_fk" FOREIGN KEY ("item_id","item_type") REFERENCES "public"."items"("id","item_type") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "book_details_isbn13_idx" ON "book_details" USING btree ("isbn13");--> statement-breakpoint
CREATE INDEX "book_details_openlibrary_edition_id_idx" ON "book_details" USING btree ("openlibrary_edition_id");--> statement-breakpoint
CREATE INDEX "book_details_openlibrary_work_id_idx" ON "book_details" USING btree ("openlibrary_work_id");--> statement-breakpoint
CREATE INDEX "book_details_bn_record_id_idx" ON "book_details" USING btree ("bn_record_id");--> statement-breakpoint
CREATE INDEX "items_collection_id_idx" ON "items" USING btree ("collection_id","id") WHERE "items"."deleted_at" IS NULL;--> statement-breakpoint
CREATE INDEX "vinyl_details_discogs_release_id_idx" ON "vinyl_details" USING btree ("discogs_release_id");--> statement-breakpoint
CREATE INDEX "vinyl_details_discogs_master_id_idx" ON "vinyl_details" USING btree ("discogs_master_id");--> statement-breakpoint
CREATE INDEX "vinyl_details_musicbrainz_release_id_idx" ON "vinyl_details" USING btree ("musicbrainz_release_id");--> statement-breakpoint
CREATE INDEX "vinyl_details_musicbrainz_release_group_id_idx" ON "vinyl_details" USING btree ("musicbrainz_release_group_id");