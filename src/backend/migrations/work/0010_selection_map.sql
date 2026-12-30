ALTER TABLE "dataset_selections" ADD COLUMN "map_key" text DEFAULT 'MSL-' || md5(random()::text || clock_timestamp()::text) NOT NULL;--> statement-breakpoint
ALTER TABLE "dataset_selections" ADD COLUMN "raw_table" text;--> statement-breakpoint
ALTER TABLE "dataset_selections" ADD COLUMN "predicate" text;--> statement-breakpoint
ALTER TABLE "dataset_selections" ADD COLUMN "params" jsonb;--> statement-breakpoint
ALTER TABLE "dataset_selections" ADD CONSTRAINT "dataset_selections_map_key_unique" UNIQUE("map_key");