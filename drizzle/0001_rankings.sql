CREATE TABLE "rankings" (
	"user_id" integer NOT NULL,
	"position" smallint NOT NULL,
	"title_id" integer NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rankings_user_id_position_pk" PRIMARY KEY("user_id","position"),
	CONSTRAINT "rankings_user_title" UNIQUE("user_id","title_id"),
	CONSTRAINT "rankings_position" CHECK ("rankings"."position" BETWEEN 1 AND 10)
);
--> statement-breakpoint
ALTER TABLE "rankings" ADD CONSTRAINT "rankings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rankings" ADD CONSTRAINT "rankings_title_id_titles_id_fk" FOREIGN KEY ("title_id") REFERENCES "public"."titles"("id") ON DELETE no action ON UPDATE no action;