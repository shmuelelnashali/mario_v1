CREATE TABLE "field_rules" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"table_field_id" text NOT NULL,
	"action" text NOT NULL,
	"rule_id" text,
	"source_kind" text,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"write_mode" text,
	"severity" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "field_rules_action_chk" CHECK ("field_rules"."action" IN ('fill', 'check')),
	CONSTRAINT "field_rules_source_kind_chk" CHECK ("field_rules"."source_kind" IS NULL OR "field_rules"."source_kind" IN ('rule', 'fixed', 'list_value', 'field', 'raw_field', 'bool')),
	CONSTRAINT "field_rules_write_mode_chk" CHECK ("field_rules"."write_mode" IS NULL OR "field_rules"."write_mode" IN ('only_empty', 'overwrite')),
	CONSTRAINT "field_rules_severity_chk" CHECK ("field_rules"."severity" IS NULL OR "field_rules"."severity" IN ('error', 'warning')),
	CONSTRAINT "field_rules_check_shape_chk" CHECK ("field_rules"."action" <> 'check' OR ("field_rules"."rule_id" IS NOT NULL AND "field_rules"."severity" IS NOT NULL AND "field_rules"."write_mode" IS NULL AND "field_rules"."source_kind" IS NULL)),
	CONSTRAINT "field_rules_fill_shape_chk" CHECK ("field_rules"."action" <> 'fill' OR ("field_rules"."source_kind" IS NOT NULL AND "field_rules"."write_mode" IS NOT NULL AND "field_rules"."severity" IS NULL)),
	CONSTRAINT "field_rules_fill_rule_chk" CHECK ("field_rules"."action" <> 'fill' OR (("field_rules"."source_kind" = 'rule') = ("field_rules"."rule_id" IS NOT NULL))),
	CONSTRAINT "field_rules_bool_overwrite_chk" CHECK ("field_rules"."source_kind" IS DISTINCT FROM 'bool' OR "field_rules"."write_mode" = 'overwrite'),
	CONSTRAINT "field_rules_rank_chk" CHECK ("field_rules"."rank" >= 0),
	CONSTRAINT "field_rules_params_chk" CHECK (jsonb_typeof("field_rules"."params") = 'object'),
	CONSTRAINT "field_rules_conditions_chk" CHECK (jsonb_typeof("field_rules"."conditions") = 'array')
);
--> statement-breakpoint
CREATE TABLE "rules" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"action" text NOT NULL,
	"type" text NOT NULL,
	"transform_key" text,
	"default_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"applicable_types" text[] DEFAULT '{}' NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rules_action_chk" CHECK ("rules"."action" IN ('fill', 'check')),
	CONSTRAINT "rules_type_chk" CHECK ("rules"."type" IN ('transform', 'required', 'range', 'regex')),
	CONSTRAINT "rules_fill_transform_chk" CHECK ("rules"."action" = 'check' OR "rules"."type" = 'transform'),
	CONSTRAINT "rules_transform_key_chk" CHECK (("rules"."type" = 'transform') = ("rules"."transform_key" IS NOT NULL)),
	CONSTRAINT "rules_default_params_chk" CHECK (jsonb_typeof("rules"."default_params") = 'object')
);
--> statement-breakpoint
CREATE TABLE "table_routes" (
	"id" text PRIMARY KEY NOT NULL,
	"catalog_id" text NOT NULL,
	"catalog_table_id" text NOT NULL,
	"name" text,
	"description" text,
	"conditions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rank" integer DEFAULT 0 NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"row_version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "table_routes_rank_chk" CHECK ("table_routes"."rank" >= 0),
	CONSTRAINT "table_routes_conditions_chk" CHECK (jsonb_typeof("table_routes"."conditions") = 'array')
);
--> statement-breakpoint
-- Unique indexes first: the field_rules foreign keys below reference them.
CREATE UNIQUE INDEX "rules_id_action_uidx" ON "rules" USING btree ("id","action");--> statement-breakpoint
CREATE UNIQUE INDEX "table_fields_id_catalog_id_uidx" ON "table_fields" USING btree ("id","catalog_id");--> statement-breakpoint
ALTER TABLE "field_rules" ADD CONSTRAINT "field_rules_catalog_fk" FOREIGN KEY ("catalog_id") REFERENCES "public"."catalogs"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_rules" ADD CONSTRAINT "field_rules_field_fk" FOREIGN KEY ("table_field_id","catalog_id") REFERENCES "public"."table_fields"("id","catalog_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "field_rules" ADD CONSTRAINT "field_rules_rule_fk" FOREIGN KEY ("rule_id","action") REFERENCES "public"."rules"("id","action") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "table_routes" ADD CONSTRAINT "table_routes_table_fk" FOREIGN KEY ("catalog_table_id","catalog_id") REFERENCES "public"."catalog_tables"("id","catalog_id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "field_rules_catalog_action_idx" ON "field_rules" USING btree ("catalog_id","action");--> statement-breakpoint
CREATE INDEX "field_rules_field_action_rank_idx" ON "field_rules" USING btree ("table_field_id","action","rank");--> statement-breakpoint
CREATE INDEX "field_rules_rule_idx" ON "field_rules" USING btree ("rule_id");--> statement-breakpoint
CREATE UNIQUE INDEX "rules_name_uidx" ON "rules" USING btree ("name");--> statement-breakpoint
CREATE UNIQUE INDEX "rules_required_uidx" ON "rules" USING btree ("type") WHERE "rules"."type" = 'required';--> statement-breakpoint
CREATE INDEX "table_routes_catalog_rank_idx" ON "table_routes" USING btree ("catalog_id","rank");
