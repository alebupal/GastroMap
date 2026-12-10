CREATE TABLE IF NOT EXISTS "place_match_dismissals" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_a_id" uuid NOT NULL,
	"place_b_id" uuid NOT NULL,
	"kind" varchar(24) NOT NULL,
	"dismissed_by_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_match_dismissals" ADD CONSTRAINT "place_match_dismissals_place_a_id_places_id_fk" FOREIGN KEY ("place_a_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_match_dismissals" ADD CONSTRAINT "place_match_dismissals_place_b_id_places_id_fk" FOREIGN KEY ("place_b_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_match_dismissals" ADD CONSTRAINT "place_match_dismissals_dismissed_by_id_users_id_fk" FOREIGN KEY ("dismissed_by_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "place_match_dismissals_pair_kind_idx" ON "place_match_dismissals" USING btree ("place_a_id","place_b_id","kind");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_match_dismissals_place_a_idx" ON "place_match_dismissals" USING btree ("place_a_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_match_dismissals_place_b_idx" ON "place_match_dismissals" USING btree ("place_b_id");
