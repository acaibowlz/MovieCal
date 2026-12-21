ALTER TABLE "watchlist" ADD COLUMN "list" text DEFAULT 'owners' NOT NULL;--> statement-breakpoint
ALTER TABLE "watchlist" DROP CONSTRAINT "watchlist_pkey";--> statement-breakpoint
ALTER TABLE "watchlist" ADD CONSTRAINT "watchlist_list_title_id_pk" PRIMARY KEY("list","title_id");
