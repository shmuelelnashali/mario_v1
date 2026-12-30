DROP TABLE IF EXISTS "dataset_selections" CASCADE;--> statement-breakpoint
ALTER TABLE "ingestion_uploads" DROP CONSTRAINT "ingestion_uploads_status_chk";--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_operation_type_chk";--> statement-breakpoint
ALTER TABLE "table_fields" DROP CONSTRAINT "table_fields_fill_mode_chk";--> statement-breakpoint
ALTER TABLE "ingestion_uploads" ADD CONSTRAINT "ingestion_uploads_status_chk" CHECK (status IN ('downloading', 'download_failed', 'uploaded', 'inspected', 'configured', 'importing', 'completed', 'failed'));--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_operation_type_chk" CHECK (operation_type IN (
        'ingestion_import',
        'table_assignment',
        'column_suggestion',
        'value_suggestion',
        'column_fill',
        'validation'
      ));--> statement-breakpoint
ALTER TABLE "table_fields" ADD CONSTRAINT "table_fields_fill_mode_chk" CHECK ("table_fields"."fill_mode" IN ('manual', 'options', 'raw_column'));