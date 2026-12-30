CREATE TABLE "validation_issues" (
	"id" text PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"row_id" text NOT NULL,
	"field_key" text,
	"origin" text NOT NULL,
	"code" text NOT NULL,
	"severity" text NOT NULL,
	"field_rule_id" text,
	"detail" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "validation_issues_origin_chk" CHECK ("validation_issues"."origin" IN ('system', 'rule')),
	CONSTRAINT "validation_issues_severity_chk" CHECK ("validation_issues"."severity" IN ('error', 'warning')),
	CONSTRAINT "validation_issues_detail_chk" CHECK (jsonb_typeof("validation_issues"."detail") = 'object')
);
--> statement-breakpoint
CREATE TABLE "validation_row_results" (
	"dataset_id" text NOT NULL,
	"row_id" text NOT NULL,
	"row_version" integer NOT NULL,
	"error_count" integer DEFAULT 0 NOT NULL,
	"warning_count" integer DEFAULT 0 NOT NULL,
	"checked_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "validation_row_results_dataset_id_row_id_pk" PRIMARY KEY("dataset_id","row_id"),
	CONSTRAINT "validation_row_results_counts_chk" CHECK ("validation_row_results"."error_count" >= 0 AND "validation_row_results"."warning_count" >= 0)
);
--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_operation_type_chk";--> statement-breakpoint
ALTER TABLE "validation_issues" ADD CONSTRAINT "validation_issues_row_result_fk" FOREIGN KEY ("dataset_id","row_id") REFERENCES "public"."validation_row_results"("dataset_id","row_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_row_results" ADD CONSTRAINT "validation_row_results_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "validation_issues_dataset_row_idx" ON "validation_issues" USING btree ("dataset_id","row_id");--> statement-breakpoint
CREATE INDEX "validation_issues_dataset_severity_idx" ON "validation_issues" USING btree ("dataset_id","severity");--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_operation_type_chk" CHECK (operation_type IN (
        'ingestion_import',
        'table_assignment',
        'column_suggestion',
        'value_suggestion',
        'validation'
      ));