CREATE TABLE IF NOT EXISTS "place_locations" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"place_id" uuid NOT NULL,
	"label" varchar(120),
	"address" text,
	"city" varchar(100),
	"country" varchar(100),
	"latitude" double precision,
	"longitude" double precision,
	"google_maps_url" text,
	"maps_url_key" varchar(255),
	"google_place_id" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "place_locations" ADD CONSTRAINT "place_locations_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_locations_place_idx" ON "place_locations" USING btree ("place_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "place_locations_coords_idx" ON "place_locations" USING btree ("latitude","longitude");
