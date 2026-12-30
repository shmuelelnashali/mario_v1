CREATE TABLE "dataset_column_mappings" (
	"dataset_id" text NOT NULL,
	"catalog_table_id" text NOT NULL,
	"field_key" text NOT NULL,
	"raw_column" text NOT NULL,
	"write_mode" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dataset_column_mappings_dataset_id_catalog_table_id_field_key_pk" PRIMARY KEY("dataset_id","catalog_table_id","field_key"),
	CONSTRAINT "dataset_column_mappings_write_mode_chk" CHECK ("dataset_column_mappings"."write_mode" IN ('only_empty', 'overwrite'))
);
