CREATE TABLE "drawn_areas" (
	"id" text PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"geom" geometry(MultiPolygon, 4326) NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "drawn_areas_dataset_idx" ON "drawn_areas" USING btree ("dataset_id");