CREATE TABLE "images" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"thumb_key" text NOT NULL,
	"thumb_width" integer NOT NULL,
	"thumb_height" integer NOT NULL,
	"large_key" text NOT NULL,
	"large_width" integer NOT NULL,
	"large_height" integer NOT NULL,
	"created_by_user_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "images_thumb_key_key" UNIQUE("thumb_key"),
	CONSTRAINT "images_large_key_key" UNIQUE("large_key"),
	CONSTRAINT "images_kind_check" CHECK ("images"."kind" IN ('cover', 'photo')),
	CONSTRAINT "images_sizes_check" CHECK ("images"."thumb_width" > 0 AND "images"."thumb_height" > 0 AND "images"."large_width" > 0 AND "images"."large_height" > 0)
);
--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "cover_image_id" uuid;--> statement-breakpoint
ALTER TABLE "items" ADD COLUMN "photo_image_id" uuid;--> statement-breakpoint
ALTER TABLE "images" ADD CONSTRAINT "images_created_by_user_id_users_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_cover_image_id_images_id_fk" FOREIGN KEY ("cover_image_id") REFERENCES "public"."images"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "items" ADD CONSTRAINT "items_photo_image_id_images_id_fk" FOREIGN KEY ("photo_image_id") REFERENCES "public"."images"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "items_photo_image_id_key" ON "items" USING btree ("photo_image_id") WHERE "items"."photo_image_id" IS NOT NULL;