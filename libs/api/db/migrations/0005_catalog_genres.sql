CREATE TABLE "genres" (
	"id" uuid PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"item_type" text NOT NULL,
	"name_pl" text NOT NULL,
	"sort_order" smallint NOT NULL,
	"retired" boolean DEFAULT false NOT NULL,
	CONSTRAINT "genres_item_type_slug_key" UNIQUE("item_type","slug"),
	CONSTRAINT "genres_item_type_sort_order_key" UNIQUE("item_type","sort_order"),
	CONSTRAINT "genres_item_type_check" CHECK ("genres"."item_type" IN ('book', 'vinyl')),
	CONSTRAINT "genres_slug_check" CHECK ("genres"."slug" ~ '^[a-z]+(-[a-z]+)*$'),
	CONSTRAINT "genres_name_pl_check" CHECK ("genres"."name_pl" = btrim("genres"."name_pl") AND "genres"."name_pl" <> ''),
	CONSTRAINT "genres_sort_order_check" CHECK ("genres"."sort_order" >= 1)
);
--> statement-breakpoint
CREATE TABLE "item_genres" (
	"item_id" uuid NOT NULL,
	"genre_id" uuid NOT NULL,
	CONSTRAINT "item_genres_item_id_genre_id_pk" PRIMARY KEY("item_id","genre_id")
);
--> statement-breakpoint
ALTER TABLE "item_genres" ADD CONSTRAINT "item_genres_item_id_items_id_fk" FOREIGN KEY ("item_id") REFERENCES "public"."items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "item_genres" ADD CONSTRAINT "item_genres_genre_id_genres_id_fk" FOREIGN KEY ("genre_id") REFERENCES "public"."genres"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "item_genres_genre_id_idx" ON "item_genres" USING btree ("genre_id");--> statement-breakpoint
-- The genre lists of map ticket 06, added by hand: drizzle-kit generates no data. The ids are
-- fixed here so every database has the same ones. Later changes are new migrations: merge one
-- genre into another by repointing item_genres, or retire it; never delete a row.
-- Vinyl records (20), based on the Discogs genres.
INSERT INTO "genres" ("id", "slug", "item_type", "name_pl", "sort_order") VALUES
	('01a24836-e762-71fe-8ebe-77ae9c9dfb9e', 'rock', 'vinyl', 'Rock', 1),
	('01a24836-e763-73f3-b639-85a5c55e4cdb', 'metal', 'vinyl', 'Metal', 2),
	('01a24836-e763-73f3-b639-8b51f1b1b004', 'punk', 'vinyl', 'Punk', 3),
	('01a24836-e763-73f3-b639-8d5e8d530a77', 'pop', 'vinyl', 'Pop', 4),
	('01a24836-e763-73f3-b639-9260dc66d3cd', 'jazz', 'vinyl', 'Jazz', 5),
	('01a24836-e763-73f3-b639-95fc62cc3f65', 'blues', 'vinyl', 'Blues', 6),
	('01a24836-e763-73f3-b639-98df7777a8b6', 'funk-soul', 'vinyl', 'Funk / Soul', 7),
	('01a24836-e763-73f3-b639-9ca6c84aa0fd', 'hip-hop', 'vinyl', 'Hip-hop', 8),
	('01a24836-e763-73f3-b639-a0b87b816bbe', 'electronic', 'vinyl', 'Elektronika', 9),
	('01a24836-e763-73f3-b639-a77e7582e1dc', 'classical', 'vinyl', 'Muzyka klasyczna', 10),
	('01a24836-e763-73f3-b639-a848c84bcd4f', 'folk', 'vinyl', 'Folk', 11),
	('01a24836-e763-73f3-b639-ad5c81f24cb7', 'world', 'vinyl', 'Muzyka świata', 12),
	('01a24836-e763-73f3-b639-b227645381bc', 'country', 'vinyl', 'Country', 13),
	('01a24836-e763-73f3-b639-b5dc8a65dcf5', 'reggae', 'vinyl', 'Reggae', 14),
	('01a24836-e763-73f3-b639-bb007e8254fb', 'latin', 'vinyl', 'Muzyka latynoamerykańska', 15),
	('01a24836-e763-73f3-b639-be5d2259b089', 'stage-screen', 'vinyl', 'Muzyka filmowa i teatralna', 16),
	('01a24836-e763-73f3-b639-c31211fd0cf0', 'childrens', 'vinyl', 'Dla dzieci', 17),
	('01a24836-e763-73f3-b639-c61a981d7010', 'brass-military', 'vinyl', 'Muzyka dęta i wojskowa', 18),
	('01a24836-e763-73f3-b639-c8f17bef5eca', 'spoken-word', 'vinyl', 'Słowo mówione i słuchowiska', 19),
	('01a24836-e763-73f3-b639-cef177b1d451', 'sung-poetry', 'vinyl', 'Poezja śpiewana i piosenka aktorska', 20);--> statement-breakpoint
-- Books (28), modelled on Polish bookshop sections.
INSERT INTO "genres" ("id", "slug", "item_type", "name_pl", "sort_order") VALUES
	('01a24836-e763-73f3-b639-d0bc999ec9f4', 'literary-fiction', 'book', 'Literatura piękna', 1),
	('01a24836-e763-73f3-b639-d52f6415d868', 'contemporary-fiction', 'book', 'Literatura obyczajowa', 2),
	('01a24836-e763-73f3-b639-d866b975deb9', 'romance', 'book', 'Romans', 3),
	('01a24836-e763-73f3-b639-dd856a547944', 'crime-thriller', 'book', 'Kryminał, sensacja, thriller', 4),
	('01a24836-e763-73f3-b639-e23aa85614d9', 'science-fiction', 'book', 'Science fiction', 5),
	('01a24836-e763-73f3-b639-e752d28c1869', 'fantasy', 'book', 'Fantasy', 6),
	('01a24836-e763-73f3-b639-eaff2938a93d', 'horror', 'book', 'Horror', 7),
	('01a24836-e763-73f3-b639-eca326a8bb37', 'historical-fiction', 'book', 'Powieść historyczna', 8),
	('01a24836-e763-73f3-b639-f092b4ee9996', 'poetry', 'book', 'Poezja', 9),
	('01a24836-e763-73f3-b639-f50537e3d48d', 'drama', 'book', 'Dramat', 10),
	('01a24836-e763-73f3-b639-f879380dc42e', 'comics', 'book', 'Komiks', 11),
	('01a24836-e763-73f3-b639-fe4fa68a35b4', 'children', 'book', 'Literatura dziecięca', 12),
	('01a24836-e763-73f3-b63a-036c0159f349', 'young-adult', 'book', 'Literatura młodzieżowa', 13),
	('01a24836-e763-73f3-b63a-046e322b2e2d', 'reportage', 'book', 'Reportaż', 14),
	('01a24836-e763-73f3-b63a-09c67516d0f4', 'biography', 'book', 'Biografia i wspomnienia', 15),
	('01a24836-e763-73f3-b63a-0d95eaf3d462', 'essays', 'book', 'Eseistyka', 16),
	('01a24836-e763-73f3-b63a-125dd65598a3', 'history', 'book', 'Historia', 17),
	('01a24836-e763-73f3-b63a-15a404ce1c20', 'popular-science', 'book', 'Popularnonaukowa', 18),
	('01a24836-e763-73f3-b63a-1b9e7f7c33ce', 'philosophy', 'book', 'Filozofia', 19),
	('01a24836-e763-73f3-b63a-1f596be6a1b2', 'religion', 'book', 'Religia i duchowość', 20),
	('01a24836-e763-73f3-b63a-217b0b09ca79', 'psychology', 'book', 'Psychologia', 21),
	('01a24836-e763-73f3-b63a-2616d1d3f20b', 'society-politics', 'book', 'Społeczeństwo i polityka', 22),
	('01a24836-e763-73f3-b63a-2a6321921876', 'business-economics', 'book', 'Biznes i ekonomia', 23),
	('01a24836-e763-73f3-b63a-2f926dcb3334', 'self-help', 'book', 'Poradniki i rozwój osobisty', 24),
	('01a24836-e763-73f3-b63a-31bafb2e7c15', 'cooking', 'book', 'Kulinaria', 25),
	('01a24836-e763-73f3-b63a-34cb590b9a40', 'travel', 'book', 'Podróże', 26),
	('01a24836-e763-73f3-b63a-3ad566183be6', 'art', 'book', 'Sztuka', 27),
	('01a24836-e763-73f3-b63a-3e7d8a566e05', 'music', 'book', 'Muzyka', 28);