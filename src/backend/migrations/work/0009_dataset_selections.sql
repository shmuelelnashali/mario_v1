CREATE TABLE "dataset_selections" (
	"user_id" text NOT NULL,
	"dataset_id" text NOT NULL,
	"rounds" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"rev" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dataset_selections_user_id_dataset_id_pk" PRIMARY KEY("user_id","dataset_id")
);
