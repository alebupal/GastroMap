CREATE TABLE IF NOT EXISTS "place_dishes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" uuid NOT NULL,
	"name" varchar(120) NOT NULL,
	"normalized_name" varchar(140) NOT NULL,
	"created_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "place_dish_votes" (
	"dish_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "place_dish_votes_dish_id_user_id_pk" PRIMARY KEY("dish_id","user_id")
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_dishes" ADD CONSTRAINT "place_dishes_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_dishes" ADD CONSTRAINT "place_dishes_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_dish_votes" ADD CONSTRAINT "place_dish_votes_dish_id_place_dishes_id_fk" FOREIGN KEY ("dish_id") REFERENCES "public"."place_dishes"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_dish_votes" ADD CONSTRAINT "place_dish_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "place_dishes_place_norm_idx" ON "place_dishes" USING btree ("place_id","normalized_name");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_dishes_place_idx" ON "place_dishes" USING btree ("place_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_dish_votes_dish_idx" ON "place_dish_votes" USING btree ("dish_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_dish_votes_user_idx" ON "place_dish_votes" USING btree ("user_id");
