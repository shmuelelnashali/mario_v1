CREATE TABLE "standard_allowed_nodes" (
	"catalog_id" text NOT NULL,
	"target_table_id" text NOT NULL,
	"field_key" text NOT NULL,
	"code" text NOT NULL,
	"parent_field_key" text DEFAULT '' NOT NULL,
	"parent_code" text DEFAULT '' NOT NULL,
	"is_floating" boolean DEFAULT false NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "standard_allowed_nodes_pk" PRIMARY KEY("catalog_id","target_table_id","field_key","code","parent_field_key","parent_code")
);
--> statement-breakpoint
CREATE TABLE "standard_allowed_paths" (
	"catalog_id" text NOT NULL,
	"target_table_id" text NOT NULL,
	"field_key" text NOT NULL,
	"path_codes" text[] NOT NULL,
	"path_key" text NOT NULL,
	CONSTRAINT "standard_allowed_paths_pk" PRIMARY KEY("catalog_id","target_table_id","field_key","path_key")
);
--> statement-breakpoint
CREATE TABLE "standard_field_types" (
	"catalog_id" text NOT NULL,
	"target_table_id" text NOT NULL,
	"field_key" text NOT NULL,
	"data_type" text NOT NULL,
	"type_params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	CONSTRAINT "standard_field_types_pk" PRIMARY KEY("catalog_id","target_table_id","field_key")
);
--> statement-breakpoint
CREATE TABLE "standard_lookup_loads" (
	"catalog_id" text PRIMARY KEY NOT NULL,
	"status" text NOT NULL,
	"loaded_at" timestamp with time zone,
	"error_message" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "standard_allowed_nodes_union_idx" ON "standard_allowed_nodes" USING btree ("catalog_id","field_key","parent_field_key","parent_code");