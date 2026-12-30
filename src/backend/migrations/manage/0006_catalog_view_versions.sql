DROP TABLE IF EXISTS "catalog_view_column_sources" CASCADE;--> statement-breakpoint
DROP TABLE IF EXISTS "catalog_view_columns" CASCADE;--> statement-breakpoint
-- Old views have no SQL text or versions to carry over, and their names would fail the new name check.
DELETE FROM "catalog_views";--> statement-breakpoint
-- The version FK references (id, catalog_id), so this index must exist first.
CREATE UNIQUE INDEX "catalog_views_id_catalog_id_uidx" ON "catalog_views" USING btree ("id","catalog_id");--> statement-breakpoint
CREATE TABLE "catalog_view_versions" (
	"id" text PRIMARY KEY NOT NULL,
	"view_id" text NOT NULL,
	"catalog_id" text NOT NULL,
	"version_number" integer NOT NULL,
	"alias" text NOT NULL,
	"description" text,
	"sql_text" text NOT NULL,
	"geometry_field_key" text NOT NULL,
	"table_ids" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"source_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"entity_status" text,
	"stream_status" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" text,
	CONSTRAINT "catalog_view_versions_number_chk" CHECK ("catalog_view_versions"."version_number" >= 1),
	CONSTRAINT "catalog_view_versions_entity_status_chk" CHECK ("catalog_view_versions"."entity_status" IS NULL OR "catalog_view_versions"."entity_status" IN ('created', 'processing', 'overwritten', 'failed')),
	CONSTRAINT "catalog_view_versions_stream_status_chk" CHECK ("catalog_view_versions"."stream_status" IS NULL OR "catalog_view_versions"."stream_status" IN ('sent', 'streaming', 'success', 'failed'))
);
--> statement-breakpoint
ALTER TABLE "catalog_view_versions" ADD CONSTRAINT "catalog_view_versions_view_fk" FOREIGN KEY ("view_id","catalog_id") REFERENCES "public"."catalog_views"("id","catalog_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_view_versions" ADD CONSTRAINT "catalog_view_versions_created_by_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_view_versions_view_number_uidx" ON "catalog_view_versions" USING btree ("view_id","version_number");--> statement-breakpoint
CREATE INDEX "catalog_view_versions_catalog_idx" ON "catalog_view_versions" USING btree ("catalog_id","view_id","version_number");--> statement-breakpoint
ALTER TABLE "catalog_views" DROP COLUMN "description";--> statement-breakpoint
ALTER TABLE "catalog_views" DROP COLUMN "row_version";--> statement-breakpoint
ALTER TABLE "catalog_views" ADD CONSTRAINT "catalog_views_name_chk" CHECK ("catalog_views"."name" ~ '^[A-Z][A-Z0-9_]*_VIEW$');