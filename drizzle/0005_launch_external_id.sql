ALTER TABLE "launches" ADD COLUMN "external_id" text;--> statement-breakpoint
ALTER TABLE "launches" ADD CONSTRAINT "launches_externalId_unique" UNIQUE("external_id");