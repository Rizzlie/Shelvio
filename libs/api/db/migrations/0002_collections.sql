CREATE TABLE "collections" (
	"id" uuid PRIMARY KEY NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	"deleted_by_user_id" uuid,
	CONSTRAINT "collections_name_check" CHECK ("collections"."name" = btrim("collections"."name") AND char_length("collections"."name") BETWEEN 1 AND 80),
	CONSTRAINT "collections_deleted_check" CHECK (("collections"."deleted_at" IS NULL) = ("collections"."deleted_by_user_id" IS NULL))
);
--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "collections" ADD CONSTRAINT "collections_deleted_by_user_id_users_id_fk" FOREIGN KEY ("deleted_by_user_id") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collections_owner_user_id_idx" ON "collections" USING btree ("owner_user_id") WHERE "collections"."deleted_at" IS NULL;