CREATE TABLE "catalog_tables" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"key" text NOT NULL,
	"alias" text NOT NULL,
	"display_name" text NOT NULL,
	"description" text,
	"sde_owner" text DEFAULT '' NOT NULL,
	"sde_password" text DEFAULT '' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "catalog_view_column_sources" (
	"id" text PRIMARY KEY NOT NULL,
	"view_column_id" text NOT NULL,
	"view_id" text NOT NULL,
	"table_field_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "catalog_view_columns" (
	"id" text PRIMARY KEY NOT NULL,
	"view_id" text NOT NULL,
	"output_name" text NOT NULL,
	"output_type" text NOT NULL,
	"type_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "catalog_view_columns_output_type_chk" CHECK ("catalog_view_columns"."output_type" IN ('text', 'short', 'long', 'double', 'date', 'guid', 'bool', 'wkt')),
	CONSTRAINT "catalog_view_columns_output_name_chk" CHECK ("catalog_view_columns"."output_name" ~ '^[a-z][a-z0-9_]{0,62}$')
);--> statement-breakpoint
CREATE TABLE "catalog_views" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "catalogs" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"alias" text NOT NULL,
	"display_name" text NOT NULL,
	"description" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "dataset_selections" (
	"user_id" text NOT NULL,
	"dataset_id" text NOT NULL,
	"rounds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rev" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dataset_selections_user_id_dataset_id_pk" PRIMARY KEY("user_id","dataset_id")
);--> statement-breakpoint
CREATE TABLE "datasets" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"name" text NOT NULL,
	"raw_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"work_columns" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "field_definitions" (
	"id" text PRIMARY KEY NOT NULL,
	"key" text NOT NULL,
	"label_he" text NOT NULL,
	"description" text,
	"notes" text,
	"status" text DEFAULT 'proposed' NOT NULL,
	"rejection_reason" text,
	"proposed_by" text NOT NULL,
	"proposed_for_catalog_id" text,
	"decided_by" text,
	"decided_at" timestamp with time zone,
	"is_system" boolean DEFAULT false NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "field_definitions_status_chk" CHECK ("field_definitions"."status" IN ('proposed', 'approved', 'rejected', 'retired')),
	CONSTRAINT "field_definitions_key_format_chk" CHECK ("field_definitions"."key" ~ '^[a-z][a-z0-9_]{0,62}$')
);--> statement-breakpoint
CREATE TABLE "ingestion_layers" (
	"id" text PRIMARY KEY NOT NULL,
	"upload_id" text NOT NULL,
	"source_layer_key" text NOT NULL,
	"display_name" text NOT NULL,
	"selected" boolean DEFAULT false NOT NULL,
	"column_config" jsonb,
	"raw_physical_id" text,
	"enrichment_physical_id" text,
	"imported_rows" integer,
	"skipped_rows" integer,
	"failed_rows" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "ingestion_uploads" (
	"id" text PRIMARY KEY NOT NULL,
	"original_file_name" text NOT NULL,
	"detected_format" text,
	"size_bytes" bigint NOT NULL,
	"checksum_sha256" text,
	"temp_path" text NOT NULL,
	"status" text DEFAULT 'uploaded' NOT NULL,
	"dataset_id" text,
	"catalog_id" text,
	"uploaded_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ingestion_uploads_status_chk" CHECK (status IN ('uploaded', 'inspected', 'configured', 'importing', 'completed', 'failed')),
	CONSTRAINT "ingestion_uploads_format_chk" CHECK (detected_format IS NULL OR detected_format IN ('csv', 'json', 'xlsx', 'shp', 'gdb'))
);--> statement-breakpoint
CREATE TABLE "physical_registry" (
	"id" text PRIMARY KEY NOT NULL,
	"dataset_id" text NOT NULL,
	"kind" text NOT NULL,
	"physical_name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "physical_registry_kind_chk" CHECK (kind IN ('raw', 'enrichment'))
);--> statement-breakpoint
CREATE TABLE "refresh_sessions" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"token_hash" text NOT NULL,
	"family_id" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone,
	"replaced_by_session_id" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone
);--> statement-breakpoint
CREATE TABLE "runs" (
	"id" text PRIMARY KEY NOT NULL,
	"operation_type" text NOT NULL,
	"status" text DEFAULT 'queued' NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"stage" text,
	"error_message" text,
	"request_body" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"result" jsonb,
	"cancel_requested" boolean DEFAULT false NOT NULL,
	"idempotency_key" text NOT NULL,
	"dataset_id" text,
	"subject_id" text,
	"created_by" text NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "runs_operation_type_chk" CHECK (operation_type IN (
        'ingestion_import',
        'table_assignment',
        'column_suggestion',
        'value_suggestion'
      )),
	CONSTRAINT "runs_status_chk" CHECK (status IN ('queued', 'running', 'completed', 'failed', 'cancelled')),
	CONSTRAINT "runs_progress_chk" CHECK (progress >= 0 AND progress <= 100)
);--> statement-breakpoint
CREATE TABLE "suggestion_rule_links" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"catalog_table_id" text NOT NULL,
	"table_field_id" text,
	"rank" integer DEFAULT 0 NOT NULL,
	"write_mode" text DEFAULT 'only_empty' NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "suggestion_rule_links_write_mode_chk" CHECK ("suggestion_rule_links"."write_mode" IN ('only_empty', 'overwrite'))
);--> statement-breakpoint
CREATE TABLE "suggestion_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"kind" text NOT NULL,
	"output" text DEFAULT 'value' NOT NULL,
	"otherwise" text,
	"source_kind" text,
	"source_config" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "suggestion_rules_kind_chk" CHECK ("suggestion_rules"."kind" IN ('table', 'column', 'value')),
	CONSTRAINT "suggestion_rules_output_chk" CHECK ("suggestion_rules"."output" IN ('value', 'bool')),
	CONSTRAINT "suggestion_rules_source_kind_chk" CHECK ("suggestion_rules"."source_kind" IS NULL OR "suggestion_rules"."source_kind" IN ('list_value', 'fixed', 'field', 'raw_field', 'transform'))
);--> statement-breakpoint
CREATE TABLE "table_field_nodes" (
	"id" text PRIMARY KEY NOT NULL,
	"table_field_id" text NOT NULL,
	"value_id" text NOT NULL,
	"parent_field_id" text,
	"parent_node_id" text,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "table_field_nodes_parent_pair_chk" CHECK (("table_field_nodes"."parent_node_id" IS NULL AND "table_field_nodes"."parent_field_id" IS NULL) OR ("table_field_nodes"."parent_node_id" IS NOT NULL AND "table_field_nodes"."parent_field_id" IS NOT NULL))
);--> statement-breakpoint
CREATE TABLE "table_field_values" (
	"id" text PRIMARY KEY NOT NULL,
	"table_field_id" text NOT NULL,
	"code" text NOT NULL,
	"label_he" text NOT NULL,
	"status" text DEFAULT 'active' NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "table_field_values_status_chk" CHECK ("table_field_values"."status" IN ('active', 'retired'))
);--> statement-breakpoint
CREATE TABLE "table_fields" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"catalog_table_id" text NOT NULL,
	"field_definition_id" text NOT NULL,
	"data_type" text NOT NULL,
	"type_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"physical_name" text NOT NULL,
	"fill_mode" text DEFAULT 'manual' NOT NULL,
	"is_id" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"parent_field_id" text,
	"depth" integer DEFAULT 0 NOT NULL,
	"parent_depth" integer DEFAULT -1 NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "table_fields_data_type_chk" CHECK ("table_fields"."data_type" IN ('text', 'short', 'long', 'double', 'date', 'guid', 'bool', 'wkt')),
	CONSTRAINT "table_fields_fill_mode_chk" CHECK ("table_fields"."fill_mode" IN ('manual', 'options')),
	CONSTRAINT "table_fields_depth_chk" CHECK ("table_fields"."depth" = "table_fields"."parent_depth" + 1 AND "table_fields"."depth" >= 0),
	CONSTRAINT "table_fields_root_chk" CHECK (("table_fields"."parent_field_id" IS NULL AND "table_fields"."parent_depth" = -1) OR ("table_fields"."parent_field_id" IS NOT NULL)),
	CONSTRAINT "table_fields_child_options_chk" CHECK ("table_fields"."parent_field_id" IS NULL OR "table_fields"."fill_mode" = 'options'),
	CONSTRAINT "table_fields_is_id_guid_chk" CHECK ("table_fields"."is_id" = false OR "table_fields"."data_type" = 'guid')
);--> statement-breakpoint
CREATE TABLE "team_catalogs" (
	"team_id" text NOT NULL,
	"catalog_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_catalogs_team_id_catalog_id_pk" PRIMARY KEY("team_id","catalog_id")
);--> statement-breakpoint
CREATE TABLE "team_member_permissions" (
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"granted_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_member_permissions_team_id_user_id_action_pk" PRIMARY KEY("team_id","user_id","action"),
	CONSTRAINT "team_member_permissions_action_chk" CHECK (action IN (
        'upload',
        'view_datasets',
        'update_table',
        'edit_catalog_schema',
        'manage_cubes',
        'publish',
        'manage_permissions'
      ))
);--> statement-breakpoint
CREATE TABLE "team_members" (
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"title" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "team_members_team_id_user_id_pk" PRIMARY KEY("team_id","user_id")
);--> statement-breakpoint
CREATE TABLE "teams" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
CREATE TABLE "user_global_permissions" (
	"user_id" text NOT NULL,
	"action" text NOT NULL,
	"granted_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_global_permissions_user_id_action_pk" PRIMARY KEY("user_id","action"),
	CONSTRAINT "user_global_permissions_action_chk" CHECK (action IN ('approve_field_standards'))
);--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"display_name" text NOT NULL,
	"is_super_admin" boolean DEFAULT false NOT NULL,
	"token_version" integer DEFAULT 0 NOT NULL,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_lower_chk" CHECK (email = lower(email)),
	CONSTRAINT "users_token_version_nonneg_chk" CHECK (token_version >= 0)
);--> statement-breakpoint
CREATE TABLE "validation_rule_links" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"rule_id" text NOT NULL,
	"table_field_id" text NOT NULL,
	"severity" text DEFAULT 'error' NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "validation_rule_links_severity_chk" CHECK ("validation_rule_links"."severity" IN ('error', 'warning'))
);--> statement-breakpoint
CREATE TABLE "validation_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"check_type" text NOT NULL,
	"applicable_types" text[] DEFAULT '{}' NOT NULL,
	"transform_key" text,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "validation_rules_check_type_chk" CHECK ("validation_rules"."check_type" IN ('required', 'range', 'regex', 'transform'))
);--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_tables_id_catalog_id_uidx" ON "catalog_tables" USING btree ("id","catalog_id");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_tables_catalog_id_key_active_uidx" ON "catalog_tables" USING btree ("catalog_id","key") WHERE "catalog_tables"."is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_view_column_sources_column_field_uidx" ON "catalog_view_column_sources" USING btree ("view_column_id","table_field_id");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_view_columns_id_view_uidx" ON "catalog_view_columns" USING btree ("id","view_id");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_view_columns_view_output_uidx" ON "catalog_view_columns" USING btree ("view_id","output_name");--> statement-breakpoint
CREATE UNIQUE INDEX "catalog_views_catalog_name_uidx" ON "catalog_views" USING btree ("catalog_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "catalogs_key_active_uidx" ON "catalogs" USING btree ("key") WHERE "catalogs"."is_active" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "datasets_catalog_id_name_uidx" ON "datasets" USING btree ("catalog_id","name");--> statement-breakpoint
CREATE UNIQUE INDEX "field_definitions_key_uidx" ON "field_definitions" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "physical_registry_physical_name_uidx" ON "physical_registry" USING btree ("physical_name");--> statement-breakpoint
CREATE UNIQUE INDEX "refresh_sessions_token_hash_uidx" ON "refresh_sessions" USING btree ("token_hash");--> statement-breakpoint
CREATE UNIQUE INDEX "runs_created_by_idempotency_uidx" ON "runs" USING btree ("created_by","idempotency_key");--> statement-breakpoint
CREATE UNIQUE INDEX "suggestion_rule_links_catalog_rule_target_uidx" ON "suggestion_rule_links" USING btree ("catalog_id","rule_id","catalog_table_id",coalesce("table_field_id", ''));--> statement-breakpoint
CREATE UNIQUE INDEX "suggestion_rules_name_uidx" ON "suggestion_rules" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "table_field_nodes_id_field_uidx" ON "table_field_nodes" USING btree ("id","table_field_id");--> statement-breakpoint
CREATE UNIQUE INDEX "table_field_nodes_value_parent_uidx" ON "table_field_nodes" USING btree ("table_field_id","value_id",coalesce("parent_node_id", ''));--> statement-breakpoint
CREATE UNIQUE INDEX "table_field_values_id_field_uidx" ON "table_field_values" USING btree ("id","table_field_id");--> statement-breakpoint
CREATE UNIQUE INDEX "table_field_values_field_code_uidx" ON "table_field_values" USING btree ("table_field_id","code");--> statement-breakpoint
CREATE UNIQUE INDEX "table_fields_id_table_depth_uidx" ON "table_fields" USING btree ("id","catalog_table_id","depth");--> statement-breakpoint
CREATE UNIQUE INDEX "table_fields_table_field_uidx" ON "table_fields" USING btree ("catalog_table_id","field_definition_id");--> statement-breakpoint
CREATE UNIQUE INDEX "table_fields_is_id_uidx" ON "table_fields" USING btree ("catalog_table_id") WHERE "table_fields"."is_id" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "teams_name_uidx" ON "teams" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_uidx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "validation_rule_links_catalog_rule_field_uidx" ON "validation_rule_links" USING btree ("catalog_id","rule_id","table_field_id");--> statement-breakpoint
CREATE UNIQUE INDEX "validation_rules_name_uidx" ON "validation_rules" USING btree ("name");--> statement-breakpoint
ALTER TABLE "catalog_tables" ADD CONSTRAINT "catalog_tables_catalog_id_catalogs_id_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_view_column_sources" ADD CONSTRAINT "catalog_view_column_sources_table_field_id_table_fields_id_fk" FOREIGN KEY ("table_field_id") REFERENCES "public"."table_fields"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_view_column_sources" ADD CONSTRAINT "catalog_view_column_sources_column_fk" FOREIGN KEY ("view_column_id","view_id") REFERENCES "public"."catalog_view_columns"("id","view_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_view_columns" ADD CONSTRAINT "catalog_view_columns_view_fk" FOREIGN KEY ("view_id") REFERENCES "public"."catalog_views"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_views" ADD CONSTRAINT "catalog_views_catalog_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dataset_selections" ADD CONSTRAINT "dataset_selections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dataset_selections" ADD CONSTRAINT "dataset_selections_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_catalog_id_catalogs_id_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "datasets" ADD CONSTRAINT "datasets_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_definitions" ADD CONSTRAINT "field_definitions_proposed_by_users_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_definitions" ADD CONSTRAINT "field_definitions_proposed_for_catalog_id_catalogs_id_fk" FOREIGN KEY ("proposed_for_catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_definitions" ADD CONSTRAINT "field_definitions_decided_by_users_id_fk" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_layers" ADD CONSTRAINT "ingestion_layers_upload_id_ingestion_uploads_id_fk" FOREIGN KEY ("upload_id") REFERENCES "public"."ingestion_uploads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_uploads" ADD CONSTRAINT "ingestion_uploads_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_uploads" ADD CONSTRAINT "ingestion_uploads_catalog_id_catalogs_id_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ingestion_uploads" ADD CONSTRAINT "ingestion_uploads_uploaded_by_users_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "physical_registry" ADD CONSTRAINT "physical_registry_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "refresh_sessions" ADD CONSTRAINT "refresh_sessions_replaced_by_session_id_refresh_sessions_id_fk" FOREIGN KEY ("replaced_by_session_id") REFERENCES "public"."refresh_sessions"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_dataset_id_datasets_id_fk" FOREIGN KEY ("dataset_id") REFERENCES "public"."datasets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "runs" ADD CONSTRAINT "runs_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestion_rule_links" ADD CONSTRAINT "suggestion_rule_links_rule_id_suggestion_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."suggestion_rules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestion_rule_links" ADD CONSTRAINT "suggestion_rule_links_catalog_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestion_rule_links" ADD CONSTRAINT "suggestion_rule_links_table_fk" FOREIGN KEY ("catalog_table_id","catalog_id") REFERENCES "public"."catalog_tables"("id","catalog_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "suggestion_rule_links" ADD CONSTRAINT "suggestion_rule_links_field_fk" FOREIGN KEY ("table_field_id") REFERENCES "public"."table_fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_field_nodes" ADD CONSTRAINT "table_field_nodes_value_fk" FOREIGN KEY ("value_id","table_field_id") REFERENCES "public"."table_field_values"("id","table_field_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_field_nodes" ADD CONSTRAINT "table_field_nodes_parent_fk" FOREIGN KEY ("parent_node_id","parent_field_id") REFERENCES "public"."table_field_nodes"("id","table_field_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_field_values" ADD CONSTRAINT "table_field_values_table_field_id_table_fields_id_fk" FOREIGN KEY ("table_field_id") REFERENCES "public"."table_fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_fields" ADD CONSTRAINT "table_fields_field_definition_id_field_definitions_id_fk" FOREIGN KEY ("field_definition_id") REFERENCES "public"."field_definitions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_fields" ADD CONSTRAINT "table_fields_catalog_table_fk" FOREIGN KEY ("catalog_table_id","catalog_id") REFERENCES "public"."catalog_tables"("id","catalog_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_fields" ADD CONSTRAINT "table_fields_parent_fk" FOREIGN KEY ("parent_field_id","catalog_table_id","parent_depth") REFERENCES "public"."table_fields"("id","catalog_table_id","depth") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_catalogs" ADD CONSTRAINT "team_catalogs_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_catalogs" ADD CONSTRAINT "team_catalogs_catalog_id_catalogs_id_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member_permissions" ADD CONSTRAINT "team_member_permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_member_permissions" ADD CONSTRAINT "team_member_permissions_member_fk" FOREIGN KEY ("team_id","user_id") REFERENCES "public"."team_members"("team_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "team_members" ADD CONSTRAINT "team_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_global_permissions" ADD CONSTRAINT "user_global_permissions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_global_permissions" ADD CONSTRAINT "user_global_permissions_granted_by_users_id_fk" FOREIGN KEY ("granted_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_rule_links" ADD CONSTRAINT "validation_rule_links_rule_id_validation_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."validation_rules"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_rule_links" ADD CONSTRAINT "validation_rule_links_table_field_id_table_fields_id_fk" FOREIGN KEY ("table_field_id") REFERENCES "public"."table_fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "validation_rule_links" ADD CONSTRAINT "validation_rule_links_catalog_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "refresh_sessions_user_id_idx" ON "refresh_sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "refresh_sessions_family_id_idx" ON "refresh_sessions" USING btree ("family_id");--> statement-breakpoint
CREATE INDEX "team_catalogs_catalog_id_idx" ON "team_catalogs" USING btree ("catalog_id","team_id");--> statement-breakpoint
CREATE INDEX "team_members_user_id_idx" ON "team_members" USING btree ("user_id","team_id");
