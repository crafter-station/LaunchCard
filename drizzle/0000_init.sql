CREATE TYPE "public"."launch_status" AS ENUM('draft', 'published', 'paused');--> statement-breakpoint
CREATE TYPE "public"."locale" AS ENUM('es', 'en');--> statement-breakpoint
CREATE TYPE "public"."placement_kind" AS ENUM('web', 'readme', 'desktop');--> statement-breakpoint
CREATE TYPE "public"."placement_mode" AS ENUM('auto', 'selected');--> statement-breakpoint
CREATE TYPE "public"."rotation_mode" AS ENUM('carousel', 'time_slots', 'priority');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"scope" text,
	"password" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "core_team_members" (
	"email" text PRIMARY KEY NOT NULL,
	"added_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "verification" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "launch_placement_exclusions" (
	"placement_id" uuid NOT NULL,
	"launch_id" uuid NOT NULL,
	CONSTRAINT "launch_placement_exclusions_placement_id_launch_id_pk" PRIMARY KEY("placement_id","launch_id")
);
--> statement-breakpoint
CREATE TABLE "launch_translations" (
	"launch_id" uuid NOT NULL,
	"locale" "locale" NOT NULL,
	"tagline" text NOT NULL,
	"description" text,
	CONSTRAINT "launch_translations_launch_id_locale_pk" PRIMARY KEY("launch_id","locale")
);
--> statement-breakpoint
CREATE TABLE "launches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"logo_url" text,
	"cover_url" text,
	"accent_color" text,
	"website_url" text,
	"teaser_url" text,
	"product_hunt_url" text,
	"launch_at" timestamp with time zone NOT NULL,
	"event_at" timestamp with time zone,
	"event_url" text,
	"teaser_days" integer,
	"recap_hours" integer,
	"priority" integer DEFAULT 0 NOT NULL,
	"status" "launch_status" DEFAULT 'draft' NOT NULL,
	"created_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "launches_slug_unique" UNIQUE("slug"),
	CONSTRAINT "launches_teaser_days_range" CHECK ("launches"."teaser_days" between 0 and 60),
	CONSTRAINT "launches_recap_hours_range" CHECK ("launches"."recap_hours" between 0 and 720)
);
--> statement-breakpoint
CREATE TABLE "metrics_daily" (
	"day" date NOT NULL,
	"placement_id" uuid NOT NULL,
	"launch_id" uuid NOT NULL,
	"impressions" integer DEFAULT 0 NOT NULL,
	"clicks" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "metrics_daily_placement_id_launch_id_day_pk" PRIMARY KEY("placement_id","launch_id","day")
);
--> statement-breakpoint
CREATE TABLE "placement_launches" (
	"placement_id" uuid NOT NULL,
	"launch_id" uuid NOT NULL,
	CONSTRAINT "placement_launches_placement_id_launch_id_pk" PRIMARY KEY("placement_id","launch_id")
);
--> statement-breakpoint
CREATE TABLE "placements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"public_key" text NOT NULL,
	"name" text NOT NULL,
	"url" text,
	"kind" "placement_kind" DEFAULT 'web' NOT NULL,
	"mode" "placement_mode" DEFAULT 'auto' NOT NULL,
	"locale" "locale",
	"style" jsonb NOT NULL,
	"show_brand" boolean DEFAULT true NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "placements_publicKey_unique" UNIQUE("public_key")
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"id" integer PRIMARY KEY DEFAULT 1 NOT NULL,
	"is_paused" boolean DEFAULT false NOT NULL,
	"teaser_days" integer DEFAULT 3 NOT NULL,
	"live_hours" integer DEFAULT 24 NOT NULL,
	"recap_hours" integer DEFAULT 24 NOT NULL,
	"rotation_mode" "rotation_mode" DEFAULT 'carousel' NOT NULL,
	"rotation_seconds" integer DEFAULT 8 NOT NULL,
	"brand_name" text DEFAULT 'Crafter Station' NOT NULL,
	"brand_url" text DEFAULT 'https://crafter.run' NOT NULL,
	"brand_logo_light_url" text,
	"brand_logo_dark_url" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "settings_single_row" CHECK ("settings"."id" = 1),
	CONSTRAINT "settings_teaser_days_range" CHECK ("settings"."teaser_days" between 0 and 60),
	CONSTRAINT "settings_live_hours_range" CHECK ("settings"."live_hours" between 1 and 72),
	CONSTRAINT "settings_recap_hours_range" CHECK ("settings"."recap_hours" between 0 and 720),
	CONSTRAINT "settings_rotation_seconds_range" CHECK ("settings"."rotation_seconds" between 3 and 60)
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "launch_placement_exclusions" ADD CONSTRAINT "launch_placement_exclusions_placement_id_placements_id_fk" FOREIGN KEY ("placement_id") REFERENCES "public"."placements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "launch_placement_exclusions" ADD CONSTRAINT "launch_placement_exclusions_launch_id_launches_id_fk" FOREIGN KEY ("launch_id") REFERENCES "public"."launches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "launch_translations" ADD CONSTRAINT "launch_translations_launch_id_launches_id_fk" FOREIGN KEY ("launch_id") REFERENCES "public"."launches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metrics_daily" ADD CONSTRAINT "metrics_daily_placement_id_placements_id_fk" FOREIGN KEY ("placement_id") REFERENCES "public"."placements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "metrics_daily" ADD CONSTRAINT "metrics_daily_launch_id_launches_id_fk" FOREIGN KEY ("launch_id") REFERENCES "public"."launches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_launches" ADD CONSTRAINT "placement_launches_placement_id_placements_id_fk" FOREIGN KEY ("placement_id") REFERENCES "public"."placements"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "placement_launches" ADD CONSTRAINT "placement_launches_launch_id_launches_id_fk" FOREIGN KEY ("launch_id") REFERENCES "public"."launches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_user_id_index" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "session_user_id_index" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "verification_identifier_index" ON "verification" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "launch_placement_exclusions_launch_id_index" ON "launch_placement_exclusions" USING btree ("launch_id");--> statement-breakpoint
CREATE INDEX "launches_status_launch_at_index" ON "launches" USING btree ("status","launch_at");--> statement-breakpoint
CREATE INDEX "metrics_daily_launch_id_day_index" ON "metrics_daily" USING btree ("launch_id","day");--> statement-breakpoint
CREATE INDEX "metrics_daily_day_index" ON "metrics_daily" USING btree ("day");--> statement-breakpoint
CREATE INDEX "placement_launches_launch_id_index" ON "placement_launches" USING btree ("launch_id");