CREATE TABLE "group_poll_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poll_id" uuid NOT NULL,
	"place_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_poll_votes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"poll_id" uuid NOT NULL,
	"option_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_polls" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"created_by_id" uuid NOT NULL,
	"title" varchar(140) NOT NULL,
	"allow_multiple" boolean DEFAULT true NOT NULL,
	"status" varchar(20) DEFAULT 'open' NOT NULL,
	"closed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "place_list_items" ADD COLUMN "day_label" varchar(60);--> statement-breakpoint
ALTER TABLE "places" ADD COLUMN "is_closed" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "group_poll_options" ADD CONSTRAINT "group_poll_options_poll_id_group_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."group_polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_poll_options" ADD CONSTRAINT "group_poll_options_place_id_places_id_fk" FOREIGN KEY ("place_id") REFERENCES "public"."places"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_poll_votes" ADD CONSTRAINT "group_poll_votes_poll_id_group_polls_id_fk" FOREIGN KEY ("poll_id") REFERENCES "public"."group_polls"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_poll_votes" ADD CONSTRAINT "group_poll_votes_option_id_group_poll_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."group_poll_options"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_poll_votes" ADD CONSTRAINT "group_poll_votes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_polls" ADD CONSTRAINT "group_polls_group_id_sharing_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."sharing_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_polls" ADD CONSTRAINT "group_polls_created_by_id_users_id_fk" FOREIGN KEY ("created_by_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "group_poll_options_poll_place_idx" ON "group_poll_options" USING btree ("poll_id","place_id");--> statement-breakpoint
CREATE INDEX "group_poll_options_poll_idx" ON "group_poll_options" USING btree ("poll_id");--> statement-breakpoint
CREATE UNIQUE INDEX "group_poll_votes_option_user_idx" ON "group_poll_votes" USING btree ("option_id","user_id");--> statement-breakpoint
CREATE INDEX "group_poll_votes_poll_idx" ON "group_poll_votes" USING btree ("poll_id");--> statement-breakpoint
CREATE INDEX "group_poll_votes_user_idx" ON "group_poll_votes" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "group_polls_group_idx" ON "group_polls" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "group_polls_created_at_idx" ON "group_polls" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "places" DROP COLUMN "website";--> statement-breakpoint
ALTER TABLE "places" DROP COLUMN "phone";