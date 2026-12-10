CREATE TABLE IF NOT EXISTS "place_list_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"list_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_list_votes" ADD CONSTRAINT "place_list_votes_list_id_place_lists_id_fk" FOREIGN KEY ("list_id") REFERENCES "public"."place_lists"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_list_votes" ADD CONSTRAINT "place_list_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "place_list_votes_list_user_idx" ON "place_list_votes" USING btree ("list_id","user_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_list_votes_list_idx" ON "place_list_votes" USING btree ("list_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_list_votes_created_at_idx" ON "place_list_votes" USING btree ("created_at");
