CREATE TYPE "public"."entry_status" AS ENUM('watching', 'paused', 'dropped', 'finished');--> statement-breakpoint
ALTER TABLE "entries" ADD COLUMN "status" "entry_status" DEFAULT 'finished' NOT NULL;--> statement-breakpoint
-- seasons logged as "still watching" (no end date) become status watching
UPDATE "entries" SET "status" = 'watching' WHERE "finished_on" IS NULL;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_open_iff_watching" CHECK (("entries"."status" = 'watching') = ("entries"."finished_on" IS NULL));