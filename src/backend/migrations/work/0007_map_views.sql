CREATE TABLE "map_views" (
	"id" text PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"raw_table" text NOT NULL,
	"predicate" text NOT NULL,
	"params" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "map_views_dataset_idx" ON "map_views" USING btree ("dataset_id");