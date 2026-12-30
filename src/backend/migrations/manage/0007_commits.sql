CREATE TABLE "catalog_table_leases" (
	"catalog_table_id" text PRIMARY KEY NOT NULL,
	"kind" text NOT NULL,
	"holder" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "catalog_table_leases_kind_chk" CHECK (kind IN ('commit', 'schema'))
);
--> statement-breakpoint
CREATE TABLE "commits" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"dataset_id" text,
	"work_table" text NOT NULL,
	"run_id" text,
	"approved_by" text NOT NULL,
	"status" text DEFAULT 'ready' NOT NULL,
	"targets" jsonb NOT NULL,
	"total_rows" integer NOT NULL,
	"published_rows" integer DEFAULT 0 NOT NULL,
	"failed_rows" integer DEFAULT 0 NOT NULL,
	"error_message" text,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now() NOT NULL,
	"lease_holder" text,
	"lease_expires_at" timestamp with time zone,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "commits_status_chk" CHECK (status IN ('ready', 'running', 'completed', 'failed', 'cancelled'))
);
--> statement-breakpoint
CREATE TABLE "sde_feature_classes" (
	"catalog_table_id" text NOT NULL,
	"owner" text NOT NULL,
	"table_name" text NOT NULL,
	"structure" jsonb NOT NULL,
	"accepted_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sde_feature_classes_pk" PRIMARY KEY("catalog_table_id","owner","table_name")
);
--> statement-breakpoint
ALTER TABLE "runs" DROP CONSTRAINT "runs_operation_type_chk";--> statement-breakpoint
ALTER TABLE "catalog_table_leases" ADD CONSTRAINT "catalog_table_leases_catalog_table_id_catalog_tables_id_fk" FOREIGN KEY ("catalog_table_id") REFERENCES "public"."catalog_tables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commits" ADD CONSTRAINT "commits_catalog_id_catalogs_id_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commits" ADD CONSTRAINT "commits_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commits" ADD CONSTRAINT "commits_run_id_runs_id_fk" FOREIGN KEY ("run_id") REFERENCES "public"."runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "commits" ADD CONSTRAINT "commits_approved_by_users_id_fk" FOREIGN KEY ("approved_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sde_feature_classes" ADD CONSTRAINT "sde_feature_classes_catalog_table_id_catalog_tables_id_fk" FOREIGN KEY ("catalog_table_id") REFERENCES "public"."catalog_tables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "commits_dataset_id_idx" ON "commits" USING btree ("dataset_id","created_at");--> statement-breakpoint
CREATE INDEX "commits_open_idx" ON "commits" USING btree ("available_at") WHERE status IN ('ready', 'running');--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_operation_type_chk" CHECK (operation_type IN (
        'ingestion_import',
        'table_assignment',
        'column_suggestion',
        'value_suggestion',
        'column_fill',
        'selection_edit',
        'validate',
        'publish'
      ));