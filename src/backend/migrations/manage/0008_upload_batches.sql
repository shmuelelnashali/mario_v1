CREATE TABLE "ingestion_upload_batches" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"uploaded_by" text NOT NULL,
	"catalog_id" text,
	"file_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "ingestion_uploads" ADD COLUMN "batch_id" text;--> statement-breakpoint
ALTER TABLE "ingestion_upload_batches" ADD CONSTRAINT "ingestion_upload_batches_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_upload_batches" ADD CONSTRAINT "ingestion_upload_batches_catalog_id_catalogs_id_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ingestion_upload_batches_uploaded_by_idx" ON "ingestion_upload_batches" USING btree ("uploaded_by");--> statement-breakpoint
CREATE INDEX "ingestion_upload_batches_catalog_id_idx" ON "ingestion_upload_batches" USING btree ("catalog_id");--> statement-breakpoint
CREATE INDEX "ingestion_upload_batches_created_at_idx" ON "ingestion_upload_batches" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "ingestion_uploads" ADD CONSTRAINT "ingestion_uploads_batch_id_ingestion_upload_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."ingestion_upload_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "ingestion_uploads_batch_id_idx" ON "ingestion_uploads" USING btree ("batch_id");--> statement-breakpoint
INSERT INTO "ingestion_upload_batches" ("id", "name", "uploaded_by", "catalog_id", "file_count", "created_at", "updated_at")
SELECT
  CASE
    WHEN "id" LIKE 'UPL-%' THEN 'BAT-' || substr("id", 5)
    ELSE 'BAT-' || "id"
  END,
  "original_file_name",
  "uploaded_by",
  "catalog_id",
  1,
  "created_at",
  "updated_at"
FROM "ingestion_uploads"
WHERE "batch_id" IS NULL;--> statement-breakpoint
UPDATE "ingestion_uploads"
SET "batch_id" = CASE
  WHEN "id" LIKE 'UPL-%' THEN 'BAT-' || substr("id", 5)
  ELSE 'BAT-' || "id"
END
WHERE "batch_id" IS NULL;
